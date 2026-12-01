/**
 * Unit tests — Transcript Allowance Backfill: per-row and per-student formula.
 *
 * Confirms the architect-approved rule (Trevor, 2026-12-01): only rows with a
 * real Sent_Date count, fulfilled = Quantity_Total - Unfullfilled_Quantity,
 * summed per student across all-time, then Free_Transcripts_Remaining__c =
 * max(0, 5 - total).
 */
import { rowFulfilledCount, remainingFromTotal } from "./transcriptAllowanceBackfillFlow";
import { normalizeStudentId } from "./utils";

describe("normalizeStudentId", () => {
  it("strips leading zeros from numeric IDs", () => {
    expect(normalizeStudentId("01038173")).toBe("1038173");
    expect(normalizeStudentId("09979891")).toBe("9979891");
  });

  it("leaves non-numeric IDs unchanged", () => {
    expect(normalizeStudentId("SP51387")).toBe("SP51387");
  });

  it("collapses an all-zero ID to \"0\" instead of blank", () => {
    expect(normalizeStudentId("000")).toBe("0");
  });

  it("returns \"\" for blank input", () => {
    expect(normalizeStudentId(undefined)).toBe("");
    expect(normalizeStudentId("")).toBe("");
  });

  it("makes the two historical variants of the same student collide", () => {
    // Real case found in UAT (2026-12-01): "09979891" and "9979891" were two
    // different aggregation keys for the same real student before this fix.
    expect(normalizeStudentId("09979891")).toBe(normalizeStudentId("9979891"));
  });
});

describe("rowFulfilledCount", () => {
  it("returns 0 when Sent_Date is missing", () => {
    expect(
      rowFulfilledCount({ Quantity_Total: "5", Unfullfilled_Quantity: "1" }),
    ).toBe(0);
  });

  it("returns 0 when Sent_Date is the 4D sentinel null", () => {
    expect(
      rowFulfilledCount({
        Sent_Date: "00/00/00",
        Quantity_Total: "5",
        Unfullfilled_Quantity: "1",
      }),
    ).toBe(0);
  });

  it("computes Quantity_Total - Unfullfilled_Quantity when Sent_Date is present", () => {
    expect(
      rowFulfilledCount({
        Sent_Date: "5/30/2012",
        Quantity_Total: "5",
        Unfullfilled_Quantity: "1",
      }),
    ).toBe(4);
  });

  it("treats blank quantities as 0", () => {
    expect(rowFulfilledCount({ Sent_Date: "5/30/2012" })).toBe(0);
  });
});

describe("remainingFromTotal", () => {
  it("customer A: 2 total fulfilled -> 3 remaining", () => {
    // row1: 2 - 1 = 1, row100: 3 - 2 = 1 -> total 2
    expect(remainingFromTotal(2)).toBe(3);
  });

  it("customer B: 6 total fulfilled -> floors at 0", () => {
    // row2: 5 - 1 = 4, row100: 4 - 2 = 2 -> total 6
    expect(remainingFromTotal(6)).toBe(0);
  });

  it("never goes negative for very high totals", () => {
    expect(remainingFromTotal(90)).toBe(0);
  });
});
