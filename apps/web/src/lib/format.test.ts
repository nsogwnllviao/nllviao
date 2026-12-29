import { describe, expect, it } from "vitest";
import {
  formatDateTime,
  formatDurationMs,
  formatNumber,
  formatPrice,
  formatSignedPercent,
} from "./format";

// fa-IR Intl output starts with a left-to-right mark; strip it so assertions
// describe what users actually see.
const visible = (value: string) => value.replace(/\u200E/g, "");

describe("formatDateTime", () => {
  it("formats timestamps in the pinned UTC timezone", () => {
    const formatted = formatDateTime("2026-12-15T19:06:33.928Z");

    expect(formatted).toContain("۲۴ آذر ۱۴۰۵");
    expect(formatted).toContain("۱۹:۰۶");
  });
});

describe("formatSignedPercent", () => {
  it("keeps a true zero signed and at two fraction digits", () => {
    expect(visible(formatSignedPercent(0))).toBe("+۰٪");
  });

  it("keeps two fraction digits for normal values", () => {
    expect(visible(formatSignedPercent(1.234))).toBe("+۱٫۲۳٪");
    expect(visible(formatSignedPercent(-1.234))).toBe("−۱٫۲۳٪");
  });

  it("shows more precision for non-zero values that collapse to zero at two digits", () => {
    expect(visible(formatSignedPercent(0.00468))).toBe("+۰٫۰۰۴۷٪");
    expect(visible(formatSignedPercent(-0.00468))).toBe("−۰٫۰۰۴۷٪");
  });

  it("keeps the existing rendering for non-finite values", () => {
    expect(visible(formatSignedPercent(NaN))).toBe("+ناعدد٪");
    expect(visible(formatSignedPercent(Infinity))).toBe("+∞٪");
  });

  it("always uses Persian digits and the percent suffix", () => {
    for (const value of [0, 0.00468, -0.00468, 1.234, -1.234, NaN, Infinity]) {
      const formatted = formatSignedPercent(value);

      expect(formatted.endsWith("٪")).toBe(true);
      expect(formatted).not.toMatch(/[0-9]/);
    }
  });
});

describe("formatPrice", () => {
  it("keeps a true zero at zero", () => {
    expect(visible(formatPrice(0))).toBe("۰");
  });

  it("keeps significant digits for sub-unit prices", () => {
    expect(visible(formatPrice(0.00001234))).toBe("۰٫۰۰۰۰۱۲۳۴");
    expect(visible(formatPrice(0.00009))).toBe("۰٫۰۰۰۰۹");
  });

  it("does not collapse a tiny price to zero", () => {
    const formatted = visible(formatPrice(0.00001234));
    const significantDigits = formatted.replace(/[^۰-۹]/g, "").replace(/^۰+/, "");

    expect(formatted).not.toBe("۰");
    expect(significantDigits.length).toBeGreaterThanOrEqual(4);
  });

  it("keeps the existing rendering for whole-unit prices and above", () => {
    expect(visible(formatPrice(1.5))).toBe("۱٫۵");
    expect(visible(formatPrice(91296.2))).toBe("۹۱٬۲۹۶٫۲");
    expect(formatPrice(91296.2)).toBe(formatNumber(91296.2));
  });

  it("always uses Persian digits", () => {
    for (const value of [0, 0.00001234, 0.00009, 1.5, 91296.2]) {
      expect(formatPrice(value)).not.toMatch(/[0-9]/);
    }
  });
});

describe("formatDurationMs", () => {
  it("keeps sub-second durations in milliseconds", () => {
    expect(formatDurationMs(950)).toBe("۹۵۰ میلی‌ثانیه");
  });

  it("formats multi-second durations in seconds", () => {
    expect(formatDurationMs(2_500)).toBe("۳ ثانیه");
  });

  it("formats long durations as minutes and seconds", () => {
    expect(formatDurationMs(117_000)).toBe("۱ دقیقه و ۵۷ ثانیه");
  });

  it("omits zero seconds for whole minutes", () => {
    expect(formatDurationMs(120_000)).toBe("۲ دقیقه");
  });

  it("carries rounded seconds into the next minute", () => {
    expect(formatDurationMs(59_600)).toBe("۱ دقیقه");
    expect(formatDurationMs(119_500)).toBe("۲ دقیقه");
    expect(formatDurationMs(119_400)).toBe("۱ دقیقه و ۵۹ ثانیه");
  });

  it("clamps negative values to zero", () => {
    expect(formatDurationMs(-10)).toBe("۰ میلی‌ثانیه");
  });
});
