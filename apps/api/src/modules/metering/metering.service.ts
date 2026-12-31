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
import type { SubscriptionWithPlan } from '../subscriptions/subscriptions.types';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import {
  creditWindowEnd,
  creditWindowStart,
  timeMultiplier,
} from './credit-formula';
import {
  creditsForElapsed,
  estimateCredits,
  featureCreditInfo,
  getFeature,
  resolveFeature,
  resolveFeatureById,
} from './feature-registry';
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

@Injectable()
export class MeteringService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly subscriptionsService: SubscriptionsService,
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

    if (plan.monthlyCredits > 0) {
      // Credit plans: the balance is the monthly allowance minus everything
      // charged inside the current 30-day window anchored at the
      // subscription period start (negative carry-over rows included). The
      // gate requires enough balance for the estimate at the feature's
      // reference runtime; a signal-finder job estimates one run per symbol.
      const windowStart = creditWindowStart(
        subscription.currentPeriodStart,
        now,
      );
      const windowEnd = creditWindowEnd(windowStart);
      const lockedSum = await tx.usageLedger.aggregate({
        where: {
          userId,
          periodStart: { gte: windowStart, lt: windowEnd },
        },
        _sum: { creditsCharged: true },
      });
      const creditsUsed = lockedSum._sum.creditsCharged ?? 0;
      const remaining = plan.monthlyCredits - creditsUsed;
      const feature = resolveFeature({
        strategy: request.strategy,
        signalFinderModel: request.signalFinder?.model,
        method: request.method,
      });
      const symbolCount = request.signalFinder?.symbols.length ?? 1;
      const estimated = estimateCredits(feature) * symbolCount;

      // In-flight reservations (zero-credit rows in this window) have not
      // been charged yet, so the plain balance overstates what is available:
      // subtract each reservation's estimated charge at its feature's
      // reference runtime (unknown features fall back to this request's
      // estimate) before gating, otherwise parallel jobs can overdraw.
      const reservations =
        (await tx.usageLedger.findMany?.({
          where: {
            userId,
            periodStart: { gte: windowStart, lt: windowEnd },
            creditsCharged: 0,
            featureId: { not: null },
          },
          select: { featureId: true },
        })) ?? [];
      let reservedCredits = 0;

      for (const reservation of reservations) {
        const reservedFeature = reservation.featureId
          ? getFeature(reservation.featureId)
          : undefined;
        reservedCredits += reservedFeature
          ? estimateCredits(reservedFeature)
          : estimated;
      }

      const remainingAfterReservations = remaining - reservedCredits;

      if (remainingAfterReservations < estimated) {
        throw quotaExceeded({
          period: 'credits',
          used: creditsUsed,
          limit: plan.monthlyCredits,
          remaining: remainingAfterReservations,
          reservedCredits,
          estimatedCredits: estimated,
          featureId: feature.featureId,
          windowStart,
          windowEnd,
        });
      }
    } else {
      // Legacy count-based plans (monthlyCredits = 0): the monthly job count
      // gate stays. Usage is counted by the stored periodStart stamped at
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
    };
  }

  /**
   * Stamps the ledger row with the subscription periodStart resolved by
   * assertQuota in the same transaction, so monthly readers (which count by
   * this column) attribute the reservation to that paid period. The row is a
   * zero-credit reservation: it carries the resolved feature and its formula
   * inputs, and the real charge lands on the same row (same idempotency key)
   * only after a successful result. Final failure deletes the reservation
   * (see releaseUsage), so failed jobs never cost credits.
   */
  async recordUsage(
    tx: Prisma.TransactionClient,
    userId: string,
    jobId: string,
    request: QuotaRequest,
    periodStart: Date,
  ): Promise<void> {
    const feature = featureCreditInfo(
      resolveFeature({
        strategy: request.strategy,
        signalFinderModel: request.signalFinder?.model,
        method: request.method,
      }),
    );

    await tx.usageLedger.create({
      data: {
        userId,
        jobId,
        candles: request.candles,
        costUnits: 1,
        periodStart: creditWindowStart(periodStart, new Date()),
        creditsCharged: 0,
        idempotencyKey: `job:${jobId}`,
        featureId: feature.featureId,
        complexityLevel: feature.complexityLevel,
        timeScore: feature.timeScore,
        baseCredits: feature.baseCredits,
      },
    });
  }

  /**
   * Charges a successful job exactly once. The user row lock serializes
   * concurrent charges for the same user; the reservation's idempotency key
   * (`job:<jobId>`) makes redelivered results no-ops. `costUnits` mirrors
   * `creditsCharged` after the charge for legacy readers.
   */
  async chargeOnSuccess(
    tx: Prisma.TransactionClient,
    params: {
      jobId: string;
      userId: string;
      featureId?: string | null;
      elapsedMs: number;
    },
  ): Promise<number> {
    await tx.$queryRaw`
      SELECT id FROM "users" WHERE id = ${params.userId}::uuid FOR UPDATE
    `;

    const idempotencyKey = `job:${params.jobId}`;
    const existing = await tx.usageLedger.findUnique({
      where: { idempotencyKey },
    });

    if (existing && existing.creditsCharged > 0) {
      return existing.creditsCharged;
    }

    const feature = featureCreditInfo(
      params.featureId
        ? resolveFeatureById(params.featureId)
        : resolveFeature({}),
    );
    const charged = creditsForElapsed(feature, params.elapsedMs);
    const formula = {
      featureId: feature.featureId,
      complexityLevel: feature.complexityLevel,
      timeScore: feature.timeScore,
      baseCredits: feature.baseCredits,
      elapsedMs: params.elapsedMs,
      timeMultiplier: timeMultiplier(params.elapsedMs),
      creditsCharged: charged,
      costUnits: charged,
    };

    if (existing) {
      await tx.usageLedger.update({
        where: { id: existing.id },
        data: formula,
      });
    } else {
      await tx.usageLedger.create({
        data: {
          ...formula,
          userId: params.userId,
          jobId: params.jobId,
          candles: 0,
          periodStart: await this.currentWindowPeriodStart(tx, params.userId),
          idempotencyKey,
        },
      });
    }

    return charged;
  }

  /**
   * Current credit-window start for the user's active subscription, stamped
   * on charge rows created when the reservation is missing (so window
   * readers attribute the charge to the current window, not to `now`).
   * Falls back to `now` when there is no active subscription.
   */
  private async currentWindowPeriodStart(
    tx: Prisma.TransactionClient,
    userId: string,
  ): Promise<Date> {
    const now = new Date();
    const subscription =
      (await tx.subscription?.findFirst({
        where: { userId, status: SubscriptionStatus.ACTIVE },
        select: { currentPeriodStart: true },
      })) ?? null;

    return subscription
      ? creditWindowStart(subscription.currentPeriodStart, now)
      : now;
  }

  /**
   * Charges a successful signal-finder job per billable symbol: only
   * ACTIONABLE / OBSERVATION items are billed (ERROR items are free), each
   * under `job:<jobId>:<symbol>` with its own duration. The single
   * reservation row written at job creation is always deleted (its period
   * stamp is reused for the item rows); when every item is ERROR no charge
   * rows are written.
   */
  async chargeFinderOnSuccess(
    tx: Prisma.TransactionClient,
    params: {
      jobId: string;
      userId: string;
      featureId?: string | null;
      items: Array<{
        symbol: string;
        durationMs: number;
        readiness?: string | null;
      }>;
    },
  ): Promise<number> {
    await tx.$queryRaw`
      SELECT id FROM "users" WHERE id = ${params.userId}::uuid FOR UPDATE
    `;

    const feature = featureCreditInfo(
      params.featureId
        ? resolveFeatureById(params.featureId)
        : resolveFeature({}),
    );

    const reservation = await tx.usageLedger.findUnique({
      where: { idempotencyKey: `job:${params.jobId}` },
    });
    // The reservation row is always deleted, even when no item is billable.
    const periodStart =
      reservation?.periodStart ??
      (await this.currentWindowPeriodStart(tx, params.userId));

    if (reservation) {
      await tx.usageLedger.deleteMany({
        where: { idempotencyKey: `job:${params.jobId}` },
      });
    }

    // Only ACTIONABLE / OBSERVATION items are billed; ERROR items are free
    // (the worker could not run that symbol). When every item is ERROR no
    // charge rows are written at all.
    const billableItems = params.items.filter(
      (item) =>
        item.readiness === 'ACTIONABLE' || item.readiness === 'OBSERVATION',
    );

    let total = 0;

    for (const item of billableItems) {
      const idempotencyKey = `job:${params.jobId}:${item.symbol}`;
      const existing = await tx.usageLedger.findUnique({
        where: { idempotencyKey },
      });

      if (existing && existing.creditsCharged > 0) {
        total += existing.creditsCharged;
        continue;
      }

      const charged = creditsForElapsed(feature, item.durationMs);
      const formula = {
        featureId: feature.featureId,
        complexityLevel: feature.complexityLevel,
        timeScore: feature.timeScore,
        baseCredits: feature.baseCredits,
        elapsedMs: item.durationMs,
        timeMultiplier: timeMultiplier(item.durationMs),
        creditsCharged: charged,
        costUnits: charged,
      };

      if (existing) {
        await tx.usageLedger.update({
          where: { id: existing.id },
          data: formula,
        });
      } else {
        await tx.usageLedger.create({
          data: {
            ...formula,
            userId: params.userId,
            jobId: params.jobId,
            candles: 0,
            periodStart,
            idempotencyKey,
          },
        });
      }

      total += charged;
    }

    return total;
  }

  /**
   * Releases the quota reserved at job creation when the job reaches a final
   * failure. Retries keep the reservation until the last attempt succeeds or
   * fails, so a job is charged at most once.
   */
  async releaseUsage(
    tx: Prisma.TransactionClient,
    jobId: string,
  ): Promise<void> {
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

    const windowStart = creditWindowStart(subscription.currentPeriodStart, now);
    const windowEnd = creditWindowEnd(windowStart);
    const isCreditPlan = subscription.plan.monthlyCredits > 0;

    const [dailyUsed, monthlyUsed, concurrentUsed, creditsSum, carrySum] =
      await Promise.all([
        this.prisma.usageLedger.count({
          where: {
            userId,
            createdAt: { gte: dayStart },
          },
        }),
        this.prisma.usageLedger.count({
          where: {
            userId,
            // Credit plans report the count for the current 30-day window
            // only; legacy count plans keep counting the whole period.
            periodStart: isCreditPlan
              ? { gte: windowStart, lt: windowEnd }
              : {
                  gte: subscription.currentPeriodStart,
                  lt: subscription.currentPeriodEnd,
                },
          },
        }),
        this.prisma.job.count({
          where: {
            userId,
            status: { in: [JobStatus.QUEUED, JobStatus.RUNNING] },
          },
        }),
        this.prisma.usageLedger.aggregate({
          where: {
            userId,
            periodStart: { gte: windowStart, lt: windowEnd },
          },
          _sum: { creditsCharged: true },
        }),
        this.prisma.usageLedger.aggregate({
          where: {
            userId,
            featureId: 'carry_over',
            periodStart: { gte: windowStart, lt: windowEnd },
          },
          _sum: { creditsCharged: true },
        }),
      ]);

    // creditsSum totals every row in the window (carry rows included);
    // subtracting the carry sum yields the non-carry usage. Carry rows are
    // negative, so `carried` is positive and adds back on top of the limit:
    // remaining = limit - used + carried (equals limit - creditsSum).
    const totalCharged = creditsSum._sum.creditsCharged ?? 0;
    const carryCharged = carrySum._sum.creditsCharged ?? 0;
    const carried = -carryCharged;
    const creditsUsed = Math.max(0, totalCharged - carryCharged);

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
        limit: subscription.plan.monthlyJobQuota,
      },
      concurrent: {
        used: concurrentUsed,
        limit: subscription.plan.maxConcurrentJobs,
      },
      maxCandles: subscription.plan.maxCandles,
      credits: {
        used: creditsUsed,
        limit: subscription.plan.monthlyCredits,
        remaining: subscription.plan.monthlyCredits - creditsUsed + carried,
        windowStart,
        windowEnd,
        carried,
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
