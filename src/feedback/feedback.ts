import {
  feedbackEvaluationSchema,
  feedbackRecordSchema,
  type FeedbackEvaluation,
  type FeedbackRecord,
  type FeedbackRecordInput,
} from "../schemas/core.js";

export interface FeedbackSink {
  append(record: FeedbackRecord): Promise<void>;
}

export interface FeedbackRecordFields extends Omit<FeedbackRecordInput, "id" | "createdAt"> {
  readonly id?: string;
  readonly createdAt?: string;
}

/** Creates validated trace records and sends them to a host-provided sink. */
export class FeedbackRecorder {
  constructor(
    private readonly sink: FeedbackSink,
    private readonly createId: () => string = () => globalThis.crypto.randomUUID(),
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async record(fields: FeedbackRecordFields): Promise<FeedbackRecord> {
    const timestamp = this.clock().toISOString();
    const record = feedbackRecordSchema.parse({
      ...fields,
      id: fields.id ?? this.createId(),
      createdAt: fields.createdAt ?? timestamp,
      outcome: fields.outcome
        ? { ...fields.outcome, observedAt: fields.outcome.observedAt ?? timestamp }
        : undefined,
    });
    await this.sink.append(record);
    return record;
  }
}

/** Counts decisions, risk types and reported outcomes without judging correctness. */
export function evaluateFeedback(records: readonly FeedbackRecord[]): FeedbackEvaluation {
  const parsedRecords = records.map((record) => feedbackRecordSchema.parse(record));
  const decisions: Record<FeedbackRecord["decision"]["decision"], number> = {
    execute: 0,
    investigate: 0,
    clarify: 0,
    stop: 0,
  };
  const risksByCategory: Record<FeedbackRecord["risks"][number]["category"], number> = {
    harm: 0,
    contradiction: 0,
    missing_information: 0,
    irreversible_operation: 0,
    unsafe_assumption: 0,
    authorization: 0,
  };

  let executedActions = 0;
  let observedSuccesses = 0;
  let observedFailures = 0;
  let outcomesNotObserved = 0;
  for (const record of parsedRecords) {
    decisions[record.decision.decision] += 1;
    for (const risk of record.risks) risksByCategory[risk.category] += 1;
    if (record.executedAction) executedActions += 1;
    if (record.outcome?.status === "success") observedSuccesses += 1;
    else if (record.outcome?.status === "failure") observedFailures += 1;
    else outcomesNotObserved += 1;
  }

  return feedbackEvaluationSchema.parse({
    totalRecords: parsedRecords.length,
    decisions,
    risksByCategory,
    executedActions,
    observedSuccesses,
    observedFailures,
    outcomesNotObserved,
  });
}
