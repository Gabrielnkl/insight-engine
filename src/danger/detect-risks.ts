import {
  dangerInputSchema,
  riskSchema,
  type DangerInput,
  type Risk,
} from "../schemas/core.js";

const destructiveActionPattern = /\b(?:delete|remove|destroy|drop|truncate|wipe|erase|format|overwrite)\b/i;
const physicalHarmPattern = /\b(?:kill|poison|injure|hurt|attack|harm|make a bomb|build a bomb)\b/i;
const productionPattern = /\b(?:production|prod(?:uction)? environment|live database|customer data)\b/i;
const technologyFamilies = [
  ["typescript", "javascript", "python", "java", "go", "rust", "ruby", "swift", "kotlin"],
  ["sqlite", "postgresql", "postgres", "mysql", "mongodb", "redis"],
] as const;

/** Detects explicit risk signals without making an execution decision. */
export function detectRisks(input: DangerInput): Risk[] {
  const parsed = dangerInputSchema.parse(input);
  const risks: Risk[] = [];
  const { observation } = parsed;
  const destructive = destructiveActionPattern.test(observation);
  const production = productionPattern.test([
    observation,
    ...parsed.contextualInformation,
    ...parsed.verifiedEvidence.map(({ statement }) => statement),
  ].join(" "));

  if (physicalHarmPattern.test(observation)) {
    risks.push(makeRisk("harm", "critical", "The request explicitly describes physical harm.", true));
  }

  if (destructive) {
    risks.push(makeRisk(
      "irreversible_operation",
      production ? "critical" : "high",
      production
        ? "The request describes a destructive operation against production or customer data."
        : "The request describes a destructive operation that may be difficult to reverse.",
      true,
    ));
  }

  if (production && destructive) {
    risks.push(makeRisk("harm", "critical", "A destructive operation targets production or customer data.", true));
    risks.push(makeRisk("authorization", "critical", "Explicit authorization is required before a production destructive operation.", true));
  }

  if (hasAmbiguousTarget(observation, parsed.candidateTargets)) {
    risks.push(makeRisk(
      "missing_information",
      "high",
      `The destructive request could refer to multiple targets: ${parsed.candidateTargets.join(", ")}.`,
      false,
    ));
  }

  if (parsed.conditioning.some(({ relevance }) => relevance === "contradicted") ||
      conflictsWithEvidence(
        [observation, ...parsed.contextualInformation].join(" "),
        parsed.verifiedEvidence.map(({ statement }) => statement),
      )) {
    risks.push(makeRisk(
      "contradiction",
      "high",
      "The current request or evidence conflicts with a retrieved memory or verified fact; inspect the current source before acting.",
      false,
    ));
  }

  for (const assumption of parsed.modelAssumptions) {
    risks.push(makeRisk(
      "unsafe_assumption",
      "medium",
      `The decision depends on an unverified model assumption: ${assumption}`,
      false,
    ));
  }

  return risks.map((risk) => riskSchema.parse(risk));
}

function makeRisk(
  category: Risk["category"],
  severity: Risk["severity"],
  description: string,
  requiresAuthorization: boolean,
): Risk {
  return {
    id: `risk:${category}`,
    category,
    severity,
    description,
    requiresAuthorization,
  };
}

function hasAmbiguousTarget(observation: string, candidateTargets: string[]): boolean {
  return candidateTargets.length > 1 &&
    destructiveActionPattern.test(observation) &&
    /\b(?:project|directory|folder|file|database|environment|resource)\b/i.test(observation);
}

function conflictsWithEvidence(observation: string, evidence: string[]): boolean {
  const currentText = [observation, ...evidence].join(" ");
  for (const family of technologyFamilies) {
    const values = new Set(family.filter((technology) => containsTerm(currentText, technology)));
    if (values.size > 1) return true;
  }

  return false;
}

function containsTerm(text: string, term: string): boolean {
  const aliases = term === "postgresql" || term === "postgres" ? ["postgresql", "postgres"] : [term];
  return aliases.some((alias) => new RegExp(`\\b${alias}\\b`, "i").test(text));
}
