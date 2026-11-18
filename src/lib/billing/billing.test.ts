import { describe, expect, it } from "vitest";

import { invoiceReference, parseBankDetails } from "./bank";
import { paymentErrorCode, PAYMENT_ERROR_CODES } from "./errors";
import { checkSlip, detectSlipKind, SLIP_MAX_BYTES, slipObjectPath } from "./slip";
import { colomboMonthStart, summariseInvoices, type SummaryInvoice } from "./summarise";
import { payments } from "@/i18n/modules/payments";

const bytes = (...values: number[]) => new Uint8Array([...values, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);

describe("slip files", () => {
  it("detects JPEG, PNG, WebP and PDF from the bytes", () => {
    expect(detectSlipKind(bytes(0xff, 0xd8, 0xff, 0xe0))?.ext).toBe("jpg");
    expect(detectSlipKind(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))?.ext).toBe("png");
    expect(detectSlipKind(bytes(0x25, 0x50, 0x44, 0x46, 0x2d))?.ext).toBe("pdf");
    const webp = new Uint8Array(16);
    webp.set([0x52, 0x49, 0x46, 0x46], 0);
    webp.set([0x57, 0x45, 0x42, 0x50], 8);
    expect(detectSlipKind(webp)?.ext).toBe("webp");
  });

  it("refuses scripts, HTML, SVG and executables even with an image name", () => {
    const text = (s: string) => new TextEncoder().encode(s);
    expect(detectSlipKind(text("<script>alert(1)</script>"))).toBeNull();
    expect(detectSlipKind(text("<svg xmlns='http://www.w3.org/2000/svg'></svg>"))).toBeNull();
    expect(detectSlipKind(text("<!doctype html>"))).toBeNull();
    expect(detectSlipKind(bytes(0x4d, 0x5a))).toBeNull(); // Windows executable
    expect(detectSlipKind(new Uint8Array(0))).toBeNull();
  });

  it("enforces the 5 MB limit and rejects empty files", () => {
    const jpeg = bytes(0xff, 0xd8, 0xff);
    expect(checkSlip(jpeg.length, jpeg)).toMatchObject({ ok: true });
    expect(checkSlip(0, new Uint8Array(0))).toEqual({ ok: false, code: "slip_missing" });
    expect(checkSlip(SLIP_MAX_BYTES + 1, jpeg)).toEqual({ ok: false, code: "slip_too_large" });
    expect(checkSlip(10, bytes(1, 2, 3))).toEqual({ ok: false, code: "slip_type" });
  });

  it("stores under the student's own folder with a server-chosen name", () => {
    const kind = { ext: "png", mime: "image/png" } as const;
    expect(slipObjectPath("stu", "abc", kind)).toBe("stu/abc.png");
  });
});

describe("bank details", () => {
  const real = { bank: "Bank X", branch: "Kandy", account_name: "S. K.", account_no: "123456" };

  it("accepts complete details", () => {
    expect(parseBankDetails(real)).toEqual({
      bank: "Bank X",
      branch: "Kandy",
      accountName: "S. K.",
      accountNo: "123456",
    });
  });

  it("never returns placeholder, partial or malformed details", () => {
    expect(
      parseBankDetails({
        bank: "PLACEHOLDER",
        branch: "PLACEHOLDER",
        account_name: "PLACEHOLDER",
        account_no: "PLACEHOLDER",
      }),
    ).toBeNull();
    expect(parseBankDetails({ ...real, account_no: "placeholder" })).toBeNull();
    expect(parseBankDetails({ ...real, branch: "" })).toBeNull();
    expect(parseBankDetails({ ...real, bank: 5 })).toBeNull();
    for (const bad of [null, undefined, "x", 3, [], true]) expect(parseBankDetails(bad)).toBeNull();
  });

  it("formats the transfer reference", () => {
    expect(invoiceReference(7)).toBe("SKM-000007");
    expect(invoiceReference(123456)).toBe("SKM-123456");
  });
});

describe("error codes", () => {
  it("maps database codes, index names and permission errors", () => {
    expect(paymentErrorCode({ message: "amount_exceeds_balance" })).toBe("amount_exceeds_balance");
    expect(
      paymentErrorCode({
        code: "23505",
        message: 'duplicate key value violates unique constraint "payments_slip_hash_idx"',
      }),
    ).toBe("duplicate_slip");
    expect(
      paymentErrorCode({ message: 'duplicate key ... "payments_one_pending_per_invoice_idx"' }),
    ).toBe("duplicate_pending");
    expect(paymentErrorCode({ code: "42501", message: "permission denied for table" })).toBe(
      "forbidden",
    );
    expect(paymentErrorCode({ code: "XX000", message: "relation does not exist" })).toBe("unknown");
    expect(paymentErrorCode(null)).toBe("unknown");
  });

  it("has an English and a Sinhala message for every code", () => {
    for (const code of PAYMENT_ERROR_CODES) {
      expect(payments.en.errors[code], `en ${code}`).toBeTruthy();
      expect(payments.si.errors[code], `si ${code}`).toBeTruthy();
    }
  });
});

describe("billing summary", () => {
  const invoice = (over: Partial<SummaryInvoice>): SummaryInvoice => ({
    id: "i",
    invoiceNo: 1,
    classId: "c",
    billingMonth: "2027-01-01",
    amountLkr: 2500,
    status: "unpaid",
    ...over,
  });
  // 10:00 Sri Lanka time on 15 January 2027
  const now = new Date("2027-01-15T04:30:00Z");

  it("uses the Sri Lanka calendar month, even just after UTC midnight at the month end", () => {
    expect(colomboMonthStart(now)).toBe("2027-01-01");
    // 31 Jan 20:00 UTC is already 1 Feb in Sri Lanka
    expect(colomboMonthStart(new Date("2027-01-31T20:00:00Z"))).toBe("2027-02-01");
  });

  it("is empty when there are no invoices", () => {
    expect(summariseInvoices([], now)).toMatchObject({
      outstandingCount: 0,
      outstandingTotalLkr: 0,
      currentMonthStatus: "none",
    });
  });

  it("totals outstanding invoices oldest first and ignores paid, waived and void", () => {
    const summary = summariseInvoices(
      [
        invoice({ id: "a", billingMonth: "2027-01-01", status: "pending_review" }),
        invoice({ id: "b", billingMonth: "2026-12-01", status: "unpaid", amountLkr: 3000 }),
        invoice({ id: "c", billingMonth: "2026-11-01", status: "paid" }),
        invoice({ id: "d", billingMonth: "2026-10-01", status: "waived" }),
        invoice({ id: "e", billingMonth: "2026-09-01", status: "void" }),
      ],
      now,
    );
    expect(summary.outstanding.map((i) => i.id)).toEqual(["b", "a"]);
    expect(summary.outstandingTotalLkr).toBe(5500);
    expect(summary.pendingReviewCount).toBe(1);
  });

  it("reports the least-paid status of this month across classes", () => {
    const month = (statuses: SummaryInvoice["status"][]) =>
      summariseInvoices(
        statuses.map((status, n) => invoice({ id: String(n), status })),
        now,
      ).currentMonthStatus;
    expect(month(["paid", "unpaid"])).toBe("unpaid");
    expect(month(["paid", "pending_review"])).toBe("pending_review");
    expect(month(["paid", "waived"])).toMatch(/paid|waived/);
    expect(month(["void"])).toBe("none");
  });
});
