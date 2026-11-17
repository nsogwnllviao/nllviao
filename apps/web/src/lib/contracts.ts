export interface PublicUser {
  id: string;
  email: string;
  createdAt: string;
}

export interface AuthSessionResponse {
  user: PublicUser;
  accessToken: string;
}

export interface MeResponse {
  user: PublicUser;
  subscription: SubscriptionSummary | null;
}

export type JobStatus =
  | "QUEUED"
  | "RUNNING"
  | "DONE"
  | "FAILED"
  | "EXPIRED";

export interface UsageWindow {
  used: number;
  limit: number;
}

export interface UsageSummary {
  planId: string;
  periodStart: string;
  periodEnd: string;
  daily: UsageWindow & { resetsAt: string };
  monthly: UsageWindow;
  concurrent: UsageWindow;
  maxCandles: number;
}

export interface JobListItem {
  id: string;
  status: JobStatus;
  symbol: string | null;
  timeframe: string | null;
  createdAt: string;
  finishedAt: string | null;
  errorCode: string | null;
}

export interface JobListResponse {
  jobs: JobListItem[];
}

export type ForecastMarket = "crypto" | "forex" | "stock";

export type ForecastTimeframe =
  | "1m"
  | "5m"
  | "15m"
  | "30m"
  | "1h"
  | "4h"
  | "1d";

export type ForecastAnalysis =
  | "technical"
  | "fundamental"
  | "candle"
  | "indicator";

export type ForecastMethod = "ml" | "dl";

export type SubscriptionStatus =
  | "ACTIVE"
  | "PENDING"
  | "CANCELED"
  | "EXPIRED";

export interface PlanSummary {
  id: string;
  name: string;
  monthlyJobQuota: number;
  dailyJobQuota: number;
  maxCandles: number;
  maxConcurrentJobs: number;
  allowedAnalyses: ForecastAnalysis[];
  allowedMethods: ForecastMethod[];
  priceToman: number;
  currency: string;
}

export type PaymentStatus = "PENDING" | "PAID" | "FAILED" | "CANCELED";

export interface CheckoutPayment {
  id: string;
  status: PaymentStatus;
  amountToman: number;
  currency: string;
  redirectUrl: string;
}

export interface CheckoutResponse {
  payment: CheckoutPayment;
}

export interface PaymentSummary {
  id: string;
  status: PaymentStatus;
  amountToman: number;
  currency: string;
  provider: string;
  refId: string | null;
  paidAt: string | null;
  createdAt: string;
  plan: PlanSummary;
}

export interface SubscriptionSummary {
  id: string;
  status: SubscriptionStatus;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  plan: PlanSummary;
}

export interface PlansResponse {
  plans: PlanSummary[];
}

export interface ActivateSubscriptionResponse {
  subscription: SubscriptionSummary;
}

export type ForecastSession =
  | "utc"
  | "new_york"
  | "japan"
  | "california"
  | "england"
  | "london";

export interface CreateForecastRequest {
  market: ForecastMarket;
  symbol: string;
  timeframe: ForecastTimeframe;
  analysis: ForecastAnalysis[];
  method: ForecastMethod[];
  candles: number;
}

export interface CreateForecastResponse {
  jobId: string;
  status: "QUEUED";
  pollAfterMs: number;
}

export type ForecastOperation = "long" | "short" | "stayout";

export type RiskLevel = "low" | "medium" | "high";

export type ModelDirection = "up" | "down" | "flat";

export type ModelKind =
  | "technical"
  | "fundamental"
  | "candle_pattern"
  | "indicator";

export type ForecastWarningCode =
  | "NEWS_OFFLINE"
  | "SERIES_TRUNCATED"
  | "DATA_SOURCE_UNKNOWN"
  | "MODEL_ERROR"
  | "LEVERAGE_DATASET_MISSING";

export interface ForecastCandle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface ForecastIndicatorPoint {
  time: number;
  value: number;
}

export interface ForecastMeta {
  engineVersion: string;
  createdAt: string;
  market: ForecastMarket;
  symbol: string;
  timeframe: ForecastTimeframe;
  session: ForecastSession;
  analysis: ForecastAnalysis[];
  methods: ForecastMethod[];
  dataSource: string;
  candlesRequested: number;
  candlesUsed: number;
  durationMs: number;
}

export interface ForecastPrice {
  current: number;
  target: number;
  changePct: number;
}

export interface ForecastSeries {
  limit: number;
  totalCandles: number;
  truncated: boolean;
  candles: ForecastCandle[];
  indicators: {
    ema12: ForecastIndicatorPoint[];
    ema26: ForecastIndicatorPoint[];
    bbUpper: ForecastIndicatorPoint[];
    bbLower: ForecastIndicatorPoint[];
  };
}

export interface ForecastIndicatorsLatest {
  ema12: number | null;
  ema26: number | null;
  macd: number | null;
  rsi14: number | null;
  atr14: number | null;
  bbWidth: number | null;
  channelPos: number | null;
}

export interface ForecastLevels {
  support: number[];
  resistance: number[];
  pivot: number;
}

export interface ForecastSignal {
  operation: ForecastOperation;
  confidencePct: number;
  riskReward: number;
  entry: number;
  stopLoss: number;
  takeProfits: number[];
  suggestedLeverage: number;
  appliedLeverage: number;
}

export interface ForecastRisk {
  level: RiskLevel;
  riskPerUnit: number;
  notes: string[];
}

export interface ForecastModelMetrics {
  r2: number;
  mae: number;
  rmse: number;
  directionAccuracy: number;
}

export interface ForecastModelItem {
  name: string;
  kind: ModelKind;
  method: ForecastMethod;
  prediction: number | null;
  direction: ModelDirection;
  metrics?: ForecastModelMetrics;
  passed: boolean;
  included: boolean;
  error?: string;
}

export interface ForecastModels {
  accepted: string[];
  rejected: string[];
  items: ForecastModelItem[];
}

export interface ForecastQualityGate {
  usedModels: number;
  totalModels: number;
  allPassed: boolean;
  policy: string;
}

export interface ForecastWarning {
  code: string;
  message: string;
}

export interface ForecastResult {
  schemaVersion: "forecast.v1";
  meta: ForecastMeta;
  price: ForecastPrice;
  series: ForecastSeries;
  indicatorsLatest: ForecastIndicatorsLatest;
  levels: ForecastLevels;
  signal: ForecastSignal;
  risk: ForecastRisk;
  models: ForecastModels;
  qualityGate: ForecastQualityGate;
  warnings: ForecastWarning[];
}

export interface ForecastRequestSummary {
  market: ForecastMarket;
  symbol: string;
  timeframe: ForecastTimeframe;
  analysis: ForecastAnalysis[];
  method: ForecastMethod[];
  candles: number;
  session?: ForecastSession;
}

export interface ForecastJobError {
  code: string;
  message: string | null;
  retryable: boolean;
}

export interface ForecastJob {
  id: string;
  status: JobStatus;
  request: ForecastRequestSummary;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  error: ForecastJobError | null;
}

export interface ForecastJobResponse {
  job: ForecastJob;
  result: ForecastResult | null;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    requestId: string;
    details?: unknown;
  };
}

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";
