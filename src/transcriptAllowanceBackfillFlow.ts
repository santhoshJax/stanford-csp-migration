/**
 * Stanford CSP Migration – Transcript Allowance Backfill flow.
 *
 * One-time backfill for Contact.Free_Transcripts_Remaining__c, ahead of
 * go-live. Separate from Transcript Request Import (transcriptRequestFlow.ts),
 * which only migrates the last 2 years of request records and never touches
 * this field — that field is otherwise only updated live, by the student
 * portal checkout code (CSPAllowanceUpdateService), which never runs for
 * historical data loaded directly into Salesforce.
 *
 * Reads the SAME Transcript_Request TSV (full file, no 2-year window — the
 * allowance is lifetime, per student, across all accounts) and for each
 * Student_ID:
 *   1. Only rows with a real Sent_Date count (same "fulfilled" rule used by
 *      Transcript Request Import) — confirmed with Trevor 2026-12-01.
 *   2. For each such row: fulfilled = Quantity_Total - Unfullfilled_Quantity.
 *   3. Sum fulfilled across every qualifying row for that student (all-time).
 *   4. Free_Transcripts_Remaining__c = max(0, 5 - total_fulfilled).
 *
 * Students whose total is <= 0 are skipped entirely (their value would stay
 * at the Salesforce default of 5, so there's nothing to write) — this also
 * naturally absorbs the handful of rows where Unfullfilled_Quantity exceeds
 * Quantity_Total for a student (a data-entry quirk in the legacy sheet):
 * a negative total is skipped the same way a zero total is, so it can never
 * push the field above the default 5.
 *
 * Only students who already exist in Salesforce (matched via
 * Contact.Student_ID_4D__c) are updated — unmatched Student_IDs (including
 * obvious legacy junk/spam rows) are skipped, never created.
 */

import { flow, type Connection } from "@prismatic-io/spectral";
import axios from "axios";
import { parse as papaParse } from "papaparse";
import {
  str,
  toDate,
  normalizeStudentId,
  getAccessToken,
  getSfInstanceUrl,
  runBulkJob,
  SF_API_VERSION,
} from "./utils";
import { createPerObjectResultsSheet } from "./reportResults";

// ── Constants ─────────────────────────────────────────────────────────────────
const SF_OBJECT       = "Contact";
const EXT_ID_FIELD     = "Student_ID_4D__c";
const ALLOWANCE_FIELD  = "Free_Transcripts_Remaining__c";
const DEFAULT_ALLOWANCE = 5;
const BULK_BATCH_SIZE  = 50_000;
const SOQL_BATCH_SIZE  = 200; // Student IDs per SOQL IN clause

// ── Raw row shape (only the columns this flow needs) ─────────────────────────

interface RawRow {
  Student_ID?: string;
  Sent_Date?: string;
  Quantity_Total?: string;
  Unfullfilled_Quantity?: string;
  [key: string]: string | undefined;
}

type FlowLogger = {
  info: (m: string) => void;
  warn: (m: string) => void;
  error: (m: string) => void;
};

// ── Value helpers ─────────────────────────────────────────────────────────────

/** "00/00/00" and blank are 4D sentinel nulls — everything else must parse. */
function hasSentDate(raw: string | undefined): boolean {
  const s = str(raw).trim();
  if (!s || /^0+[/\-]0+[/\-]0+$/.test(s)) return false;
  return !!toDate(s);
}

/** Integer value for arithmetic; blank/unparseable/"0" all become 0. */
function toInt(raw: string | undefined): number {
  const s = str(raw).replace(/\.0$/, "").trim();
  if (!s) return 0;
  const n = parseInt(s, 10);
  return isNaN(n) ? 0 : n;
}

/** Fulfilled copies contributed by one row — 0 unless it has a real Sent_Date. */
export function rowFulfilledCount(row: RawRow): number {
  if (!hasSentDate(row.Sent_Date)) return 0;
  return toInt(row.Quantity_Total) - toInt(row.Unfullfilled_Quantity);
}

/**
 * Free_Transcripts_Remaining__c for a student's lifetime fulfilled total.
 * Only meaningful for totalFulfilled > 0 — callers should skip <= 0 entirely
 * (see file header: that's how the negative-total data quirk is absorbed).
 */
export function remainingFromTotal(totalFulfilled: number): number {
  return Math.max(0, DEFAULT_ALLOWANCE - totalFulfilled);
}

// ── Step 1: Stream full TSV → per-student fulfilled totals ───────────────────
// No 2-year window here — the allowance is lifetime, across all accounts.

async function streamAndAggregate(
  fileId: string,
  accessToken: string,
): Promise<{ totals: Map<string, number>; totalRows: number }> {
  const response = await axios.get(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    {
      params: { alt: "media", supportsAllDrives: "true" },
      headers: { Authorization: `Bearer ${accessToken}` },
      responseType: "stream",
    },
  );

  return new Promise((resolve, reject) => {
    const totals = new Map<string, number>();
    let headers: string[] = [];
    let totalRows = 0;

    papaParse(response.data as unknown as NodeJS.ReadableStream, {
      delimiter: "\t",
      quoteChar: "\0",
      header: false,
      skipEmptyLines: true,

      step: (result: { data: string[] }) => {
        const raw = result.data;

        if (headers.length === 0) {
          headers = raw.map(
            (h, i) =>
              h.replace(/^﻿/, "").replace(/\r/g, "").trim() || `__blank_${i}`,
          );
          return;
        }

        const row: RawRow = {};
        headers.forEach((h, i) => {
          if (!h.startsWith("__blank_")) {
            row[h] = (raw[i] ?? "").replace(/\r/g, "");
          }
        });

        // Normalized to match how Salesforce stores Student_ID_4D__c (no
        // leading zeros) — otherwise the same real student can split into
        // two different aggregation keys across rows (e.g. "09979891" vs
        // "9979891"), undercounting one of them and losing a real match.
        const studentId = normalizeStudentId(row.Student_ID);
        if (!studentId) return;
        totalRows++;

        const fulfilled = rowFulfilledCount(row);
        if (fulfilled === 0) return;
        totals.set(studentId, (totals.get(studentId) ?? 0) + fulfilled);
      },

      complete: () => resolve({ totals, totalRows }),
      error: (err: Error) => reject(err),
    });
  });
}

// ── Step 2: Confirm which Student_IDs already exist as a Contact ─────────────
// Never creates new Contacts — unmatched Student_IDs (including legacy junk
// rows) are skipped, not sent to Salesforce.

async function fetchExistingContactIds(
  studentIds: string[],
  sfBase: string,
  sfToken: string,
): Promise<Set<string>> {
  const found = new Set<string>();
  if (studentIds.length === 0) return found;

  interface SoqlPage {
    records: Array<{ Student_ID_4D__c: string | null }>;
    nextRecordsUrl?: string;
    done: boolean;
  }

  for (let i = 0; i < studentIds.length; i += SOQL_BATCH_SIZE) {
    const batch = studentIds.slice(i, i + SOQL_BATCH_SIZE);
    const inClause = batch.map((id) => `'${id.replace(/'/g, "\\'")}'`).join(",");
    const q =
      `SELECT Student_ID_4D__c FROM Contact ` +
      `WHERE Student_ID_4D__c IN (${inClause})`;

    let nextUrl: string | undefined =
      `${sfBase}/services/data/${SF_API_VERSION}/query/`;
    let params: Record<string, string> | undefined = { q };

    while (nextUrl) {
      const resp: { data: SoqlPage } = await axios.get<SoqlPage>(nextUrl, {
        params,
        headers: { Authorization: `Bearer ${sfToken}` },
      });

      for (const rec of resp.data.records) {
        if (rec.Student_ID_4D__c) found.add(rec.Student_ID_4D__c);
      }

      nextUrl = resp.data.nextRecordsUrl
        ? `${sfBase}${resp.data.nextRecordsUrl}`
        : undefined;
      params = undefined;
    }
  }

  return found;
}

// ── Flow ──────────────────────────────────────────────────────────────────────

export const transcriptAllowanceBackfill = flow({
  name: "Transcript Allowance Backfill",
  stableKey: "ta445566-7788-4c99-8001-aabbccddeeff",
  description:
    "One-time backfill of Contact.Free_Transcripts_Remaining__c from the " +
    "full-history Transcript_Request TSV (no 2-year window). Per student: " +
    "sums (Quantity_Total - Unfullfilled_Quantity) across every row with a " +
    "real Sent_Date, then sets Free_Transcripts_Remaining__c = " +
    "max(0, 5 - total). Only updates students who already exist in " +
    "Salesforce; never creates new Contacts.",

  onTrigger: (_context, payload) => Promise.resolve({ payload }),

  onExecution: async (context, _params) => {
    const { logger, configVars } = context;
    logger.info("[Transcript Allowance Backfill] Starting…");

    // ── Connections ───────────────────────────────────────────────────────────
    const gdConn = configVars["Google Drive Connection"] as unknown as Connection;
    const sfConn = configVars["Salesforce Connection"] as unknown as Connection;
    const fileId = configVars["Transcript Request File ID"] as unknown as string;
    const failedFolderId = configVars["Failed Records Folder ID"] as
      | string
      | undefined;

    if (!fileId) throw new Error("Transcript Request File ID config var is empty.");

    const gdToken = getAccessToken(gdConn);
    const sfToken = getAccessToken(sfConn);
    const sfBase = getSfInstanceUrl(sfConn);

    // ── Step 1: Stream full TSV, sum fulfilled copies per student ────────────
    logger.info(
      "[Transcript Allowance Backfill] Streaming full Transcript_Request TSV " +
        "(no 2-year window)…",
    );
    const { totals, totalRows } = await streamAndAggregate(fileId, gdToken);
    logger.info(
      `[Transcript Allowance Backfill] Stream complete — total rows=${totalRows}, ` +
        `unique students with fulfilled copies=${totals.size}`,
    );

    // Only students whose total is > 0 need a write — everyone else would
    // stay at the Salesforce default of 5 anyway (see file header).
    const candidates = [...totals.entries()].filter(([, total]) => total > 0);
    logger.info(
      `[Transcript Allowance Backfill] ${candidates.length} student(s) need an ` +
        `update (total fulfilled > 0); ${totals.size - candidates.length} skipped ` +
        `(total <= 0 — stays at default ${DEFAULT_ALLOWANCE}).`,
    );

    if (candidates.length === 0) {
      logger.info("[Transcript Allowance Backfill] Nothing to update — done.");
      return { data: { totalRows, candidates: 0, matched: 0, processed: 0, failed: 0 } };
    }

    // ── Step 2: Only update students who already exist in Salesforce ────────
    const candidateIds = candidates.map(([studentId]) => studentId);
    logger.info(
      `[Transcript Allowance Backfill] Checking ${candidateIds.length} Student ID(s) ` +
        `against existing Contacts…`,
    );
    const existingIds = await fetchExistingContactIds(candidateIds, sfBase, sfToken);
    logger.info(
      `[Transcript Allowance Backfill] ${existingIds.size} of ${candidateIds.length} ` +
        `matched an existing Contact.`,
    );
    const unmatched = candidateIds.filter((id) => !existingIds.has(id));
    if (unmatched.length > 0) {
      logger.warn(
        `[Transcript Allowance Backfill] ${unmatched.length} Student ID(s) had no ` +
          `matching Contact — skipped (no new Contacts are created): ` +
          unmatched.slice(0, 50).join(", ") +
          (unmatched.length > 50 ? ", …" : ""),
      );
    }

    // ── Step 3: Build and upsert records (only for matched students) ────────
    const records = candidates
      .filter(([studentId]) => existingIds.has(studentId))
      .map(([studentId, total]) => ({
        [EXT_ID_FIELD]: studentId,
        [ALLOWANCE_FIELD]: remainingFromTotal(total),
      }));

    logger.info(
      `[Transcript Allowance Backfill] Updating ${records.length} Contact(s)…`,
    );

    let processed = 0;
    let failed = 0;
    let successfulCsv = "";
    let failedCsv = "";

    for (let i = 0; i < records.length; i += BULK_BATCH_SIZE) {
      const batch = records.slice(i, i + BULK_BATCH_SIZE);
      const result = await runBulkJob(
        sfBase,
        sfToken,
        SF_OBJECT,
        EXT_ID_FIELD,
        batch as unknown as Record<string, unknown>[],
        logger as FlowLogger,
        `[Transcript Allowance Backfill Batch ${Math.floor(i / BULK_BATCH_SIZE) + 1}]`,
      );
      processed += result.numberRecordsProcessed;
      failed += result.numberRecordsFailed;
      if (result.successfulCsv) successfulCsv += (successfulCsv ? "\n" : "") + result.successfulCsv;
      if (result.failedCsv) failedCsv += (failedCsv ? "\n" : "") + result.failedCsv;
    }

    // ── Results sheet ─────────────────────────────────────────────────────────
    try {
      const sheet = await createPerObjectResultsSheet({
        flowName: "Transcript Allowance Backfill",
        objects: [{ objectName: SF_OBJECT, successfulCsv, failedCsv }],
        accessToken: gdToken,
        folderId: failedFolderId,
      });
      logger.info(`[Transcript Allowance Backfill] Results sheet: ${sheet.url}`);
    } catch (err) {
      logger.warn(
        `[Transcript Allowance Backfill] Could not write results sheet: ${String(err)}`,
      );
    }

    // ── Summary ───────────────────────────────────────────────────────────────
    logger.info(
      `[Transcript Allowance Backfill] Complete —` +
        `\n  Source rows:        ${totalRows}` +
        `\n  Students w/ total>0: ${candidates.length}` +
        `\n  Matched Contacts:    ${existingIds.size}` +
        `\n  Unmatched (skipped): ${unmatched.length}` +
        `\n  Updates processed:   ${processed}` +
        `\n  Updates failed:      ${failed}`,
    );

    return {
      data: {
        totalRows,
        candidates: candidates.length,
        matched: existingIds.size,
        unmatched: unmatched.length,
        processed,
        failed,
      },
    };
  },
});

export default [transcriptAllowanceBackfill];
