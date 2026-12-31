import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JobStatus, Plan, Prisma, SubscriptionStatus } from '@prisma/client';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { CreditsService } from '../credits/credits.service';
import type { MeteringPayload } from '../credits/credits.types';
import type { SubscriptionWithPlan } from '../subscriptions/subscriptions.types';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { QuotaContext, QuotaRequest, UsageSummary } from './metering.types';

const DAY_IN_MS = 24 * 60 * 60 * 1000;

export function startOfUtcDay(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

export function nextUtcDay(date: Date): Date {
  return new Date(startOfUtcDay(date).getTime() + DAY_IN_MS);
}

function planLimit(details: Record<string, unknown>): HttpException {
  return new HttpException(
    {
      code: 'PLAN_LIMIT',
      message: 'request exceeds plan limits',
      details,
    },
    HttpStatus.UNPROCESSABLE_ENTITY,
  );
}

function quotaExceeded(details: Record<string, unknown>): HttpException {
  return new HttpException(
    {
      code: 'QUOTA_EXCEEDED',
      message: 'job quota exceeded',
      details,
    },
    HttpStatus.TOO_MANY_REQUESTS,
  );
}

function concurrencyLimit(details: Record<string, unknown>): HttpException {
  return new HttpException(
    {
      code: 'CONCURRENCY_LIMIT',
      message: 'too many concurrent jobs',
      details,
    },
    HttpStatus.TOO_MANY_REQUESTS,
  );
}

function insufficientCredits(details: Record<string, unknown>): HttpException {
  return new HttpException(
    {
      code: 'INSUFFICIENT_CREDITS',
      message: 'insufficient credit balance',
      details,
    },
    HttpStatus.UNPROCESSABLE_ENTITY,
  );
}

@Injectable()
export class MeteringService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly subscriptionsService: SubscriptionsService,
    private readonly credits: CreditsService,
  ) {}

  async assertQuota(
    tx: Prisma.TransactionClient,
    userId: string,
    request: QuotaRequest,
  ): Promise<QuotaContext> {
    const locked = await tx.$queryRaw<
      Array<{ id: string; disabled_at: Date | null }>
    >`
      SELECT id, disabled_at FROM "users" WHERE id = ${userId}::uuid FOR UPDATE
    `;

    if (locked.length === 0) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'authentication required',
      });
    }

    if (locked[0]?.disabled_at) {
      throw new ForbiddenException({
        code: 'ACCOUNT_DISABLED',
        message: 'account is disabled',
      });
    }

    const subscription =
      await this.subscriptionsService.ensureActiveSubscriptionInTransaction(
        tx,
        userId,
      );

    const plan = subscription.plan;

    this.assertPlanConstraints(plan, request);

    const now = new Date();
    const dayStart = startOfUtcDay(now);
    // Paid plans are governed by the credit balance; the daily/monthly job
    // quotas remain only as a hard anti-abuse ceiling for the free trial.
    const isPaidPlan = plan.priceToman > 0;

    if (!isPaidPlan) {
      const dailyUsed = await tx.usageLedger.count({
        where: {
          userId,
          createdAt: { gte: dayStart },
        },
      });

      if (dailyUsed >= plan.dailyJobQuota) {
        throw quotaExceeded({
          period: 'daily',
          used: dailyUsed,
          limit: plan.dailyJobQuota,
        });
      }

      // Monthly usage is counted by the stored periodStart stamped at
      // reservation time, not by createdAt: after a chained early renewal the
      // previous period's rows keep their old periodStart and stop counting.
      const monthlyUsed = await tx.usageLedger.count({
        where: {
          userId,
          periodStart: {
            gte: subscription.currentPeriodStart,
            lt: subscription.currentPeriodEnd,
          },
        },
      });

      if (monthlyUsed >= plan.monthlyJobQuota) {
        throw quotaExceeded({
          period: 'monthly',
          used: monthlyUsed,
          limit: plan.monthlyJobQuota,
        });
      }
    }

    const estimate = this.credits.estimateCharge(request.featureId);

    if (subscription.creditBalance < estimate.chargedCredits) {
      throw insufficientCredits({
        featureId: estimate.featureId,
        required: estimate.chargedCredits,
        balance: subscription.creditBalance,
      });
    }

    const concurrentUsed = await tx.job.count({
      where: {
        userId,
        status: { in: [JobStatus.QUEUED, JobStatus.RUNNING] },
      },
    });

    if (concurrentUsed >= plan.maxConcurrentJobs) {
      throw concurrencyLimit({
        used: concurrentUsed,
        limit: plan.maxConcurrentJobs,
      });
    }

    return {
      plan,
      subscription,
      periodStart: subscription.currentPeriodStart,
      periodEnd: subscription.currentPeriodEnd,
      estimate,
    };
  }

  /**
   * Stamps the ledger row with the subscription periodStart resolved by
   * assertQuota in the same transaction, so monthly readers (which count by
   * this column) attribute the reservation to that paid period.
   */
  async recordUsage(
    tx: Prisma.TransactionClient,
    userId: string,
    jobId: string,
    request: QuotaRequest,
    context: QuotaContext,
  ): Promise<void> {
    const estimate = context.estimate;
    // Reserve the estimated charge against the credit balance; settlement
    // on DONE refunds/extra-debits the difference vs the actual charge.
    await tx.subscription.update({
      where: { id: context.subscription.id },
      data: { creditBalance: { decrement: estimate.chargedCredits } },
    });
    await tx.usageLedger.create({
      data: {
        userId,
        jobId,
        candles: request.candles,
        costUnits: estimate.chargedCredits,
        featureId: estimate.featureId,
        elapsedMs: estimate.elapsedMs,
        baseCredits: estimate.baseCredits,
        complexityLevel: estimate.complexity,
        timeScore: estimate.timeScore,
        timeMultiplier: estimate.timeMultiplier,
        periodStart: context.periodStart,
      },
    });
  }

  /**
   * Settles a reserved charge against the actual metering reported by the
   * worker (charged from its featureId/elapsedMs/complexity/timeScore).
   * The delta between the estimate reserved in costUnits and the actual
   * charge is refunded to / debited from the user's active subscription in
   * the same transaction. Without metering (legacy jobs) the estimate is
   * kept as the final charge. Idempotent per job via UsageLedger.jobId.
   */
  async settleUsage(
    tx: Prisma.TransactionClient,
    jobId: string,
    metering: MeteringPayload | undefined | null,
  ): Promise<void> {
    const ledger = await tx.usageLedger.findUnique({ where: { jobId } });

    if (!ledger) {
      return;
    }

    const actual = this.credits.chargeFromMetering(metering);
    const chargedCredits = actual?.chargedCredits ?? ledger.costUnits;
    const delta = ledger.costUnits - chargedCredits;

    if (delta !== 0) {
      const active = await tx.subscription.findFirst({
        where: { userId: ledger.userId, status: SubscriptionStatus.ACTIVE },
        orderBy: { createdAt: 'desc' },
        select: { id: true },
      });

      if (active) {
        await tx.subscription.update({
          where: { id: active.id },
          data: { creditBalance: { increment: delta } },
        });
      }
    }

    await tx.usageLedger.update({
      where: { id: ledger.id },
      data: {
        chargedCredits,
        ...(actual
          ? {
              featureId: actual.featureId,
              elapsedMs: actual.elapsedMs,
              baseCredits: actual.baseCredits,
              complexityLevel: actual.complexity,
              timeScore: actual.timeScore,
              timeMultiplier: actual.timeMultiplier,
            }
          : {}),
      },
    });
  }

  /**
   * Releases the quota reserved at job creation when the job reaches a final
   * failure. Retries keep the reservation until the last attempt succeeds or
   * fails, so a job is charged at most once. The reserved credits are
   * refunded to the user's active subscription before the row is deleted.
   */
  async releaseUsage(
    tx: Prisma.TransactionClient,
    jobId: string,
  ): Promise<void> {
    const ledger = await tx.usageLedger.findUnique({ where: { jobId } });

    if (ledger && ledger.costUnits > 0) {
      const active = await tx.subscription.findFirst({
        where: { userId: ledger.userId, status: SubscriptionStatus.ACTIVE },
        orderBy: { createdAt: 'desc' },
        select: { id: true },
      });

      if (active) {
        await tx.subscription.update({
          where: { id: active.id },
          data: { creditBalance: { increment: ledger.costUnits } },
        });
      }
    }

    await tx.usageLedger.deleteMany({ where: { jobId } });
  }

  async getUsage(userId: string): Promise<UsageSummary> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { disabledAt: true },
    });

    if (!user || user.disabledAt !== null) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'authentication required',
      });
    }

    const subscription =
      await this.subscriptionsService.ensureActiveSubscription(userId);

    return this.computeUsageForSubscription(userId, subscription);
  }

  /**
   * Admin variant. Read-only: it must never create a free subscription as a
   * side effect of inspecting a disabled or deleted account.
   */
  async getUsageForAdmin(userId: string): Promise<UsageSummary> {
    const active = await this.prisma.subscription.findFirst({
      where: { userId, status: SubscriptionStatus.ACTIVE },
      include: { plan: true },
      orderBy: { createdAt: 'desc' },
    });
    const subscription =
      active ??
      (await this.prisma.subscription.findFirst({
        where: { userId },
        include: { plan: true },
        orderBy: { createdAt: 'desc' },
      }));

    if (!subscription) {
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'subscription not found',
      });
    }

    return this.computeUsageForSubscription(userId, subscription);
  }

  private async computeUsageForSubscription(
    userId: string,
    subscription: SubscriptionWithPlan,
  ): Promise<UsageSummary> {
    const now = new Date();
    const dayStart = startOfUtcDay(now);

    const periodWhere = {
      userId,
      periodStart: {
        gte: subscription.currentPeriodStart,
        lt: subscription.currentPeriodEnd,
      },
    };

    const [dailyUsed, settledSum, reservedSum, concurrentUsed] =
      await Promise.all([
        this.prisma.usageLedger.count({
          where: {
            userId,
            createdAt: { gte: dayStart },
          },
        }),
        // Monthly consumption is the SUM of settled charges (falling back to
        // the reserved costUnits for unsettled/legacy rows), not a row count.
        this.prisma.usageLedger.aggregate({
          where: { ...periodWhere, chargedCredits: { not: null } },
          _sum: { chargedCredits: true },
        }),
        this.prisma.usageLedger.aggregate({
          where: { ...periodWhere, chargedCredits: null },
          _sum: { costUnits: true },
        }),
        this.prisma.job.count({
          where: {
            userId,
            status: { in: [JobStatus.QUEUED, JobStatus.RUNNING] },
          },
        }),
      ]);

    const monthlyUsed =
      (settledSum._sum.chargedCredits ?? 0) + (reservedSum._sum.costUnits ?? 0);
    const monthlyCreditQuota = subscription.plan.monthlyCreditQuota;

    return {
      planId: subscription.planId,
      periodStart: subscription.currentPeriodStart,
      periodEnd: subscription.currentPeriodEnd,
      daily: {
        used: dailyUsed,
        limit: subscription.plan.dailyJobQuota,
        resetsAt: nextUtcDay(now),
      },
      monthly: {
        used: monthlyUsed,
        limit:
          monthlyCreditQuota > 0
            ? monthlyCreditQuota
            : subscription.plan.monthlyJobQuota,
      },
      concurrent: {
        used: concurrentUsed,
        limit: subscription.plan.maxConcurrentJobs,
      },
      maxCandles: subscription.plan.maxCandles,
      credits: {
        balance: subscription.creditBalance,
        monthlyQuota: monthlyCreditQuota,
        usedThisPeriod: monthlyUsed,
        carriedCreditAmount: subscription.carriedCreditAmount,
        creditBalanceAtPurchase: subscription.creditBalanceAtPurchase,
      },
    };
  }

  private assertPlanConstraints(plan: Plan, request: QuotaRequest): void {
    if (request.candles > plan.maxCandles) {
      throw planLimit({
        field: 'candles',
        requested: request.candles,
        allowed: plan.maxCandles,
      });
    }

    const invalidAnalysis = request.analysis.find(
      (analysis) => !plan.allowedAnalyses.includes(analysis),
    );

    if (invalidAnalysis !== undefined) {
      throw planLimit({
        field: 'analysis',
        requested: invalidAnalysis,
        allowed: plan.allowedAnalyses,
      });
    }

    const invalidMethod = request.method.find(
      (method) => !plan.allowedMethods.includes(method),
    );

    if (invalidMethod !== undefined) {
      throw planLimit({
        field: 'method',
        requested: invalidMethod,
        allowed: plan.allowedMethods,
      });
    }
  }
}
