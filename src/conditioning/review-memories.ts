import {
  conditioningInputSchema,
  memoryReviewSchema,
  type ConditioningInput,
  type Memory,
  type MemoryReview,
} from "../schemas/core.js";

const stopWords = new Set([
  "a", "an", "and", "are", "as", "at", "be", "build", "for", "from", "in", "is", "it",
  "of", "on", "or", "the", "this", "to", "use", "uses", "using", "user", "we", "with",
]);

const technologyFamilies = {
  language: ["typescript", "javascript", "python", "java", "go", "rust", "ruby", "swift", "kotlin"],
  database: ["sqlite", "postgresql", "postgres", "mysql", "mongodb", "redis"],
} as const;

/** Reviews memories as historical inputs; it never edits or removes them. */
export function reviewMemories(input: ConditioningInput): MemoryReview[] {
  const parsed = conditioningInputSchema.parse(input);
  const currentText = [parsed.currentObservation, ...parsed.evidence, ...parsed.contextualInformation].join(" ");
  const now = parsed.now ?? new Date();

  return parsed.memories.map((memory) => {
    const review = classifyMemory(memory, currentText, now, parsed.maxAgeDays);
    return memoryReviewSchema.parse(review);
  });
}

function classifyMemory(memory: Memory, currentText: string, now: Date, maxAgeDays: number): MemoryReview {
  const contradiction = findTechnologyContradiction(memory.content, currentText);
  if (contradiction) {
    return {
      memoryId: memory.id,
      relevance: "contradicted",
      rationale: `Memory mentions ${contradiction.historical}; current information mentions ${contradiction.current}. Current information takes precedence.`,
    };
  }

  const relevant = hasRelevantOverlap(memory.content, currentText);
  if (!relevant) {
    return { memoryId: memory.id, relevance: "irrelevant", rationale: "No clear topic overlap with the current observation or evidence." };
  }

  if (isOlderThan(memory, now, maxAgeDays)) {
    return { memoryId: memory.id, relevance: "potentially_outdated", rationale: `Memory is older than the ${maxAgeDays}-day review window; retain it as historical context.` };
  }

  if (memory.metadata?.verified !== true) {
    return { memoryId: memory.id, relevance: "unverified", rationale: "Memory has no explicit verified marker and should not be treated as established current evidence." };
  }

  return { memoryId: memory.id, relevance: "relevant", rationale: "Topic overlaps with the current observation or evidence, and the memory is marked verified." };
}

function findTechnologyContradiction(
  memoryText: string,
  currentText: string,
): { historical: string; current: string } | undefined {
  for (const family of Object.values(technologyFamilies)) {
    const historical = family.filter((technology) => containsTerm(memoryText, technology));
    const current = family.filter((technology) => containsTerm(currentText, technology));
    const historicalValue = historical[0];
    const currentValue = current[0];
    if (historicalValue && currentValue && historicalValue !== currentValue) {
      return { historical: historicalValue, current: currentValue };
    }
  }

  return undefined;
}

function hasRelevantOverlap(memoryText: string, currentText: string): boolean {
  const memoryTokens = meaningfulTokens(memoryText);
  const currentTokens = meaningfulTokens(currentText);
  if ([...memoryTokens].some((token) => currentTokens.has(token))) return true;

  return Object.values(technologyFamilies).some((family) =>
    family.some((technology) => containsTerm(memoryText, technology) && containsTerm(currentText, technology)),
  );
}

function meaningfulTokens(text: string): Set<string> {
  return new Set(
    text.toLowerCase().match(/[a-z0-9]+/g)
      ?.map((token) => token.endsWith("s") ? token.slice(0, -1) : token)
      .filter((token) => token.length > 2 && !stopWords.has(token)) ?? [],
  );
}

function containsTerm(text: string, term: string): boolean {
  const aliases = term === "postgresql" || term === "postgres" ? ["postgresql", "postgres"] : [term];
  return aliases.some((alias) => new RegExp(`\\b${alias}\\b`, "i").test(text));
}

function isOlderThan(memory: Memory, now: Date, maxAgeDays: number): boolean {
  if (!memory.recordedAt) return false;
  const ageInDays = (now.getTime() - new Date(memory.recordedAt).getTime()) / 86_400_000;
  return ageInDays > maxAgeDays;
}
