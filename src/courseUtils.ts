// ── Date ──────────────────────────────────────────────────────────────────────

export function parseCourseDate(v: string | undefined | null): string | null {
  const s = (v ?? "").trim();
  if (!s || s === "00/00/0000" || s === "00/00/00") return null;
  const parts = s.split("/");
  if (parts.length !== 3) return null;
  const [m, d, y] = parts;
  const year = y.length === 2 ? "20" + y : y;
  const iso = `${year}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  if (isNaN(Date.parse(iso))) return null;
  return iso + "T00:00:00.000Z";
}

// ── Duration ─────────────────────────────────────────────────────────────────

export function parseDuration(v: string | undefined | null): number | null {
  if (!v?.trim()) return null;
  const s = v.trim();
  const weekMatch = s.match(/(\d+\.?\d*)\s*week/i);
  if (weekMatch) return parseFloat(weekMatch[1]);
  if (/1\s*day/i.test(s)) return 0.14;
  const dayMatch = s.match(/(\d+)\s*day/i);
  if (dayMatch) return Math.round((parseInt(dayMatch[1], 10) / 7) * 100) / 100;
  return null;
}

// Parses "2 days" / "5 weeks" / "1 day" etc. into split value + unit for
// Duration_Value__c (Number) and Duration_Unit__c (Picklist: Days, Weeks).
export function parseDurationSplit(
  v: string | undefined | null,
): { value: number; unit: "Days" | "Weeks" } | null {
  if (!v?.trim()) return null;
  const s = v.trim();
  const weekMatch = s.match(/(\d+\.?\d*)\s*week/i);
  if (weekMatch) return { value: parseFloat(weekMatch[1]), unit: "Weeks" };
  const dayMatch = s.match(/(\d+\.?\d*)\s*day/i);
  if (dayMatch) return { value: parseFloat(dayMatch[1]), unit: "Days" };
  return null;
}

// ── Enrollment status ─────────────────────────────────────────────────────────

export function normaliseEnrollmentStatus(
  raw: string | undefined | null,
  cancelled: boolean,
): string {
  if (cancelled) return "Cancelled";
  const map: Record<string, string> = {
    open: "Open",
    pending: "Pending",
    closedweb: "ClosedWeb",
    closed: "Closed",
    cancelled: "Cancelled",
    full: "Full",
    true: "Open",
    false: "Closed",
    "1": "Open",
    "0": "Closed",
  };
  return map[(raw ?? "").toLowerCase().trim()] ?? "Closed";
}

// ── Catalog notes ─────────────────────────────────────────────────────────────

/**
 * Clean catalog notes for a Salesforce Rich Text Area field.
 * Replaces _4DNL_ tokens with newlines. HTML tags (<br>, <b>, <i>, etc.)
 * are preserved as-is since the target field is Rich Text Area.
 */
export function normaliseCatalogNotes(v: string | undefined | null): string | null {
  if (!v?.trim()) return null;
  return v.replace(/_4DNL_/g, "\n").trim();
}

/**
 * Strip HTML tags and cap the result to a max length, for plain Text fields
 * (unlike normaliseCatalogNotes above, which deliberately keeps HTML since
 * its targets are Rich Text Area fields). Some source titles contain inline
 * formatting tags (e.g. <span style="font-style:italic">) that push an
 * otherwise-short title past a 255-char Text field limit — stripping the
 * tags removes that bloat; the length cap is a safety net for any title
 * still too long after stripping.
 */
export function stripHtmlForTextField(
  v: string | undefined | null,
  maxLength = 255,
): string {
  const s = (v ?? "").replace(/<[^>]*>/g, "").trim();
  return s.slice(0, maxLength);
}

// ── Notes merge ───────────────────────────────────────────────────────────────

export function mergeNotes(
  a: string | undefined | null,
  b: string | undefined | null,
): string | null {
  const parts = [a, b]
    .map((s) => s?.trim())
    .filter((s): s is string => Boolean(s));
  return parts.length > 0 ? parts.join(" | ") : null;
}

// ── Boolean ───────────────────────────────────────────────────────────────────

export function parseBool(v: string | undefined | null): boolean | null {
  if (v === null || v === undefined || v === "") return null;
  const s = String(v).trim().toLowerCase();
  if (s === "true" || s === "1" || s === "yes") return true;
  if (s === "false" || s === "0" || s === "no") return false;
  return null;
}

// ── Roster email ──────────────────────────────────────────────────────────────

export function normaliseRosterEmail(v: string | undefined | null): string | null {
  if (!v?.trim()) return null;
  const s = v.trim();
  if (s === "FALSE" || s === "0") return null;
  return s;
}

// ── Closed_DTS ────────────────────────────────────────────────────────────────

/**
 * Course.Closed_DTS → CourseOffering.Registration_Close_Date__c (DateTime).
 *
 * Mapping sheet: parse the concatenated YYYYMMDDHHMMSS string (strip a
 * trailing ".0"), e.g. "20081025090000.0" → 2008-10-25 09:00:00. Non-numeric
 * values ("False"), all-zero placeholders and impossible dates → null.
 *
 * 4D times are Stanford local time, so the value is read as
 * America/Los_Angeles (daylight saving aware) and returned as a UTC ISO
 * string, e.g. "20241001190000" → "2024-10-02T02:00:00.000Z" (7:00 PM PDT).
 */
export function parseClosedDTS(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  let s = typeof v === "number" ? Math.round(v).toString() : String(v).trim();
  if (/e\+/i.test(s)) s = Math.round(parseFloat(s)).toString();
  s = s.replace(/\.0+$/, "");
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(s);
  if (!m) return null;
  const [y, mo, d, h, mi, se] = m.slice(1).map(Number);
  if (y < 1900 || mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || se > 59)
    return null;
  const utc = pacificToUtc(y, mo, d, h, mi, se);
  if (utc === null) return null;
  return new Date(utc).toISOString();
}

/** Wall-clock time in America/Los_Angeles → UTC epoch ms (DST aware). */
function pacificToUtc(
  y: number, mo: number, d: number, h: number, mi: number, se: number,
): number | null {
  const asUtc = Date.UTC(y, mo - 1, d, h, mi, se);
  // Reject roll-overs such as 31 February.
  const check = new Date(asUtc);
  if (check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null;
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    hourCycle: "h23",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  });
  const offsetAt = (ms: number): number => {
    const p = Object.fromEntries(
      fmt.formatToParts(new Date(ms)).map((x) => [x.type, x.value]),
    );
    const wall = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
    return wall - ms; // negative: Pacific is behind UTC
  };
  // Two passes settle the offset correctly around DST changes.
  let guess = asUtc - offsetAt(asUtc);
  guess = asUtc - offsetAt(guess);
  return guess;
}

// ── Format ────────────────────────────────────────────────────────────────────

export function normaliseFormat(
  format: string | undefined | null,
  hybrid: string | undefined | null,
): string | null {
  // Hybrid column: boolean true or text "Large Hybrid"/"Small Hybrid" → Flex Hybrid
  const h = (hybrid ?? "").trim().toLowerCase();
  if (parseBool(hybrid) === true || h === "large hybrid" || h === "small hybrid")
    return "Flex Hybrid";
  if (!format?.trim()) return null;
  const map: Record<string, string> = {
    "on campus": "On-campus",
    "on-campus course": "On-campus",
    "on-campus": "On-campus",
    "off-campus": "Off-campus",
    online: "Online",
    "online course": "Online",
    "flex online": "Flex Online",
    "flex hybrid": "Flex Hybrid",
    "live online": "Live Online",
  };
  // Org picklist: On-campus, Online, Flex Online, Flex Hybrid, Live Online,
  // Off-campus, Hybrid. Unmapped/junk source text must not be written raw.
  return map[format.trim().toLowerCase()] ?? null;
}

/**
 * Derive Format__c from the section suffix when the Format column is empty.
 * W = Flex Online, H = On-campus, Z = Live Online
 * A/B/C/D/E and others = parallel sections only, no format implied.
 */
export function formatFromSuffix(suffix: string | null): string | null {
  if (!suffix) return null;
  const s = suffix.toUpperCase();
  if (s === "W") return "Flex Online";
  if (s === "H") return "On-campus";
  if (s === "Z") return "Live Online";
  return null;
}

// ── Weekdays ──────────────────────────────────────────────────────────────────

export function parseWeekdays(s: string | undefined | null): Record<string, boolean> {
  const flags: Record<string, boolean> = {
    IsMonday: false,
    IsTuesday: false,
    IsWednesday: false,
    IsThursday: false,
    IsFriday: false,
    IsSaturday: false,
    IsSunday: false,
  };
  if (!s?.trim()) return flags;
  const parts = s
    .toLowerCase()
    .split(/[,/\s&]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  for (const part of parts) {
    if (part.startsWith("mon")) flags.IsMonday = true;
    if (part.startsWith("tue")) flags.IsTuesday = true;
    if (part.startsWith("wed")) flags.IsWednesday = true;
    if (part.startsWith("thu")) flags.IsThursday = true;
    if (part.startsWith("fri")) flags.IsFriday = true;
    if (part.startsWith("sat")) flags.IsSaturday = true;
    if (part.startsWith("sun")) flags.IsSunday = true;
  }
  return flags;
}

// ── Course time ───────────────────────────────────────────────────────────────

function normalizeTimeStr(t: string): string {
  return t
    .replace(/[–—]/g, "-")                     // em/en dash → hyphen
    .replace(/\b([ap])\.?m\.?\b/gi, "$1m")     // a.m. / p.m. / a.m → am/pm
    .trim();
}

function parseTime12h(t: string): string | null {
  let s = normalizeTimeStr(t).toLowerCase();
  if (s === "noon") return "12:00:00";
  // Expand shorthand "8 am" → "8:00 am"
  s = s.replace(/^(\d{1,2})\s*(am|pm)$/, "$1:00 $2");
  const m = s.match(/^(\d{1,2}):(\d{2})\s*(am|pm)$/);
  if (!m) return null;
  let h = parseInt(m[1], 10);
  const min = m[2];
  const ampm = m[3];
  if (ampm === "pm" && h !== 12) h += 12;
  if (ampm === "am" && h === 12) h = 0;
  return `${String(h).padStart(2, "0")}:${min}:00`;
}

export function parseCourseTime(s: string | undefined | null): {
  startTime: string | null;
  endTime: string | null;
} {
  if (!s?.trim()) return { startTime: null, endTime: null };

  const norm = normalizeTimeStr(s);

  // Split into start/end parts
  let startRaw: string;
  let endRaw: string;

  if (norm.includes(" - ")) {
    const parts = norm.split(" - ");
    startRaw = parts[0].trim();
    endRaw = parts[1]?.trim() ?? "";
  } else {
    // Handle no-space hyphen like "10:15-1:00 pm"
    const m = norm.match(/^(\d{1,2}:\d{2}(?:\s*(?:am|pm))?)\s*-\s*(\d{1,2}:\d{2}.*)$/i);
    if (m) {
      startRaw = m[1].trim();
      endRaw = m[2].trim();
    } else {
      startRaw = norm;
      endRaw = "";
    }
  }

  // If start has no am/pm but end does, infer it
  if (!/\b(am|pm)\b/i.test(startRaw) && endRaw) {
    const endAmPmMatch = endRaw.match(/\b(am|pm)\b/i);
    if (endAmPmMatch) {
      const endAmPm = endAmPmMatch[1];
      const candidate = `${startRaw} ${endAmPm}`;
      const tryStart = parseTime12h(candidate);
      const tryEnd = parseTime12h(endRaw);
      if (tryStart && tryEnd && tryStart <= tryEnd) {
        startRaw = candidate;
      } else {
        // Start is earlier in the day than end — use opposite am/pm
        startRaw = `${startRaw} ${endAmPm.toLowerCase() === "am" ? "pm" : "am"}`;
      }
    }
  }

  // Salesforce Time fields require the full ISO form "HH:mm:ss.SSSZ" — a bare
  // "HH:mm:ss" is accepted by the API but is mishandled by the platform's own
  // end-after-start check, rejecting valid ranges (confirmed directly against
  // Stanford_UAT: the exact same literal value succeeds with ".000Z" appended
  // and fails without it).
  const start = startRaw ? parseTime12h(startRaw) : null;
  const end = endRaw ? parseTime12h(endRaw) : null;
  return {
    startTime: start ? `${start}.000Z` : null,
    endTime: end ? `${end}.000Z` : null,
  };
}

// ── Numeric helpers ───────────────────────────────────────────────────────────

/**
 * EnrollmentCapacity for a CourseOffering.
 *
 * 4D let staff enroll more students than Max_Enrollment. Salesforce's
 * capacity check rejects an enrollment once EnrolleeCount reaches
 * EnrollmentCapacity ("<course> is full"), so those over-enrolled courses
 * could not get all their enrollments. CSP decision (Sprint 11 Data Demo,
 * 10/7): keep the rule and raise the capacity to the actual enrollment.
 *
 * Enrollment_Count (Course.txt) equals the number of "Enrolled" rows in
 * Enrollment.txt for every course, so capacity = the larger of
 * Max_Enrollment and Enrollment_Count.
 *
 * Max_Enrollment blank/0 ("no limit" in 4D): a blank capacity does not mean
 * unlimited to Salesforce's standard check — UAT rejected every enrollment on
 * those courses (19891_HS72A: Max 0, 66 enrolled, 0 loaded). So capacity =
 * Enrollment_Count when the course has enrollments (option A, decided
 * 2026-12-03); a course with no enrollments stays unset.
 */
export function enrollmentCapacity(
  maxEnrollment: string | undefined,
  enrollmentCount: string | undefined,
): number | null {
  const max = parseIntVal(maxEnrollment);
  const count = parseIntVal(enrollmentCount);
  if (max === null) return count;
  return count !== null && count > max ? count : max;
}

export function parseIntVal(v: string | undefined | null): number | null {
  if (!v?.trim()) return null;
  const s = v.trim();
  if (s === "0") return null;
  const n = parseInt(s, 10);
  return isNaN(n) ? null : n;
}

export function parseFloatVal(v: string | undefined | null): number | null {
  if (!v?.trim()) return null;
  const s = v.trim();
  if (s === "0" || s === "0.0") return null;
  const n = parseFloat(s);
  return isNaN(n) ? null : n;
}

/**
 * Course.Tuition → CourseOffering.Tuition_Amount__c (Direct Map). Unlike
 * parseFloatVal, 0 is kept: a free course needs Tuition_Amount__c = 0, because
 * the org's CourseOfferingProductBuilder only creates the course's
 * PricebookEntry when Tuition_Amount__c is not blank, and Registration Item
 * Import skips enrollment lines whose course has no price (2026-11-24: 856
 * courses with Tuition 0, e.g. 20234_SPA 101). Blank stays blank.
 */
export function parseTuition(v: string | undefined | null): number | null {
  const s = String(v ?? "").replace(/[$,]/g, "").trim();
  if (!s) return null;
  const n = parseFloat(s);
  return isNaN(n) ? null : n;
}

// ── LearningCourse dedup ──────────────────────────────────────────────────────

export function stripSectionSuffix(code: string): string {
  return (
    code
      .trim()
      // Space-separated letter suffix: "OWC 303 A" → "OWC 303", "OWC 303 WA" → "OWC 303"
      .replace(/\s+[A-Za-z]+$/, "")
      // Hyphen-digit suffix: "WSP 400-01A" → "WSP 400"
      .replace(/-\d+[A-Z]*$/i, "")
      .trim()
  );
}

/** Returns the trailing section suffix letter(s), e.g. "OWC 303 A" → "A", or null if none. */
export function extractSectionSuffix(code: string): string | null {
  // Space-separated letter suffix
  const m = code.trim().match(/\s+([A-Za-z]+)$/);
  if (m) return m[1].toUpperCase();
  // Hyphen-digit suffix
  const h = code.trim().match(/-(\d+[A-Z]*)$/i);
  if (h) return h[1].toUpperCase();
  return null;
}

// ── Shared "Price Books" config var ───────────────────────────────────────────
//
// Parsing and validation of the "Price Books" config var, used by Purchase
// Inventory / Purchase / Purchase Item / Registration / Registration Item
// (see commerceShared.ts). The course import flows no longer create Product2 or
// PricebookEntry records — Salesforce org automation creates them from each
// CourseOffering (decided 2026-11-04).
//   - The Standard Price Book is always included, even when it is not listed,
//     because Salesforce rejects a custom-book entry until the Product has a
//     Standard entry.
//   - At most ONE custom book: Orders use a single order price book.

/**
 * Splits the "Price Books" config var into distinct, trimmed names. Matching
 * is case-insensitive (as SOQL `Name IN` is), so "a, A" is one name.
 */
export function parsePriceBookNames(v: string | undefined | null): string[] {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const part of String(v ?? "").split(",")) {
    const name = part.trim();
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    names.push(name);
  }
  return names;
}

export interface PricebookRecord {
  Id: string;
  Name: string;
  IsStandard: boolean;
  IsActive: boolean;
}

export interface ResolvedPriceBooks {
  standard: PricebookRecord;
  /** The one custom book, or null when only Standard is configured. */
  custom: PricebookRecord | null;
  /** True when Standard was not in the config var and was added anyway. */
  standardAdded: boolean;
  /** Non-fatal notes for the run log. */
  warnings: string[];
}

/**
 * Checks the configured names against the Pricebook2 records found in the org
 * (the query returns every listed name plus the Standard book). Throws before
 * any row is written when:
 *   - a listed name has no Pricebook2, or that Pricebook2 is inactive
 *   - more than one custom (non-Standard) book is listed
 *   - the org has no Standard Price Book
 */
export function resolvePriceBooks(
  configuredNames: string[],
  found: PricebookRecord[],
): ResolvedPriceBooks {
  const standard = found.find((b) => b.IsStandard);
  if (!standard) {
    throw new Error(
      "[Price Books] No Standard Price Book found (Pricebook2.IsStandard = true).",
    );
  }
  const byName = new Map(found.map((b) => [b.Name.trim().toLowerCase(), b]));
  const missing: string[] = [];
  const inactive: string[] = [];
  const customs: PricebookRecord[] = [];
  let standardListed = false;
  for (const name of configuredNames) {
    const book = byName.get(name.toLowerCase());
    if (!book) {
      missing.push(name);
      continue;
    }
    if (!book.IsActive) inactive.push(name);
    if (book.IsStandard) standardListed = true;
    else if (!customs.some((c) => c.Id === book.Id)) customs.push(book);
  }
  if (missing.length > 0) {
    throw new Error(
      `[Price Books] Not found in Salesforce: ${missing.map((m) => `"${m}"`).join(", ")}. ` +
        "Check the spelling in the Price Books config var, or create the price book first.",
    );
  }
  if (inactive.length > 0) {
    throw new Error(
      `[Price Books] Inactive in Salesforce: ${inactive.map((m) => `"${m}"`).join(", ")}. ` +
        "Activate the price book, or remove it from the Price Books config var.",
    );
  }
  if (customs.length > 1) {
    throw new Error(
      `[Price Books] Only one custom price book is supported, but ${customs.length} are listed: ` +
        `${customs.map((c) => `"${c.Name}"`).join(", ")}. ` +
        "Orders use a single order price book, so list only one custom book.",
    );
  }
  const warnings: string[] = [];
  if (!standardListed) {
    warnings.push(
      `"${standard.Name}" is not in the Price Books config var — added anyway, because custom price book entries need a Standard entry first.`,
    );
  }
  if (!standard.IsActive) {
    warnings.push(
      `"${standard.Name}" is inactive — entries are still created in it, but orders cannot use an inactive price book.`,
    );
  }
  return {
    standard,
    custom: customs[0] ?? null,
    standardAdded: !standardListed,
    warnings,
  };
}
