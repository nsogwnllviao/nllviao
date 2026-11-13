import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { JobStatus } from '@prisma/client';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { RedisService } from '../../infra/redis/redis.service';
import {
  ForecastResultConsumer,
  type StreamMessage,
} from './result-consumer.service';
import {
  ResultContractValidator,
  type ResultEnvelopePayload,
} from './result-contract.validator';

const JOB_ID = '11111111-1111-4111-8111-111111111111';
const PRODUCED_AT = '2026-11-12T12:00:10Z';

function buildConfig(
  overrides: Partial<Record<string, unknown>> = {},
): ConfigService {
  const values: Record<string, unknown> = {
    FORECAST_RESULTS_STREAM: 'forecast:results',
    FORECAST_DLQ_STREAM: 'forecast:dlq',
    FORECAST_RESULTS_CONSUMER_GROUP: 'forecast-api',
    FORECAST_RESULTS_CONSUMER_NAME: 'api-test',
    FORECAST_RESULTS_CONSUMER_ENABLED: false,
    FORECAST_RESULTS_BLOCK_MS: 100,
    FORECAST_RESULTS_CLAIM_IDLE_MS: 0,
    FORECAST_MAX_RESULT_BYTES: 1024,
    ...overrides,
  };

  return {
    getOrThrow: (key: string) => values[key],
    get: (key: string) => values[key],
  } as unknown as ConfigService;
}

function okEnvelope(
  overrides: Partial<ResultEnvelopePayload> = {},
): ResultEnvelopePayload {
  return {
    schemaVersion: 'result.v1',
    jobId: JOB_ID,
    status: 'OK',
    attempt: 0,
    producedAt: PRODUCED_AT,
    durationMs: 1000,
    result: {
      schemaVersion: 'forecast.v1',
      meta: { symbol: 'BTCUSDT' },
    },
    ...overrides,
  };
}

function message(payload: string | null, id = '1-0'): StreamMessage {
  return { id, payload };
}

function readDlqPayload(xadd: jest.Mock): Record<string, unknown> {
  const call = xadd.mock.calls[0] as [string, string, string, string];

  expect(call[0]).toBe('forecast:dlq');
  expect(call[1]).toBe('*');
  expect(call[2]).toBe('payload');

  return JSON.parse(call[3]) as Record<string, unknown>;
}

describe('ForecastResultConsumer', () => {
  let service: ForecastResultConsumer;
  let prisma: {
    job: { findUnique: jest.Mock; update: jest.Mock; updateMany: jest.Mock };
    forecastResult: { upsert: jest.Mock };
    $transaction: jest.Mock;
  };
  let tx: {
    job: { findUnique: jest.Mock; update: jest.Mock };
    forecastResult: { upsert: jest.Mock };
  };
  let xadd: jest.Mock;
  let xack: jest.Mock;
  let validate: jest.Mock;
  let extractJobId: jest.Mock;
  let logger: Logger;

  beforeEach(() => {
    tx = {
      job: {
        findUnique: jest.fn().mockResolvedValue({
          id: JOB_ID,
          status: JobStatus.QUEUED,
          startedAt: null,
        }),
        update: jest.fn().mockResolvedValue({}),
      },
      forecastResult: {
        upsert: jest.fn().mockResolvedValue({}),
      },
    };

    prisma = {
      job: {
        findUnique: jest.fn().mockResolvedValue({ id: JOB_ID }),
        update: jest.fn().mockResolvedValue({}),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      forecastResult: {
        upsert: jest.fn().mockResolvedValue({}),
      },
      $transaction: jest.fn((callback: (client: typeof tx) => unknown) =>
        callback(tx),
      ),
    };

    xadd = jest.fn().mockResolvedValue('1-0');
    xack = jest.fn().mockResolvedValue(1);

    const redisService = {
      getClient: () => ({ xadd, xack }),
    };

    validate = jest.fn();
    extractJobId = jest.fn();

    const validator = {
      validate,
      extractJobId,
    } as unknown as ResultContractValidator;

    logger = { warn: jest.fn() } as unknown as Logger;

    service = new ForecastResultConsumer(
      prisma as unknown as PrismaService,
      redisService as unknown as RedisService,
      buildConfig(),
      validator,
      logger,
    );
  });

  it('moves malformed JSON to the DLQ and ACKs it', async () => {
    await expect(service.processMessage(message('{bad-json'))).resolves.toBe(
      true,
    );

    const entry = readDlqPayload(xadd);

    expect(entry).toMatchObject({
      schemaVersion: 'dlq.v1',
      sourceStream: 'forecast:results',
      sourceId: '1-0',
      reason: 'invalid_json',
      originalPayload: '{bad-json',
    });
    expect(typeof entry.failedAt).toBe('string');
    expect(xack).toHaveBeenCalledWith(
      'forecast:results',
      'forecast-api',
      '1-0',
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('moves an oversized payload to the DLQ and ACKs it', async () => {
    const raw = 'x'.repeat(1025);

    await expect(service.processMessage(message(raw))).resolves.toBe(true);

    const entry = readDlqPayload(xadd);

    expect(entry.reason).toBe('payload_too_large');
    expect(entry.originalPayload).toBe(raw);
    expect(xack).toHaveBeenCalled();
    expect(validate).not.toHaveBeenCalled();
  });

  it('fails a job with CONTRACT_ERROR and sends invalid contracts to the DLQ', async () => {
    validate.mockReturnValue({ ok: false, errors: ['/status is invalid'] });
    extractJobId.mockReturnValue(JOB_ID);

    await expect(
      service.processMessage(
        message(JSON.stringify({ schemaVersion: 'result.v2', jobId: JOB_ID })),
      ),
    ).resolves.toBe(true);

    expect(prisma.job.updateMany).toHaveBeenCalledWith({
      where: {
        id: JOB_ID,
        status: { in: [JobStatus.QUEUED, JobStatus.RUNNING] },
      },
      data: expect.objectContaining({
        status: JobStatus.FAILED,
        errorCode: 'CONTRACT_ERROR',
        errorMessage: 'invalid result contract',
        errorRetryable: false,
        finishedAt: expect.any(Date),
      }),
    });

    const entry = readDlqPayload(xadd);

    expect(entry.reason).toBe('invalid_contract');
    expect(entry.originalPayload).toEqual({
      schemaVersion: 'result.v2',
      jobId: JOB_ID,
    });
    expect(xack).toHaveBeenCalled();
  });

  it('does not ACK when the DB transaction fails', async () => {
    validate.mockReturnValue({ ok: true, value: okEnvelope() });
    prisma.$transaction.mockRejectedValueOnce(new Error('db down'));

    await expect(
      service.processMessage(message(JSON.stringify(okEnvelope()))),
    ).rejects.toThrow('db down');

    expect(xack).not.toHaveBeenCalled();
    expect(xadd).not.toHaveBeenCalled();
  });

  it('does not ACK when DLQ publishing fails', async () => {
    xadd.mockRejectedValueOnce(new Error('dlq down'));

    await expect(service.processMessage(message('{bad-json'))).rejects.toThrow(
      'dlq down',
    );

    expect(xack).not.toHaveBeenCalled();
  });

  it('ignores and ACKs a duplicate OK for a terminal job without writing', async () => {
    validate.mockReturnValue({ ok: true, value: okEnvelope() });
    tx.job.findUnique.mockResolvedValue({
      id: JOB_ID,
      status: JobStatus.DONE,
      startedAt: new Date(PRODUCED_AT),
    });

    await expect(
      service.processMessage(message(JSON.stringify(okEnvelope()))),
    ).resolves.toBe(true);

    expect(tx.forecastResult.upsert).not.toHaveBeenCalled();
    expect(tx.job.update).not.toHaveBeenCalled();
    expect(xadd).not.toHaveBeenCalled();
    expect(xack).toHaveBeenCalledWith(
      'forecast:results',
      'forecast-api',
      '1-0',
    );
  });

  it('sends a result for a missing job to the DLQ and ACKs it', async () => {
    validate.mockReturnValue({ ok: true, value: okEnvelope() });
    tx.job.findUnique.mockResolvedValue(null);

    await expect(
      service.processMessage(message(JSON.stringify(okEnvelope()))),
    ).resolves.toBe(true);

    const entry = readDlqPayload(xadd);

    expect(entry.reason).toBe('job_not_found');
    expect(xack).toHaveBeenCalled();
    expect(tx.forecastResult.upsert).not.toHaveBeenCalled();
  });

  it('persists an OK result before ACKing', async () => {
    validate.mockReturnValue({ ok: true, value: okEnvelope() });

    await expect(
      service.processMessage(message(JSON.stringify(okEnvelope()))),
    ).resolves.toBe(true);

    expect(tx.forecastResult.upsert).toHaveBeenCalledWith({
      where: { jobId: JOB_ID },
      create: {
        jobId: JOB_ID,
        schemaVersion: 'forecast.v1',
        resultJson: okEnvelope().result,
      },
      update: {
        schemaVersion: 'forecast.v1',
        resultJson: okEnvelope().result,
      },
    });
    expect(tx.job.update).toHaveBeenCalledWith({
      where: { id: JOB_ID },
      data: expect.objectContaining({
        status: JobStatus.DONE,
        finishedAt: expect.any(Date),
      }),
    });
    expect(xack).toHaveBeenCalled();
  });

  it('applies an ERROR envelope as FAILED', async () => {
    const envelope = okEnvelope({
      status: 'ERROR',
      result: undefined,
      error: {
        code: 'DATA_UNAVAILABLE',
        message: 'market data source unavailable',
        retryable: true,
      },
    });
    validate.mockReturnValue({ ok: true, value: envelope });

    await expect(
      service.processMessage(message(JSON.stringify(envelope))),
    ).resolves.toBe(true);

    expect(tx.job.update).toHaveBeenCalledWith({
      where: { id: JOB_ID },
      data: expect.objectContaining({
        status: JobStatus.FAILED,
        errorCode: 'DATA_UNAVAILABLE',
        errorMessage: 'market data source unavailable',
        errorRetryable: true,
        startedAt: new Date(PRODUCED_AT),
        finishedAt: expect.any(Date),
      }),
    });
    expect(xack).toHaveBeenCalled();
  });
});
