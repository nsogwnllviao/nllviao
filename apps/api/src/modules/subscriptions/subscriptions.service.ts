import {
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, SubscriptionStatus } from '@prisma/client';
import type { BillingMode } from '../../config/env.validation';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { PlansService } from '../plans/plans.service';
import {
  SubscriptionSummary,
  SubscriptionWithPlan,
} from './subscriptions.types';

const FREE_PLAN_ID = 'free';
const BILLING_PERIOD_DAYS = 30;
const DAY_IN_MS = 24 * 60 * 60 * 1000;

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

function freePlanUnavailable(): InternalServerErrorException {
  return new InternalServerErrorException({
    code: 'INTERNAL',
    message: 'free plan is not configured',
  });
}

function planNotFound(): NotFoundException {
  return new NotFoundException({
    code: 'NOT_FOUND',
    message: 'plan not found',
  });
}

function paymentProviderNotConfigured(): HttpException {
  return new HttpException(
    {
      code: 'PAYMENT_PROVIDER_NOT_CONFIGURED',
      message: 'payment provider is not configured',
    },
    HttpStatus.NOT_IMPLEMENTED,
  );
}

function activeSubscriptionConflict(): ConflictException {
  return new ConflictException({
    code: 'CONFLICT',
    message: 'active subscription conflict',
  });
}

function billingPeriod(now: Date): {
  currentPeriodStart: Date;
  currentPeriodEnd: Date;
} {
  return {
    currentPeriodStart: now,
    currentPeriodEnd: new Date(now.getTime() + BILLING_PERIOD_DAYS * DAY_IN_MS),
  };
}

@Injectable()
export class SubscriptionsService {
  private readonly billingMode: BillingMode;

  constructor(
    private readonly prisma: PrismaService,
    private readonly plansService: PlansService,
    config: ConfigService,
  ) {
    this.billingMode = config.getOrThrow<BillingMode>('BILLING_MODE');
  }

  /**
   * Creates the mandatory free subscription during registration. The caller
   * must pass the same transaction that creates the user so a missing free plan
   * rolls the whole registration back.
   */
  async createFreeForUser(
    tx: Prisma.TransactionClient,
    userId: string,
  ): Promise<SubscriptionWithPlan> {
    const freePlan = await tx.plan.findUnique({
      where: { id: FREE_PLAN_ID },
    });

    if (!freePlan || !freePlan.isActive) {
      throw freePlanUnavailable();
    }

    return tx.subscription.create({
      data: {
        userId,
        planId: FREE_PLAN_ID,
        status: SubscriptionStatus.ACTIVE,
        ...billingPeriod(new Date()),
      },
      include: { plan: true },
    });
  }

  /**
   * Single source of truth for the active plan. Expired or missing
   * subscriptions fall back to a fresh free period.
   */
  async ensureActiveSubscription(
    userId: string,
  ): Promise<SubscriptionWithPlan> {
    const now = new Date();

    const active = await this.prisma.subscription.findFirst({
      where: { userId, status: SubscriptionStatus.ACTIVE },
      include: { plan: true },
    });

    if (active) {
      if (
        active.currentPeriodEnd.getTime() > now.getTime() &&
        active.plan.isActive
      ) {
        return active;
      }

      await this.prisma.subscription.updateMany({
        where: { id: active.id, status: SubscriptionStatus.ACTIVE },
        data: { status: SubscriptionStatus.EXPIRED },
      });
    }

    const freePlan = await this.prisma.plan.findUnique({
      where: { id: FREE_PLAN_ID },
    });

    if (!freePlan || !freePlan.isActive) {
      throw freePlanUnavailable();
    }

    try {
      return await this.prisma.subscription.create({
        data: {
          userId,
          planId: FREE_PLAN_ID,
          status: SubscriptionStatus.ACTIVE,
          ...billingPeriod(now),
        },
        include: { plan: true },
      });
    } catch (error) {
      if (!isUniqueConstraintError(error)) {
        throw error;
      }

      const raced = await this.prisma.subscription.findFirst({
        where: { userId, status: SubscriptionStatus.ACTIVE },
        include: { plan: true },
      });

      if (!raced) {
        throw error;
      }

      return raced;
    }
  }

  /**
   * Transaction-aware variant used after the caller has locked the user row
   * (metering/job creation). Because the row lock serializes writers for the
   * same user, a concurrent ACTIVE subscription cannot be created here.
   */
  async ensureActiveSubscriptionInTransaction(
    tx: Prisma.TransactionClient,
    userId: string,
  ): Promise<SubscriptionWithPlan> {
    const now = new Date();

    const active = await tx.subscription.findFirst({
      where: { userId, status: SubscriptionStatus.ACTIVE },
      include: { plan: true },
    });

    if (active) {
      if (
        active.currentPeriodEnd.getTime() > now.getTime() &&
        active.plan.isActive
      ) {
        return active;
      }

      await tx.subscription.update({
        where: { id: active.id },
        data: { status: SubscriptionStatus.EXPIRED },
      });
    }

    const freePlan = await tx.plan.findUnique({
      where: { id: FREE_PLAN_ID },
    });

    if (!freePlan || !freePlan.isActive) {
      throw freePlanUnavailable();
    }

    return tx.subscription.create({
      data: {
        userId,
        planId: FREE_PLAN_ID,
        status: SubscriptionStatus.ACTIVE,
        ...billingPeriod(now),
      },
      include: { plan: true },
    });
  }

  /**
   * Activates the free plan always, and paid plans only when the operator
   * explicitly opted into `BILLING_MODE=manual` (test/demo environments).
   */
  async activatePlan(
    userId: string,
    planId: string,
  ): Promise<SubscriptionWithPlan> {
    const plan = await this.plansService.getById(planId);

    if (!plan || !plan.isActive) {
      throw planNotFound();
    }

    if (planId !== FREE_PLAN_ID && this.billingMode !== 'manual') {
      throw paymentProviderNotConfigured();
    }

    try {
      return await this.prisma.$transaction(async (tx) =>
        this.activatePlanInTransaction(tx, userId, planId),
      );
    } catch (error) {
      if (!isUniqueConstraintError(error)) {
        throw error;
      }

      const raced = await this.prisma.subscription.findFirst({
        where: { userId, status: SubscriptionStatus.ACTIVE },
        include: { plan: true },
      });

      if (raced && raced.planId === planId) {
        return raced;
      }

      throw activeSubscriptionConflict();
    }
  }

  /**
   * Used by the payment callback after the provider has verified the amount.
   * The caller's transaction also marks the payment PAID, so a failed
   * activation cannot leave a charged payment without a subscription.
   */
  async activatePaidPlanInTransaction(
    tx: Prisma.TransactionClient,
    userId: string,
    planId: string,
  ): Promise<SubscriptionWithPlan> {
    const plan = await tx.plan.findUnique({ where: { id: planId } });

    if (!plan || !plan.isActive) {
      throw planNotFound();
    }

    return this.activatePlanInTransaction(tx, userId, planId);
  }

  private async activatePlanInTransaction(
    tx: Prisma.TransactionClient,
    userId: string,
    planId: string,
  ): Promise<SubscriptionWithPlan> {
    const now = new Date();

    const active = await tx.subscription.findFirst({
      where: { userId, status: SubscriptionStatus.ACTIVE },
      include: { plan: true },
    });

    if (active) {
      const samePlan = active.planId === planId;

      if (samePlan && active.currentPeriodEnd.getTime() > now.getTime()) {
        return active;
      }

      await tx.subscription.update({
        where: { id: active.id },
        data: {
          status: samePlan
            ? SubscriptionStatus.EXPIRED
            : SubscriptionStatus.CANCELED,
        },
      });
    }

    return tx.subscription.create({
      data: {
        userId,
        planId,
        status: SubscriptionStatus.ACTIVE,
        ...billingPeriod(now),
      },
      include: { plan: true },
    });
  }

  toSummary(subscription: SubscriptionWithPlan): SubscriptionSummary {
    return {
      id: subscription.id,
      status: subscription.status,
      currentPeriodStart: subscription.currentPeriodStart,
      currentPeriodEnd: subscription.currentPeriodEnd,
      plan: this.plansService.toSummary(subscription.plan),
    };
  }
}
