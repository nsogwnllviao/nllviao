export interface PlanSummary {
  id: string;
  name: string;
  monthlyJobQuota: number;
  dailyJobQuota: number;
  maxCandles: number;
  maxConcurrentJobs: number;
  allowedAnalyses: string[];
  allowedMethods: string[];
  monthlyCredits: number;
  priceToman: number;
  currency: string;
}
