import { messages } from "./messages";

const numberFormatter = new Intl.NumberFormat("fa-IR", {
  maximumFractionDigits: 4,
});

// Sub-unit prices need significant digits instead of a fixed fraction cap:
// assets such as SHIB or PEPE (e.g. 0.00001234) would otherwise render as ۰.
const priceFormatter = new Intl.NumberFormat("fa-IR", {
  maximumSignificantDigits: 6,
});

const percentFormatter = new Intl.NumberFormat("fa-IR", {
  maximumFractionDigits: 2,
});

const signedPercentFormatter = new Intl.NumberFormat("fa-IR", {
  maximumFractionDigits: 2,
  signDisplay: "always",
});

// Non-zero values that collapse to zero at two fraction digits (e.g. 0.00468)
// would otherwise render as a signed "0%" while keeping their sign colour.
const preciseSignedPercentFormatter = new Intl.NumberFormat("fa-IR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
  signDisplay: "always",
});

// Pin the timezone so server and client always render the same text if this
// formatter is ever used during SSR (see the blog-date hydration fix, #150).
const dateTimeFormatter = new Intl.DateTimeFormat("fa-IR", {
  timeZone: "UTC",
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatNumber(value: number): string {
  return numberFormatter.format(value);
}

export function formatPrice(value: number): string {
  // Keep the existing rendering for whole-unit prices and above; only small
  // magnitudes switch to significant digits.
  if (!Number.isFinite(value) || Math.abs(value) >= 1) {
    return numberFormatter.format(value);
  }

  return priceFormatter.format(value);
}

export function formatPercent(value: number): string {
  return `${percentFormatter.format(value)}٪`;
}

export function formatSignedPercent(value: number): string {
  if (!Number.isFinite(value)) {
    return `${signedPercentFormatter.format(value)}٪`;
  }

  if (value !== 0 && Math.abs(value) < 0.005) {
    return `${preciseSignedPercentFormatter.format(value)}٪`;
  }

  return `${signedPercentFormatter.format(value)}٪`;
}

export function formatDateTime(isoDate: string): string {
  return dateTimeFormatter.format(new Date(isoDate));
}

export function formatDurationMs(value: number): string {
  const roundedMilliseconds = Math.round(Math.max(0, value));

  if (roundedMilliseconds < 1000) {
    return `${formatNumber(roundedMilliseconds)} ${messages.forecastMilliseconds}`;
  }

  const totalSeconds = Math.round(roundedMilliseconds / 1000);

  if (totalSeconds < 60) {
    return `${formatNumber(totalSeconds)} ${messages.forecastSeconds}`;
  }

  const minutes = Math.floor(totalSeconds / 60);
  const remainingSeconds = totalSeconds % 60;

  if (remainingSeconds === 0) {
    return `${formatNumber(minutes)} ${messages.forecastMinutes}`;
  }

  return `${formatNumber(minutes)} ${messages.forecastMinutesAndSeconds} ${formatNumber(remainingSeconds)} ${messages.forecastSeconds}`;
}

export function getCurrencyLabel(currency: string): string {
  if (currency === "IRT") {
    return messages.plansCurrencyToman;
  }

  if (currency === "IRR") {
    return messages.plansCurrencyRial;
  }

  return currency;
}

export function getPlanLabel(planId: string): string {
  if (planId === "free") {
    return messages.planFree;
  }

  if (planId === "pro") {
    return messages.planPro;
  }

  if (planId === "trader_starter") {
    return messages.planTraderStarter;
  }

  if (planId === "trader_base") {
    return messages.planTraderBase;
  }

  if (planId === "trader_plus") {
    return messages.planTraderPlus;
  }

  if (planId === "trader_pro") {
    return messages.planTraderPro;
  }

  return planId;
}