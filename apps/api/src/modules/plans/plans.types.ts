export interface PlanSummary {
  id: string;
  name: string;
  monthlyCreditQuota: number;
  monthlyJobQuota: number;
  dailyJobQuota: number;
  maxCandles: number;
  maxConcurrentJobs: number;
  allowedAnalyses: string[];
  allowedMethods: string[];
  priceToman: number;
  currency: string;
}
