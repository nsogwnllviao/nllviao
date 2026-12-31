import type { Plan } from '@prisma/client';
import type { CreditCharge } from '../credits/credits.types';
import type { SubscriptionWithPlan } from '../subscriptions/subscriptions.types';

export interface QuotaRequest {
  analysis: string[];
  method: string[];
  candles: number;
  includeLlm?: boolean;
  featureId?: string;
}

export interface QuotaContext {
  plan: Plan;
  subscription: SubscriptionWithPlan;
  periodStart: Date;
  periodEnd: Date;
  estimate: CreditCharge;
}

export interface UsageWindow {
  used: number;
  limit: number;
}

export interface CreditsSummary {
  balance: number;
  monthlyQuota: number;
  usedThisPeriod: number;
  carriedCreditAmount: number;
  creditBalanceAtPurchase: number;
}

export interface UsageSummary {
  planId: string;
  periodStart: Date;
  periodEnd: Date;
  daily: UsageWindow & { resetsAt: Date };
  monthly: UsageWindow;
  concurrent: UsageWindow;
  maxCandles: number;
  credits: CreditsSummary;
}
