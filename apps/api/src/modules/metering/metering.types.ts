import type { Plan } from '@prisma/client';
import type { SubscriptionWithPlan } from '../subscriptions/subscriptions.types';

export interface SignalFinderRequest {
  model: string;
  symbols: string[];
  maxSignals?: number;
}

export interface QuotaRequest {
  analysis: string[];
  method: string[];
  candles: number;
  includeLlm?: boolean;
  strategy?: string;
  signalFinder?: SignalFinderRequest;
}

export interface QuotaContext {
  plan: Plan;
  subscription: SubscriptionWithPlan;
  periodStart: Date;
  periodEnd: Date;
}

export interface UsageWindow {
  used: number;
  limit: number;
}

export interface CreditUsage {
  used: number;
  limit: number;
  remaining: number;
  windowStart: Date;
  windowEnd: Date;
  carried: number;
}

export interface UsageSummary {
  planId: string;
  periodStart: Date;
  periodEnd: Date;
  daily: UsageWindow & { resetsAt: Date };
  monthly: UsageWindow;
  concurrent: UsageWindow;
  maxCandles: number;
  credits: CreditUsage;
}
