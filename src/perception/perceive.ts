import {
  perceptionInputSchema,
  perceptionResultSchema,
  type PerceptionInput,
  type PerceptionResult,
} from "../schemas/core.js";

const interpretationPatterns = [
  /\btherefore\b\s+(.+)/i,
  /\b(?:this|that) (?:means|proves|shows) (?:that )?(.+)/i,
  /\b(?:I think|I believe|I assume|I suspect)\s+(.+)/i,
];

/**
 * Classifies explicit interpretations while keeping the original input intact.
 * This is intentionally conservative: it does not claim to verify facts or
 * infer unstated assumptions from arbitrary prose.
 */
export function perceive(input: PerceptionInput): PerceptionResult {
  const parsed = perceptionInputSchema.parse(input);
  const { observed, interpretations } = classifyObservation(parsed.observation);

  return perceptionResultSchema.parse({
    observed,
    verifiedFacts: parsed.evidence.map(({ statement }) => statement),
    userInterpretations: interpretations,
    modelAssumptions: parsed.modelAssumptions,
    unknowns: parsed.unknowns,
    context: parsed.context,
  });
}

function classifyObservation(observation: string): { observed: string[]; interpretations: string[] } {
  const interpretations = new Set<string>();
  let observed = observation;

  for (const pattern of interpretationPatterns) {
    const match = observation.match(pattern);
    const interpretation = match?.[1]?.trim().replace(/[.!?]+$/, "");
    if (!interpretation || !match || match.index === undefined) continue;

    interpretations.add(interpretation);
    if (/\btherefore\b/i.test(match[0])) {
      observed = observation.slice(0, match.index).trim().replace(/[,:;]+$/, "");
    }
  }

  return { observed: observed ? [observed] : [], interpretations: [...interpretations] };
}
