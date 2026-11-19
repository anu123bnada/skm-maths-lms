import { describe, expect, it } from "vitest";

import { parseBankDetails, parseBankDetailsInput } from "./bank";

describe("parseBankDetailsInput", () => {
  const good = {
    bank: " Bank of Ceylon ",
    branch: "Kandy",
    account_name: "S  Karunarathne",
    account_no: "0001 2345-678",
  };

  it("accepts complete details, trims them, and round-trips through parseBankDetails", () => {
    const r = parseBankDetailsInput(good);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.stored).toEqual({
      bank: "Bank of Ceylon",
      branch: "Kandy",
      account_name: "S Karunarathne",
      account_no: "0001 2345-678",
    });
    expect(parseBankDetails(r.stored)).toEqual({
      bank: "Bank of Ceylon",
      branch: "Kandy",
      accountName: "S Karunarathne",
      accountNo: "0001 2345-678",
    });
  });

  it("refuses blanks, placeholders and non-numeric account numbers", () => {
    const r = parseBankDetailsInput({
      ...good,
      bank: "",
      branch: "PLACEHOLDER",
      account_no: "12ab34",
    });
    expect(r).toEqual({ ok: false, invalid: ["bank", "branch", "account_no"] });
  });
});
