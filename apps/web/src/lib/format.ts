const numberFormatter = new Intl.NumberFormat("fa-IR", {
  maximumFractionDigits: 4,
});

const percentFormatter = new Intl.NumberFormat("fa-IR", {
  maximumFractionDigits: 2,
});

const signedPercentFormatter = new Intl.NumberFormat("fa-IR", {
  maximumFractionDigits: 2,
  signDisplay: "always",
});

const dateTimeFormatter = new Intl.DateTimeFormat("fa-IR", {
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatNumber(value: number): string {
  return numberFormatter.format(value);
}

export function formatPercent(value: number): string {
  return `${percentFormatter.format(value)}٪`;
}

export function formatSignedPercent(value: number): string {
  return `${signedPercentFormatter.format(value)}٪`;
}

export function formatDateTime(isoDate: string): string {
  return dateTimeFormatter.format(new Date(isoDate));
}
