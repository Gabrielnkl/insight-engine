import type { InsightInput, InsightResult } from "../schemas/core.js";

/** Provider-neutral contract for evaluating an agent situation. */
export interface InsightEngine {
  evaluate(input: InsightInput): Promise<InsightResult>;
}

/** Optional boundary for future provider-backed interpretation. */
export interface LanguageModelAdapter {
  complete(request: LanguageModelRequest): Promise<string>;
}

export interface LanguageModelRequest {
  readonly instruction: string;
  readonly input: string;
}
