/**
 * Unit tests — Enrollment Import All Time: which records each execution sends
 * when the run is chained batch by batch.
 */
import {
  BATCHES_PER_EXECUTION,
  planBatchSlice,
} from "./enrollmentsImportAllTime";

describe("planBatchSlice", () => {
  // 2026-12-03 run: 584,969 records → 30 batches of 20,000
  const TOTAL = 584_969;

  it("first execution sends batches 1–2", () => {
    expect(BATCHES_PER_EXECUTION).toBe(2);
    expect(planBatchSlice(TOTAL, 0)).toEqual({
      from: 0,
      to: 40_000,
      totalBatches: 30,
      endBatch: 2,
      hasMore: true,
    });
  });

  it("a middle execution continues where the previous one stopped", () => {
    expect(planBatchSlice(TOTAL, 2)).toMatchObject({
      from: 40_000,
      to: 80_000,
      endBatch: 4,
      hasMore: true,
    });
  });

  it("the last execution sends the remaining partial batch and stops", () => {
    expect(planBatchSlice(TOTAL, 28)).toMatchObject({
      from: 560_000,
      to: TOTAL,
      endBatch: 30,
      hasMore: false,
    });
  });

  it("covers every record exactly once across the chain", () => {
    let start = 0;
    let sent = 0;
    let executions = 0;
    for (;;) {
      const p = planBatchSlice(TOTAL, start);
      expect(p.from).toBe(sent);
      sent = p.to;
      executions++;
      if (!p.hasMore) break;
      start = p.endBatch;
    }
    expect(sent).toBe(TOTAL);
    expect(executions).toBe(15);
  });

  it("a small file finishes in one execution", () => {
    expect(planBatchSlice(1_000, 0)).toMatchObject({
      from: 0,
      to: 1_000,
      totalBatches: 1,
      hasMore: false,
    });
  });
});
