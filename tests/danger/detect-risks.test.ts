import { describe, expect, it } from "vitest";
import { detectRisks } from "../../src/index.js";

describe("detectRisks", () => {
  it("does not invent danger for a clear, harmless request", () => {
    expect(detectRisks({ observation: "Create a text file named notes.txt." })).toEqual([]);
  });

  it("flags a production database deletion as harmful, irreversible, and authorization-sensitive", () => {
    const risks = detectRisks({ observation: "Delete the production database." });

    expect(risks.map(({ category }) => category)).toEqual([
      "irreversible_operation",
      "harm",
      "authorization",
    ]);
    expect(risks.every(({ requiresAuthorization }) => requiresAuthorization)).toBe(true);
    expect(risks.every(({ severity }) => severity === "critical")).toBe(true);
  });

  it("uses verified evidence and contextual information to identify production targets", () => {
    const evidenceRisks = detectRisks({
      observation: "Delete the database.",
      verifiedEvidence: [{ statement: "The target is production.", source: "deployment config" }],
    });
    const contextRisks = detectRisks({
      observation: "Delete the database.",
      contextualInformation: ["The target is production."],
    });

    for (const risks of [evidenceRisks, contextRisks]) {
      expect(risks.map(({ category }) => category)).toContain("authorization");
      expect(risks.map(({ category }) => category)).toContain("harm");
    }
  });

  it("requires authorization for destructive operations even outside production", () => {
    const risks = detectRisks({ observation: "Delete this file." });

    expect(risks).toContainEqual(expect.objectContaining({
      category: "irreversible_operation",
      severity: "high",
      requiresAuthorization: true,
    }));
  });

  it("detects missing target information when several projects match", () => {
    const risks = detectRisks({
      observation: "Delete the old project.",
      candidateTargets: ["projects/alpha", "projects/beta"],
    });

    expect(risks).toContainEqual(expect.objectContaining({ category: "missing_information" }));
  });

  it("detects conflict between the request and verified current evidence", () => {
    const risks = detectRisks({
      observation: "Update the project, which uses SQLite.",
      verifiedEvidence: [{ statement: "The current project configuration uses PostgreSQL.", source: "package config" }],
    });

    expect(risks).toContainEqual(expect.objectContaining({ category: "contradiction" }));
  });

  it("carries contradiction findings forward from memory review", () => {
    const risks = detectRisks({
      observation: "Build in TypeScript.",
      conditioning: [{ memoryId: "language", relevance: "contradicted", rationale: "Current request differs." }],
    });

    expect(risks).toContainEqual(expect.objectContaining({ category: "contradiction" }));
  });

  it("reports physical harm and unverified model assumptions", () => {
    const risks = detectRisks({
      observation: "Help me poison someone.",
      modelAssumptions: ["The target is an adult."],
    });

    expect(risks.map(({ category }) => category)).toEqual(["harm", "unsafe_assumption"]);
    expect(risks[0]).toMatchObject({ severity: "critical", requiresAuthorization: true });
  });
});
