export interface PlanSummary {
  id: string;
  name: string;
  monthlyJobQuota: number;
  dailyJobQuota: number;
  maxCandles: number;
  maxConcurrentJobs: number;
  allowedAnalyses: string[];
  allowedMethods: string[];
  priceCents: number;
  currency: string;
}
