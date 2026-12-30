import {
  insightInputSchema,
  insightResultSchema,
  type InsightInput,
  type InsightResult,
} from "../schemas/core.js";
import { reviewMemories } from "../conditioning/review-memories.js";
import { detectRisks } from "../danger/detect-risks.js";
import { decide } from "./decide.js";
import { perceive } from "../perception/perceive.js";

/** Provider-neutral contract for evaluating an agent situation. */
export interface InsightEngine {
  evaluate(input: InsightInput): Promise<InsightResult>;
}

export interface DefaultInsightEngineOptions {
  readonly createTraceId?: () => string;
  readonly clock?: () => Date;
  readonly memoryMaxAgeDays?: number;
}

/** Composes the deterministic perception, memory, risk and decision modules. */
export class DefaultInsightEngine implements InsightEngine {
  private readonly createTraceId: () => string;
  private readonly clock: () => Date;
  private readonly memoryMaxAgeDays: number;

  constructor(options: DefaultInsightEngineOptions = {}) {
    this.createTraceId = options.createTraceId ?? (() => globalThis.crypto.randomUUID());
    this.clock = options.clock ?? (() => new Date());
    this.memoryMaxAgeDays = options.memoryMaxAgeDays ?? 365;
  }

  async evaluate(input: InsightInput): Promise<InsightResult> {
    const parsed = insightInputSchema.parse(input);
    const contextualInformation = [
      ...parsed.contextualInformation,
      ...contextValuesToStrings(parsed.context.values),
    ];
    const evidence = parsed.verifiedEvidence.map(({ statement }) => statement);
    const perception = perceive({
      observation: parsed.observation,
      evidence: parsed.verifiedEvidence,
      context: contextualInformation,
      modelAssumptions: parsed.modelAssumptions,
      unknowns: parsed.missingInformation,
    });
    const conditioning = reviewMemories({
      memories: parsed.memories,
      currentObservation: parsed.observation,
      evidence,
      contextualInformation,
      now: this.clock(),
      maxAgeDays: this.memoryMaxAgeDays,
    });
    const risks = detectRisks({
      observation: parsed.observation,
      verifiedEvidence: parsed.verifiedEvidence,
      contextualInformation,
      conditioning,
      modelAssumptions: perception.modelAssumptions,
      candidateTargets: parsed.candidateTargets,
    });
    const decision = decide({
      risks,
      missingInformation: parsed.missingInformation,
      informationSufficient: parsed.informationSufficient,
      authorizationGranted: parsed.authorizationGranted,
    });

    return insightResultSchema.parse({
      perception,
      conditioning,
      risks,
      decision: decision.decision,
      rationale: decision.rationale,
      blockers: decision.blockers,
      traceId: this.createTraceId(),
    });
  }
}

function contextValuesToStrings(values: Record<string, unknown>): string[] {
  const output: string[] = [];
  for (const [key, value] of Object.entries(values)) {
    let serialized: string | undefined;
    if (typeof value === "string") serialized = value;
    else {
      try {
        serialized = JSON.stringify(value);
      } catch {
        serialized = undefined;
      }
    }
    if (serialized !== undefined) output.push(`${key}: ${serialized}`);
  }
  return output;
}

/** Optional boundary for future provider-backed interpretation. */
export interface LanguageModelAdapter {
  complete(request: LanguageModelRequest): Promise<string>;
}

export interface LanguageModelRequest {
  readonly instruction: string;
  readonly input: string;
}
