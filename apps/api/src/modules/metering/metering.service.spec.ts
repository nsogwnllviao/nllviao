import { HttpException } from '@nestjs/common';
import type { Plan } from '@prisma/client';
import { SubscriptionStatus } from '@prisma/client';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { SubscriptionWithPlan } from '../subscriptions/subscriptions.types';
import { MeteringService, nextUtcDay, startOfUtcDay } from './metering.service';
import { QuotaRequest } from './metering.types';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const DAY_IN_MS = 24 * 60 * 60 * 1000;

function makePlan(overrides: Partial<Plan> = {}): Plan {
  return {
    id: 'free',
    name: 'Free',
    monthlyJobQuota: 20,
    dailyJobQuota: 5,
    maxCandles: 1000,
    maxConcurrentJobs: 2,
    allowedAnalyses: ['technical', 'fundamental', 'candle', 'indicator'],
    allowedMethods: ['ml', 'dl'],
    monthlyCredits: 0,
    priceToman: 0,
    currency: 'IRT',
    isActive: true,
    createdAt: new Date('2026-11-12T00:00:00Z'),
    updatedAt: new Date('2026-11-12T00:00:00Z'),
    ...overrides,
  };
}

function makeSubscription(
  plan: Plan,
  overrides: Partial<SubscriptionWithPlan> = {},
): SubscriptionWithPlan {
  const now = new Date();

  return {
    id: 'subscription-1',
    userId: USER_ID,
    planId: plan.id,
    planName: plan.name,
    status: SubscriptionStatus.ACTIVE,
    currentPeriodStart: new Date(now.getTime() - DAY_IN_MS),
    currentPeriodEnd: new Date(now.getTime() + 29 * DAY_IN_MS),
    createdAt: now,
    updatedAt: now,
    plan,
    ...overrides,
  };
}

function validRequest(overrides: Partial<QuotaRequest> = {}): QuotaRequest {
  return {
    analysis: ['technical'],
    method: ['ml'],
    candles: 500,
    ...overrides,
  };
}

interface TxMock {
  $queryRaw: jest.Mock;
  usageLedger: {
    count: jest.Mock;
    aggregate: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
    findUnique: jest.Mock;
    findMany: jest.Mock;
    deleteMany: jest.Mock;
  };
  job: {
    count: jest.Mock;
  };
  subscription: {
    findFirst: jest.Mock;
  };
}

interface PrismaMock {
  user: { findUnique: jest.Mock };
  usageLedger: { count: jest.Mock; aggregate: jest.Mock };
  job: { count: jest.Mock };
}

interface SubscriptionsMock {
  ensureActiveSubscriptionInTransaction: jest.Mock;
  ensureActiveSubscription: jest.Mock;
}

function createTxMock(): TxMock {
  return {
    $queryRaw: jest.fn().mockResolvedValue([{ id: USER_ID }]),
    usageLedger: {
      count: jest.fn().mockResolvedValue(0),
      aggregate: jest.fn().mockResolvedValue({ _sum: { creditsCharged: 0 } }),
      create: jest.fn().mockResolvedValue({}),
      update: jest.fn().mockResolvedValue({}),
      findUnique: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    job: {
      count: jest.fn().mockResolvedValue(0),
    },
    subscription: {
      findFirst: jest.fn().mockResolvedValue(null),
    },
  };
}

function createPrismaMock(): PrismaMock {
  return {
    user: {
      findUnique: jest.fn().mockResolvedValue({ disabledAt: null }),
    },
    usageLedger: {
      count: jest.fn().mockResolvedValue(0),
      aggregate: jest.fn().mockResolvedValue({ _sum: { creditsCharged: 0 } }),
    },
    job: { count: jest.fn().mockResolvedValue(0) },
  };
}

function createSubscriptionsMock(
  subscription: SubscriptionWithPlan,
): SubscriptionsMock {
  return {
    ensureActiveSubscriptionInTransaction: jest
      .fn()
      .mockResolvedValue(subscription),
    ensureActiveSubscription: jest.fn().mockResolvedValue(subscription),
  };
}

function createService(
  prisma: PrismaMock,
  subscriptions: SubscriptionsMock,
): MeteringService {
  return new MeteringService(
    prisma as unknown as PrismaService,
    subscriptions as unknown as SubscriptionsService,
  );
}

async function captureHttpError(
  promise: Promise<unknown>,
): Promise<{ status: number; body: Record<string, unknown> }> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(HttpException);
    const httpError = error as HttpException;
    const response = httpError.getResponse();

    return {
      status: httpError.getStatus(),
      body:
        typeof response === 'string'
          ? { message: response }
          : (response as Record<string, unknown>),
    };
  }

  throw new Error('expected promise to reject');
}

describe('MeteringService', () => {
  let tx: TxMock;
  let prisma: PrismaMock;
  let subscriptions: SubscriptionsMock;
  let service: MeteringService;
  let plan: Plan;
  let subscription: SubscriptionWithPlan;

  beforeEach(() => {
    plan = makePlan();
    subscription = makeSubscription(plan);
    tx = createTxMock();
    prisma = createPrismaMock();
    subscriptions = createSubscriptionsMock(subscription);
    service = createService(prisma, subscriptions);
  });

  describe('UTC helpers', () => {
    it('returns UTC midnight for the given instant', () => {
      expect(startOfUtcDay(new Date('2026-11-13T23:59:59.999Z'))).toEqual(
        new Date('2026-11-13T00:00:00.000Z'),
      );
    });

    it('uses the UTC day, not the process local day', () => {
      expect(startOfUtcDay(new Date('2026-01-01T00:30:00+03:30'))).toEqual(
        new Date('2025-12-31T00:00:00.000Z'),
      );
    });

    it('returns the next UTC midnight, including across a year boundary', () => {
      expect(nextUtcDay(new Date('2026-11-13T12:00:00Z'))).toEqual(
        new Date('2026-11-14T00:00:00.000Z'),
      );
      expect(nextUtcDay(new Date('2026-12-31T12:00:00Z'))).toEqual(
        new Date('2027-01-01T00:00:00.000Z'),
      );
    });
  });

  describe('assertQuota', () => {
    it('rejects an unknown or missing user with 401', async () => {
      tx.$queryRaw.mockResolvedValue([]);

      const error = await captureHttpError(
        service.assertQuota(tx as never, USER_ID, validRequest()),
      );

      expect(error.status).toBe(401);
      expect(error.body).toMatchObject({
        code: 'UNAUTHORIZED',
        message: 'authentication required',
      });
    });

    it('rejects candles above the plan limit with PLAN_LIMIT before writes', async () => {
      plan = makePlan({ maxCandles: 1000 });
      subscription = makeSubscription(plan);
      subscriptions.ensureActiveSubscriptionInTransaction.mockResolvedValue(
        subscription,
      );

      const error = await captureHttpError(
        service.assertQuota(
          tx as never,
          USER_ID,
          validRequest({ candles: 1001 }),
        ),
      );

      expect(error.status).toBe(422);
      expect(error.body).toMatchObject({
        code: 'PLAN_LIMIT',
        details: { field: 'candles', requested: 1001, allowed: 1000 },
      });
      expect(tx.usageLedger.count).not.toHaveBeenCalled();
      expect(tx.job.count).not.toHaveBeenCalled();
    });

    it('rejects an analysis outside the plan allowlist', async () => {
      plan = makePlan({ allowedAnalyses: ['technical'] });
      subscription = makeSubscription(plan);
      subscriptions.ensureActiveSubscriptionInTransaction.mockResolvedValue(
        subscription,
      );

      const error = await captureHttpError(
        service.assertQuota(
          tx as never,
          USER_ID,
          validRequest({ analysis: ['fundamental'] }),
        ),
      );

      expect(error.status).toBe(422);
      expect(error.body).toMatchObject({
        code: 'PLAN_LIMIT',
        details: {
          field: 'analysis',
          requested: 'fundamental',
          allowed: ['technical'],
        },
      });
      expect(tx.usageLedger.count).not.toHaveBeenCalled();
    });

    it('rejects a method outside the plan allowlist', async () => {
      plan = makePlan({ allowedMethods: ['ml'] });
      subscription = makeSubscription(plan);
      subscriptions.ensureActiveSubscriptionInTransaction.mockResolvedValue(
        subscription,
      );

      const error = await captureHttpError(
        service.assertQuota(
          tx as never,
          USER_ID,
          validRequest({ method: ['dl'] }),
        ),
      );

      expect(error.status).toBe(422);
      expect(error.body).toMatchObject({
        code: 'PLAN_LIMIT',
        details: { field: 'method', requested: 'dl', allowed: ['ml'] },
      });
      expect(tx.usageLedger.count).not.toHaveBeenCalled();
    });

    it('rejects when the daily quota is exhausted', async () => {
      tx.usageLedger.count.mockResolvedValueOnce(5);

      const error = await captureHttpError(
        service.assertQuota(tx as never, USER_ID, validRequest()),
      );

      expect(error.status).toBe(429);
      expect(error.body).toMatchObject({
        code: 'QUOTA_EXCEEDED',
        details: { period: 'daily', used: 5, limit: 5 },
      });
      expect(tx.job.count).not.toHaveBeenCalled();
    });

    it('rejects when the monthly quota is exhausted', async () => {
      tx.usageLedger.count.mockResolvedValueOnce(0).mockResolvedValueOnce(20);

      const error = await captureHttpError(
        service.assertQuota(tx as never, USER_ID, validRequest()),
      );

      expect(error.status).toBe(429);
      expect(error.body).toMatchObject({
        code: 'QUOTA_EXCEEDED',
        details: { period: 'monthly', used: 20, limit: 20 },
      });
      expect(tx.job.count).not.toHaveBeenCalled();
    });

    it('rejects when the concurrent job limit is reached', async () => {
      tx.usageLedger.count.mockResolvedValue(0);
      tx.job.count.mockResolvedValueOnce(2);

      const error = await captureHttpError(
        service.assertQuota(tx as never, USER_ID, validRequest()),
      );

      expect(error.status).toBe(429);
      expect(error.body).toMatchObject({
        code: 'CONCURRENCY_LIMIT',
        details: { used: 2, limit: 2 },
      });
    });

    it('counts monthly usage by the stored periodStart window, not createdAt', async () => {
      tx.usageLedger.count.mockResolvedValueOnce(1).mockResolvedValueOnce(2);
      tx.job.count.mockResolvedValueOnce(1);

      await service.assertQuota(tx as never, USER_ID, validRequest());

      expect(tx.usageLedger.count).toHaveBeenCalledTimes(2);
      // Daily stays on createdAt...
      expect(tx.usageLedger.count.mock.calls[0][0]).toMatchObject({
        where: { userId: USER_ID, createdAt: { gte: expect.any(Date) } },
      });
      // ...while monthly uses the periodStart stamped at reservation time.
      expect(tx.usageLedger.count.mock.calls[1][0]).toEqual({
        where: {
          userId: USER_ID,
          periodStart: {
            gte: subscription.currentPeriodStart,
            lt: subscription.currentPeriodEnd,
          },
        },
      });
    });

    it('returns the resolved plan, subscription, and period when within quota', async () => {
      tx.usageLedger.count.mockResolvedValueOnce(1).mockResolvedValueOnce(2);
      tx.job.count.mockResolvedValueOnce(1);

      await expect(
        service.assertQuota(tx as never, USER_ID, validRequest()),
      ).resolves.toEqual({
        plan,
        subscription,
        periodStart: subscription.currentPeriodStart,
        periodEnd: subscription.currentPeriodEnd,
      });
    });
  });

  describe('recordUsage', () => {
    it('writes a zero-credit reservation with the resolved feature formula fields', async () => {
      const periodStart = subscription.currentPeriodStart;

      await service.recordUsage(
        tx as never,
        USER_ID,
        'job-1',
        validRequest({ candles: 750 }),
        periodStart,
      );

      expect(tx.usageLedger.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: USER_ID,
          jobId: 'job-1',
          candles: 750,
          costUnits: 1,
          periodStart,
          creditsCharged: 0,
          idempotencyKey: 'job:job-1',
          featureId: 'forecast_ml',
          complexityLevel: 9,
          baseCredits: 20,
        }),
      });
      const data = tx.usageLedger.create.mock.calls[0][0].data as {
        timeScore: number;
      };
      expect(data.timeScore).toBeCloseTo(8.6);
    });
  });

  describe('credit gate', () => {
    beforeEach(() => {
      plan = makePlan({ id: 'trader_base', monthlyCredits: 40000 });
      subscription = makeSubscription(plan);
      subscriptions.ensureActiveSubscriptionInTransaction.mockResolvedValue(
        subscription,
      );
    });

    it('rejects with 429 credit details when the remaining balance cannot cover the estimate', async () => {
      // forecast_ml estimate at ref 3600ms is 324 credits; only 100 remain.
      tx.usageLedger.aggregate.mockResolvedValue({
        _sum: { creditsCharged: 39900 },
      });

      const error = await captureHttpError(
        service.assertQuota(tx as never, USER_ID, validRequest()),
      );

      expect(error.status).toBe(429);
      expect(error.body).toMatchObject({
        code: 'QUOTA_EXCEEDED',
        details: {
          period: 'credits',
          used: 39900,
          limit: 40000,
          remaining: 100,
          estimatedCredits: 324,
          featureId: 'forecast_ml',
        },
      });
      expect(tx.usageLedger.count).toHaveBeenCalledTimes(1);
      expect(tx.job.count).not.toHaveBeenCalled();
    });

    it('passes the credit gate without the monthly count gate when the balance covers the estimate', async () => {
      tx.usageLedger.aggregate.mockResolvedValue({
        _sum: { creditsCharged: 1000 },
      });
      tx.job.count.mockResolvedValueOnce(0);

      await expect(
        service.assertQuota(tx as never, USER_ID, validRequest()),
      ).resolves.toMatchObject({ plan });

      // Daily count only: the monthly count gate is skipped for credit plans.
      expect(tx.usageLedger.count).toHaveBeenCalledTimes(1);
      expect(tx.usageLedger.aggregate).toHaveBeenCalledWith({
        where: {
          userId: USER_ID,
          periodStart: {
            gte: subscription.currentPeriodStart,
            lt: new Date(
              subscription.currentPeriodStart.getTime() + 30 * DAY_IN_MS,
            ),
          },
        },
        _sum: { creditsCharged: true },
      });
    });

    it('estimates a signal-finder job per symbol', async () => {
      tx.usageLedger.aggregate.mockResolvedValue({
        _sum: { creditsCharged: 39900 },
      });

      const error = await captureHttpError(
        service.assertQuota(
          tx as never,
          USER_ID,
          validRequest({
            strategy: undefined,
            signalFinder: {
              model: 'alirezastrategy',
              symbols: ['BTC/USDT', 'ETH/USDT'],
            },
          }),
        ),
      );

      expect(error.status).toBe(429);
      // alirezastrategy estimate: B20 C9 3600ms = 324 per symbol x2 = 648.
      expect(error.body).toMatchObject({
        details: {
          period: 'credits',
          estimatedCredits: 648,
          featureId: 'alirezastrategy',
        },
      });
    });

    it('subtracts in-flight reservation estimates before gating (no overdraft)', async () => {
      // 300 credits remain after charges; one in-flight forecast_ml
      // reservation estimates another 324, leaving -24 < 324 for this request.
      tx.usageLedger.aggregate.mockResolvedValue({
        _sum: { creditsCharged: 39700 },
      });
      tx.usageLedger.findMany.mockResolvedValue([{ featureId: 'forecast_ml' }]);

      const error = await captureHttpError(
        service.assertQuota(tx as never, USER_ID, validRequest()),
      );

      expect(error.status).toBe(429);
      expect(error.body).toMatchObject({
        code: 'QUOTA_EXCEEDED',
        details: {
          period: 'credits',
          used: 39700,
          limit: 40000,
          remaining: -24,
          reservedCredits: 324,
          estimatedCredits: 324,
        },
      });
      expect(tx.usageLedger.findMany).toHaveBeenCalledWith({
        where: {
          userId: USER_ID,
          periodStart: {
            gte: subscription.currentPeriodStart,
            lt: new Date(
              subscription.currentPeriodStart.getTime() + 30 * DAY_IN_MS,
            ),
          },
          creditsCharged: 0,
          featureId: { not: null },
        },
        select: { featureId: true },
      });
      expect(tx.job.count).not.toHaveBeenCalled();
    });

    it('uses this request estimate for a reservation with an unknown feature', async () => {
      tx.usageLedger.aggregate.mockResolvedValue({
        _sum: { creditsCharged: 39600 },
      });
      tx.usageLedger.findMany.mockResolvedValue([
        { featureId: 'not_in_registry' },
      ]);

      const error = await captureHttpError(
        service.assertQuota(tx as never, USER_ID, validRequest()),
      );

      // remaining 400 - reserved (this request's 324 estimate) = 76 < 324.
      expect(error.status).toBe(429);
      expect(error.body).toMatchObject({
        details: { remaining: 76, reservedCredits: 324 },
      });
    });

    it('passes when the balance after reservations still covers the estimate', async () => {
      tx.usageLedger.aggregate.mockResolvedValue({
        _sum: { creditsCharged: 39000 },
      });
      tx.usageLedger.findMany.mockResolvedValue([{ featureId: 'forecast_ml' }]);
      tx.job.count.mockResolvedValueOnce(0);

      await expect(
        service.assertQuota(tx as never, USER_ID, validRequest()),
      ).resolves.toMatchObject({ plan });
    });
  });

  describe('chargeOnSuccess', () => {
    it('charges the reservation with the formula result and mirrors costUnits', async () => {
      tx.usageLedger.findUnique.mockResolvedValue({
        id: 'ledger-1',
        creditsCharged: 0,
      });

      const charged = await service.chargeOnSuccess(tx as never, {
        jobId: 'job-1',
        userId: USER_ID,
        featureId: 'forecast_ml',
        elapsedMs: 3600,
      });

      expect(charged).toBe(324);
      expect(tx.usageLedger.update).toHaveBeenCalledWith({
        where: { id: 'ledger-1' },
        data: expect.objectContaining({
          featureId: 'forecast_ml',
          complexityLevel: 9,
          baseCredits: 20,
          elapsedMs: 3600,
          timeMultiplier: 1.8,
          creditsCharged: 324,
          costUnits: 324,
        }),
      });
      const data = tx.usageLedger.update.mock.calls[0][0].data as {
        timeScore: number;
      };
      expect(data.timeScore).toBeCloseTo(8.6);
      expect(tx.usageLedger.create).not.toHaveBeenCalled();
    });

    it('is idempotent: an already-charged reservation is not charged again', async () => {
      tx.usageLedger.findUnique.mockResolvedValue({
        id: 'ledger-1',
        creditsCharged: 324,
      });

      await expect(
        service.chargeOnSuccess(tx as never, {
          jobId: 'job-1',
          userId: USER_ID,
          featureId: 'forecast_ml',
          elapsedMs: 3600,
        }),
      ).resolves.toBe(324);

      expect(tx.usageLedger.update).not.toHaveBeenCalled();
      expect(tx.usageLedger.create).not.toHaveBeenCalled();
    });

    it('creates the charged row when the reservation is missing', async () => {
      tx.usageLedger.findUnique.mockResolvedValue(null);
      tx.subscription.findFirst.mockResolvedValue({
        currentPeriodStart: subscription.currentPeriodStart,
      });

      await expect(
        service.chargeOnSuccess(tx as never, {
          jobId: 'job-9',
          userId: USER_ID,
          featureId: 'candlepattern_no_ml',
          elapsedMs: 100,
        }),
      ).resolves.toBe(60);

      expect(tx.usageLedger.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: USER_ID,
          jobId: 'job-9',
          creditsCharged: 60,
          costUnits: 60,
          idempotencyKey: 'job:job-9',
          featureId: 'candlepattern_no_ml',
          // Missing-reservation fallback: current window start from the
          // active subscription, not `now`.
          periodStart: subscription.currentPeriodStart,
        }),
      });
    });

    it('falls back to now for the missing-reservation periodStart without an active subscription', async () => {
      tx.usageLedger.findUnique.mockResolvedValue(null);
      tx.subscription.findFirst.mockResolvedValue(null);

      const before = Date.now();
      await service.chargeOnSuccess(tx as never, {
        jobId: 'job-10',
        userId: USER_ID,
        featureId: 'candlepattern_no_ml',
        elapsedMs: 100,
      });
      const after = Date.now();

      const data = tx.usageLedger.create.mock.calls[0][0].data as {
        periodStart: Date;
      };
      expect(data.periodStart.getTime()).toBeGreaterThanOrEqual(before);
      expect(data.periodStart.getTime()).toBeLessThanOrEqual(after);
    });
  });

  describe('chargeFinderOnSuccess', () => {
    it('deletes the reservation and charges one row per symbol with its own duration', async () => {
      const reservationPeriodStart = subscription.currentPeriodStart;
      tx.usageLedger.findUnique
        .mockResolvedValueOnce({
          id: 'reservation-1',
          creditsCharged: 0,
          periodStart: reservationPeriodStart,
        })
        .mockResolvedValue(null);

      const total = await service.chargeFinderOnSuccess(tx as never, {
        jobId: 'job-finder',
        userId: USER_ID,
        featureId: 'alirezastrategy',
        items: [
          { symbol: 'BTC/USDT', durationMs: 3600, readiness: 'ACTIONABLE' },
          { symbol: 'ETH/USDT', durationMs: 1800, readiness: 'OBSERVATION' },
        ],
      });

      // BTC: 20*9*1.8 = 324; ETH: 20*9*1 = 180.
      expect(total).toBe(504);
      expect(tx.usageLedger.deleteMany).toHaveBeenCalledWith({
        where: { idempotencyKey: 'job:job-finder' },
      });
      expect(tx.usageLedger.create).toHaveBeenCalledTimes(2);
      expect(tx.usageLedger.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          jobId: 'job-finder',
          featureId: 'alirezastrategy',
          creditsCharged: 324,
          elapsedMs: 3600,
          periodStart: reservationPeriodStart,
          idempotencyKey: 'job:job-finder:BTC/USDT',
        }),
      });
      expect(tx.usageLedger.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          creditsCharged: 180,
          elapsedMs: 1800,
          idempotencyKey: 'job:job-finder:ETH/USDT',
        }),
      });
    });

    it('does not bill ERROR items but still deletes the reservation', async () => {
      const reservationPeriodStart = subscription.currentPeriodStart;
      tx.usageLedger.findUnique
        .mockResolvedValueOnce({
          id: 'reservation-1',
          creditsCharged: 0,
          periodStart: reservationPeriodStart,
        })
        .mockResolvedValue(null);

      const total = await service.chargeFinderOnSuccess(tx as never, {
        jobId: 'job-finder',
        userId: USER_ID,
        featureId: 'alirezastrategy',
        items: [
          { symbol: 'BTC/USDT', durationMs: 3600, readiness: 'ACTIONABLE' },
          { symbol: 'DOGE/USDT', durationMs: 3600, readiness: 'ERROR' },
          { symbol: 'ETH/USDT', durationMs: 1800, readiness: 'OBSERVATION' },
        ],
      });

      expect(total).toBe(504);
      expect(tx.usageLedger.deleteMany).toHaveBeenCalledWith({
        where: { idempotencyKey: 'job:job-finder' },
      });
      expect(tx.usageLedger.create).toHaveBeenCalledTimes(2);
      expect(tx.usageLedger.create).not.toHaveBeenCalledWith({
        data: expect.objectContaining({
          idempotencyKey: 'job:job-finder:DOGE/USDT',
        }),
      });
    });

    it('writes no charge rows when every finder item is ERROR', async () => {
      tx.usageLedger.findUnique.mockResolvedValueOnce({
        id: 'reservation-1',
        creditsCharged: 0,
        periodStart: subscription.currentPeriodStart,
      });

      const total = await service.chargeFinderOnSuccess(tx as never, {
        jobId: 'job-finder',
        userId: USER_ID,
        featureId: 'alirezastrategy',
        items: [
          { symbol: 'BTC/USDT', durationMs: 3600, readiness: 'ERROR' },
          { symbol: 'ETH/USDT', durationMs: 1800, readiness: 'ERROR' },
        ],
      });

      expect(total).toBe(0);
      expect(tx.usageLedger.deleteMany).toHaveBeenCalledWith({
        where: { idempotencyKey: 'job:job-finder' },
      });
      expect(tx.usageLedger.create).not.toHaveBeenCalled();
    });
  });

  describe('releaseUsage', () => {
    it('deletes the ledger row for a failed job so quota is released', async () => {
      await service.releaseUsage(tx as never, 'job-1');

      expect(tx.usageLedger.deleteMany).toHaveBeenCalledWith({
        where: { jobId: 'job-1' },
      });
    });
  });

  describe('getUsage', () => {
    it('maps current usage and UTC reset boundaries', async () => {
      prisma.usageLedger.count
        .mockResolvedValueOnce(2)
        .mockResolvedValueOnce(3);
      prisma.job.count.mockResolvedValueOnce(1);

      const usage = await service.getUsage(USER_ID);

      expect(usage).toMatchObject({
        planId: 'free',
        periodStart: subscription.currentPeriodStart,
        periodEnd: subscription.currentPeriodEnd,
        daily: { used: 2, limit: 5 },
        monthly: { used: 3, limit: 20 },
        concurrent: { used: 1, limit: 2 },
        maxCandles: 1000,
      });

      expect(usage.daily.resetsAt.getUTCHours()).toBe(0);
      expect(usage.daily.resetsAt.getUTCMinutes()).toBe(0);
      expect(usage.daily.resetsAt.getUTCSeconds()).toBe(0);
      expect(usage.daily.resetsAt.getUTCMilliseconds()).toBe(0);
      expect(usage.daily.resetsAt.getTime()).toBeGreaterThan(Date.now());
    });

    it('counts monthly usage by the stored periodStart window for /me/usage', async () => {
      prisma.usageLedger.count
        .mockResolvedValueOnce(2)
        .mockResolvedValueOnce(3);
      prisma.job.count.mockResolvedValueOnce(1);

      await service.getUsage(USER_ID);

      expect(prisma.usageLedger.count).toHaveBeenCalledTimes(2);
      expect(prisma.usageLedger.count.mock.calls[0][0]).toMatchObject({
        where: { userId: USER_ID, createdAt: { gte: expect.any(Date) } },
      });
      expect(prisma.usageLedger.count.mock.calls[1][0]).toEqual({
        where: {
          userId: USER_ID,
          periodStart: {
            gte: subscription.currentPeriodStart,
            lt: subscription.currentPeriodEnd,
          },
        },
      });
    });

    it('reports the credit balance for the current 30-day window including carry-over', async () => {
      plan = makePlan({ id: 'trader_base', monthlyCredits: 40000 });
      subscription = makeSubscription(plan);
      subscriptions.ensureActiveSubscription.mockResolvedValue(subscription);
      prisma.usageLedger.count
        .mockResolvedValueOnce(2)
        .mockResolvedValueOnce(3);
      prisma.job.count.mockResolvedValueOnce(1);
      prisma.usageLedger.aggregate
        .mockResolvedValueOnce({ _sum: { creditsCharged: 5000 } })
        .mockResolvedValueOnce({ _sum: { creditsCharged: -1000 } });

      const usage = await service.getUsage(USER_ID);

      // Total in window 5000 includes the -1000 carry row, so non-carry used
      // is 5000 - (-1000) = 6000; remaining = 40000 - 6000 + 1000 = 35000.
      expect(usage.credits).toEqual({
        used: 6000,
        limit: 40000,
        remaining: 35000,
        windowStart: subscription.currentPeriodStart,
        windowEnd: new Date(
          subscription.currentPeriodStart.getTime() + 30 * DAY_IN_MS,
        ),
        carried: 1000,
      });
    });

    it('counts monthly usage in the current credit window for credit plans', async () => {
      plan = makePlan({ id: 'trader_base', monthlyCredits: 40000 });
      const periodStart = new Date(Date.now() - 45 * DAY_IN_MS);
      subscription = makeSubscription(plan, {
        currentPeriodStart: periodStart,
        currentPeriodEnd: new Date(periodStart.getTime() + 180 * DAY_IN_MS),
      });
      subscriptions.ensureActiveSubscription.mockResolvedValue(subscription);
      prisma.usageLedger.count
        .mockResolvedValueOnce(2)
        .mockResolvedValueOnce(7);
      prisma.job.count.mockResolvedValueOnce(1);
      prisma.usageLedger.aggregate
        .mockResolvedValueOnce({ _sum: { creditsCharged: 2000 } })
        .mockResolvedValueOnce({ _sum: { creditsCharged: 0 } });

      const usage = await service.getUsage(USER_ID);

      const expectedWindowStart = new Date(
        periodStart.getTime() + 30 * DAY_IN_MS,
      );
      const expectedWindowEnd = new Date(
        expectedWindowStart.getTime() + 30 * DAY_IN_MS,
      );

      expect(usage.monthly).toEqual({ used: 7, limit: 20 });
      expect(prisma.usageLedger.count.mock.calls[1][0]).toEqual({
        where: {
          userId: USER_ID,
          periodStart: { gte: expectedWindowStart, lt: expectedWindowEnd },
        },
      });
      expect(usage.credits.windowStart).toEqual(expectedWindowStart);
      expect(usage.credits.windowEnd).toEqual(expectedWindowEnd);
      expect(usage.credits.used).toBe(2000);
      expect(usage.credits.remaining).toBe(38000);
    });
  });
});
