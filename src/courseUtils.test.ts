/**
 * Unit tests — Course.Closed_DTS → CourseOffering.Registration_Close_Date__c.
 *
 * Mapping sheet: parse YYYYMMDDHHMMSS (strip trailing ".0"), e.g.
 * "20081025090000.0" → 2008-10-25 09:00:00. 4D times are Stanford local time,
 * so they are read as America/Los_Angeles and sent to Salesforce in UTC.
 */
import { parseClosedDTS } from "./courseUtils";

describe("parseClosedDTS", () => {
  it("parses the mapping sheet example as Pacific time (PDT, UTC-7)", () => {
    expect(parseClosedDTS("20081025090000.0")).toBe("2008-10-25T16:00:00.000Z");
  });

  it("parses 20241_BUS 62 (1 Oct 2024 7:00 PM PDT)", () => {
    expect(parseClosedDTS("20241001190000")).toBe("2024-10-02T02:00:00.000Z");
  });

  it("uses standard time (PST, UTC-8) in winter", () => {
    expect(parseClosedDTS("20250115190000")).toBe("2025-01-16T03:00:00.000Z");
  });

  it("accepts a numeric cell value", () => {
    expect(parseClosedDTS(20241001190000)).toBe("2024-10-02T02:00:00.000Z");
  });

  it("returns null for blank, zero, all-zero and non-numeric values", () => {
    for (const v of [undefined, null, "", "0", 0, "00000000000000", "False"]) {
      expect(parseClosedDTS(v)).toBeNull();
    }
  });

  it("returns null for impossible dates", () => {
    expect(parseClosedDTS("20240231190000")).toBeNull(); // 31 February
    expect(parseClosedDTS("20241301190000")).toBeNull(); // month 13
    expect(parseClosedDTS("20241001250000")).toBeNull(); // hour 25
  });
});
