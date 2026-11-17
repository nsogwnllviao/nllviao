import {
  ConflictException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaymentStatus, SubscriptionStatus } from '@prisma/client';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { PlansService } from '../plans/plans.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import {
  PAYMENT_PROVIDER,
  type PaymentProvider,
  type VerifyPaymentResult,
} from './payment-provider';
import {
  CheckoutResponse,
  PaymentCallbackResult,
  PaymentSummary,
  PaymentWithPlan,
} from './payments.types';

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : 'UnknownError';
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

function paymentProviderError(): HttpException {
  return new HttpException(
    {
      code: 'PAYMENT_PROVIDER_ERROR',
      message: 'payment provider request failed',
    },
    HttpStatus.BAD_GATEWAY,
  );
}

function planNotFound(): NotFoundException {
  return new NotFoundException({
    code: 'NOT_FOUND',
    message: 'plan not found',
  });
}

function paymentNotFound(): NotFoundException {
  return new NotFoundException({
    code: 'NOT_FOUND',
    message: 'payment not found',
  });
}

function planNotPayable(): HttpException {
  return new HttpException(
    {
      code: 'PLAN_NOT_PAYABLE',
      message: 'plan does not require payment',
    },
    HttpStatus.UNPROCESSABLE_ENTITY,
  );
}

function planAlreadyActive(): ConflictException {
  return new ConflictException({
    code: 'PLAN_ALREADY_ACTIVE',
    message: 'plan is already active',
  });
}

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);
  private readonly callbackUrl: string;
  private readonly webPublicUrl: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly plansService: PlansService,
    private readonly subscriptionsService: SubscriptionsService,
    @Inject(PAYMENT_PROVIDER) private readonly provider: PaymentProvider,
    config: ConfigService,
  ) {
    this.callbackUrl = config.getOrThrow<string>('ZARINPAL_CALLBACK_URL');
    this.webPublicUrl = config.getOrThrow<string>('WEB_PUBLIC_URL');
  }

  async createCheckout(
    userId: string,
    planId: string,
    email?: string,
  ): Promise<CheckoutResponse> {
    if (!this.provider.configured) {
      throw paymentProviderNotConfigured();
    }

    const plan = await this.plansService.getById(planId);

    if (!plan || !plan.isActive) {
      throw planNotFound();
    }

    if (plan.priceToman <= 0 || plan.currency !== 'IRT') {
      throw planNotPayable();
    }

    const active = await this.prisma.subscription.findFirst({
      where: { userId, status: SubscriptionStatus.ACTIVE },
      include: { plan: true },
    });

    if (
      active &&
      active.planId === planId &&
      active.currentPeriodEnd.getTime() > Date.now()
    ) {
      throw planAlreadyActive();
    }

    // Supersede abandoned checkouts for the same plan so repeated clicks do
    // not leave an unbounded set of PENDING rows. A late verified callback for
    // a superseded payment can still move FAILED -> PAID and activate once.
    await this.prisma.payment.updateMany({
      where: {
        userId,
        planId,
        status: PaymentStatus.PENDING,
      },
      data: { status: PaymentStatus.FAILED },
    });

    const payment = await this.prisma.payment.create({
      data: {
        userId,
        planId,
        provider: this.provider.name,
        amountToman: plan.priceToman,
        currency: plan.currency,
        status: PaymentStatus.PENDING,
      },
    });

    try {
      const initiation = await this.provider.initiate({
        amountToman: plan.priceToman,
        description: `خرید پلن ${plan.name}`,
        callbackUrl: this.callbackUrl,
        orderId: payment.id,
        email,
      });

      await this.prisma.payment.update({
        where: { id: payment.id },
        data: { authority: initiation.authority },
      });

      return {
        payment: {
          id: payment.id,
          status: PaymentStatus.PENDING,
          amountToman: plan.priceToman,
          currency: plan.currency,
          redirectUrl: initiation.redirectUrl,
        },
      };
    } catch (error) {
      this.logger.warn(
        `payment initiation failed paymentId=${payment.id} provider=${
          this.provider.name
        } error=${errorName(error)}`,
      );

      await this.prisma.payment
        .update({
          where: { id: payment.id },
          data: { status: PaymentStatus.FAILED },
        })
        .catch(() => undefined);

      throw paymentProviderError();
    }
  }

  async handleCallback(
    authority: string | undefined,
    status: string | undefined,
  ): Promise<PaymentCallbackResult> {
    const normalizedAuthority =
      typeof authority === 'string' ? authority.trim() : '';

    if (normalizedAuthority.length === 0 || normalizedAuthority.length > 64) {
      return { outcome: 'invalid' };
    }

    const payment = await this.prisma.payment.findUnique({
      where: { authority: normalizedAuthority },
    });

    if (!payment) {
      return { outcome: 'invalid' };
    }

    if (payment.status === PaymentStatus.PAID) {
      return {
        outcome: 'success',
        ...(payment.refId ? { refId: payment.refId } : {}),
      };
    }

    if (status !== 'OK') {
      if (payment.status === PaymentStatus.CANCELED) {
        return { outcome: 'canceled' };
      }

      if (payment.status === PaymentStatus.FAILED) {
        return { outcome: 'failed' };
      }

      await this.prisma.payment.updateMany({
        where: { id: payment.id, status: PaymentStatus.PENDING },
        data: { status: PaymentStatus.CANCELED },
      });

      return { outcome: 'canceled' };
    }

    let verification: VerifyPaymentResult;

    try {
      verification = await this.provider.verify({
        authority: normalizedAuthority,
        amountToman: payment.amountToman,
      });
    } catch (error) {
      this.logger.warn(
        `payment verification failed paymentId=${payment.id} provider=${
          this.provider.name
        } error=${errorName(error)}`,
      );
      await this.markFailed(payment.id);
      return { outcome: 'failed' };
    }

    if (!verification.ok) {
      this.logger.warn(
        `payment verification rejected paymentId=${payment.id} code=${verification.code}`,
      );
      await this.markFailed(payment.id);
      return { outcome: 'failed' };
    }

    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const updated = await tx.payment.updateMany({
          where: {
            id: payment.id,
            status: { in: [PaymentStatus.PENDING, PaymentStatus.FAILED] },
          },
          data: {
            status: PaymentStatus.PAID,
            refId: verification.refId,
            paidAt: new Date(),
          },
        });

        if (updated.count === 0) {
          const current = await tx.payment.findUnique({
            where: { id: payment.id },
            select: { status: true, refId: true },
          });

          if (current?.status === PaymentStatus.PAID) {
            return { kind: 'already_paid' as const, refId: current.refId };
          }

          return {
            kind: 'not_paid' as const,
            refId: null,
            status: current?.status ?? null,
          };
        }

        await this.subscriptionsService.activatePaidPlanInTransaction(
          tx,
          payment.userId,
          payment.planId,
        );

        return { kind: 'activated' as const, refId: verification.refId };
      });

      if (result.kind === 'not_paid') {
        return {
          outcome:
            result.status === PaymentStatus.CANCELED ? 'canceled' : 'failed',
        };
      }

      return {
        outcome: 'success',
        ...(result.refId ? { refId: result.refId } : {}),
      };
    } catch (error) {
      this.logger.error(
        `payment activation failed paymentId=${payment.id} error=${errorName(
          error,
        )}`,
      );
      return { outcome: 'failed' };
    }
  }

  async getForUser(userId: string, paymentId: string): Promise<PaymentSummary> {
    const payment = await this.prisma.payment.findFirst({
      where: { id: paymentId, userId },
      include: { plan: true },
    });

    if (!payment) {
      throw paymentNotFound();
    }

    return this.toSummary(payment);
  }

  buildWebRedirect(result: PaymentCallbackResult): string {
    const base = new URL(this.webPublicUrl);

    if (!base.pathname.endsWith('/')) {
      base.pathname = `${base.pathname}/`;
    }

    const url = new URL('plans', base);
    url.searchParams.set('payment', result.outcome);

    if (result.refId) {
      url.searchParams.set('ref', result.refId);
    }

    return url.toString();
  }

  private async markFailed(paymentId: string): Promise<void> {
    await this.prisma.payment
      .updateMany({
        where: {
          id: paymentId,
          status: { in: [PaymentStatus.PENDING, PaymentStatus.FAILED] },
        },
        data: { status: PaymentStatus.FAILED },
      })
      .catch(() => undefined);
  }

  private toSummary(payment: PaymentWithPlan): PaymentSummary {
    return {
      id: payment.id,
      status: payment.status,
      amountToman: payment.amountToman,
      currency: payment.currency,
      provider: payment.provider,
      refId: payment.refId,
      paidAt: payment.paidAt,
      createdAt: payment.createdAt,
      plan: this.plansService.toSummary(payment.plan),
    };
  }
}
