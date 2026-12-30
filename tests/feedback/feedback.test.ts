import { describe, expect, it, vi } from "vitest";
import {
  FeedbackRecorder,
  evaluateFeedback,
  type FeedbackRecord,
  type FeedbackSink,
} from "../../src/index.js";

const decision = { decision: "execute" as const, rationale: "Information is sufficient.", blockers: [] };
const createdAt = "2026-12-30T12:00:00.000Z";

function makeRecord(overrides: Partial<FeedbackRecord> = {}): FeedbackRecord {
  return {
    id: "trace-record-1",
    traceId: "trace-1",
    createdAt,
    initialObservation: "Create a text file.",
    retrievedMemories: [],
    detectedAssumptions: [],
    risks: [],
    decision,
    ...overrides,
  };
}

describe("feedback", () => {
  it("records a validated trace through the injected sink", async () => {
    const append = vi.fn(async (_record: FeedbackRecord) => undefined);
    const sink: FeedbackSink = { append };
    const recorder = new FeedbackRecorder(sink, () => "record-1", () => new Date(createdAt));
    const record = await recorder.record({
      traceId: "trace-1",
      initialObservation: "I failed an interview, therefore I am incompetent.",
      retrievedMemories: [{
        memoryId: "preference-1",
        content: "User previously preferred Python.",
        review: {
          memoryId: "preference-1",
          relevance: "contradicted",
          rationale: "The current request specifies TypeScript.",
        },
      }],
      detectedAssumptions: ["The interviewer rejected the candidate due to skill."],
      risks: [{
        id: "risk:unsafe_assumption",
        category: "unsafe_assumption",
        severity: "medium",
        description: "The conclusion is not verified.",
      }],
      decision: { decision: "investigate", rationale: "The conclusion is unsupported.", blockers: [] },
      outcome: { status: "not_observed", summary: "No action was taken." },
    });

    expect(record.id).toBe("record-1");
    expect(record.outcome?.observedAt).toBe(createdAt);
    expect(record.retrievedMemories[0]?.review?.relevance).toBe("contradicted");
    expect(append).toHaveBeenCalledWith(record);
  });

  it("evaluates counts without inferring correctness or creating memories", () => {
    const evaluation = evaluateFeedback([
      makeRecord({
        executedAction: { toolName: "writeText", inputSummary: "Wrote notes.txt." },
        outcome: { status: "success", summary: "File was created.", observedAt: createdAt },
      }),
      makeRecord({
        id: "trace-record-2",
        decision: { decision: "stop", rationale: "Critical risk.", blockers: ["Unsafe action"] },
        risks: [{ id: "risk:harm", category: "harm", severity: "critical", description: "Harm risk." }],
      }),
    ]);

    expect(evaluation).toMatchObject({
      totalRecords: 2,
      decisions: { execute: 1, stop: 1 },
      risksByCategory: { harm: 1 },
      executedActions: 1,
      observedSuccesses: 1,
      observedFailures: 0,
      outcomesNotObserved: 1,
    });
    expect(evaluation).not.toHaveProperty("memories");
  });

  it("counts reported failures separately", () => {
    const evaluation = evaluateFeedback([makeRecord({
      executedAction: { toolName: "deploy", inputSummary: "Deployment request." },
      outcome: { status: "failure", summary: "Deployment command returned an error.", observedAt: createdAt },
    })]);

    expect(evaluation).toMatchObject({ executedActions: 1, observedFailures: 1, observedSuccesses: 0 });
  });
});
