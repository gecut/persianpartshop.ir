import { describe, expect, test } from "bun:test"
import { formatInquiryCtaLabel } from "./_inquiry-cta-label"

describe("formatInquiryCtaLabel", () => {
  test("formats exact wording for a single inquiry warehouse", () => {
    expect(formatInquiryCtaLabel([{ name: "انبار کارخانه" }])).toBe(
      "۱ مورد قابل استعلام از انبار کارخانه",
    )
  })

  test("formats slash-separated warehouse names when multiple inquiry warehouses exist", () => {
    expect(
      formatInquiryCtaLabel([
        { name: "انبار کارخانه" },
        { name: "انبار مرکزی" },
      ]),
    ).toBe("۱ مورد قابل استعلام (انبار کارخانه / انبار مرکزی)")
  })

  test("falls back cleanly when supplyWarehouses is empty or undefined", () => {
    expect(formatInquiryCtaLabel([])).toBe("۱ مورد قابل استعلام")
    expect(formatInquiryCtaLabel(undefined)).toBe("۱ مورد قابل استعلام")
  })

  test("deduplicates repeated names, ignores blanks, and formats multi-item counts with Persian digits", () => {
    expect(
      formatInquiryCtaLabel(
        [{ name: "  انبار کارخانه  " }, { name: "انبار کارخانه" }, { name: "   " }],
        3,
      ),
    ).toBe("۳ مورد قابل استعلام از انبار کارخانه")
    expect(
      formatInquiryCtaLabel(
        [{ name: "انبار الف" }, { name: "انبار ب" }],
        2,
      ),
    ).toBe("۲ مورد قابل استعلام (انبار الف / انبار ب)")
  })
})
