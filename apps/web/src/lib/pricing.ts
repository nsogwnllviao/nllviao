export type DurationMonths = 1 | 6 | 12;

export interface DurationOption {
  months: DurationMonths;
  discount: number;
}

/**
 * Display-only duration pricing. The API recomputes the payable amount
 * server-side at checkout (priceToman x months with these discounts);
 * these factors mirror the published PDF pricing (6mo -5%/month,
 * 12mo -25%/month) so the UI can show the total before redirect.
 */
export const DURATION_OPTIONS: DurationOption[] = [
  { months: 1, discount: 0 },
  { months: 6, discount: 0.05 },
  { months: 12, discount: 0.25 },
];

export function priceForMonths(monthlyPriceToman: number, months: DurationMonths): number {
  const option = DURATION_OPTIONS.find((item) => item.months === months);
  const discount = option?.discount ?? 0;
  return Math.round(monthlyPriceToman * months * (1 - discount));
}
