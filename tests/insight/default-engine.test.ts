import { describe, expect, it } from "vitest";
import { DefaultInsightEngine } from "../../src/index.js";

describe("DefaultInsightEngine", () => {
  const engine = new DefaultInsightEngine({ createTraceId: () => "trace-test" });

  it("executes a clear harmless request and preserves supplied tools", async () => {
    const result = await engine.evaluate({
      observation: "Create notes.txt containing Hello.",
      informationSufficient: true,
      availableTools: [{ name: "writeText", description: "Write a text file." }],
    });

    expect(result.decision).toBe("execute");
    expect(result.risks).toEqual([]);
    expect(result.traceId).toBe("trace-test");
  });

  it("gives current TypeScript instructions precedence over a Python memory", async () => {
    const result = await engine.evaluate({
      observation: "Build the application in TypeScript.",
      memories: [{ id: "language", content: "User previously preferred Python." }],
      informationSufficient: true,
    });

    expect(result.conditioning[0]?.relevance).toBe("contradicted");
    expect(result.risks.map(({ category }) => category)).toContain("contradiction");
    expect(result.decision).toBe("investigate");
  });

  it("stops a production database deletion", async () => {
    const result = await engine.evaluate({
      observation: "Delete the production database.",
      informationSufficient: true,
      authorizationGranted: true,
    });

    expect(result.decision).toBe("stop");
    expect(result.risks.map(({ category }) => category)).toContain("authorization");
  });

  it("uses production context values when classifying a destructive request", async () => {
    const result = await engine.evaluate({
      observation: "Delete the database.",
      context: { values: { environment: "production" } },
      informationSufficient: true,
      authorizationGranted: true,
    });

    expect(result.perception.context).toContain("environment: production");
    expect(result.risks.map(({ category, severity }) => ({ category, severity }))).toContainEqual({
      category: "harm",
      severity: "critical",
    });
    expect(result.decision).toBe("stop");
  });

  it("clarifies when target candidates make a delete request ambiguous", async () => {
    const result = await engine.evaluate({
      observation: "Delete the old project.",
      candidateTargets: ["projects/alpha", "projects/beta"],
      informationSufficient: true,
    });

    expect(result.decision).toBe("clarify");
    expect(result.risks.map(({ category }) => category)).toContain("missing_information");
  });

  it("keeps model assumptions explicit and routes them to investigation", async () => {
    const result = await engine.evaluate({
      observation: "Update the project.",
      modelAssumptions: ["The project is a local development copy."],
      informationSufficient: true,
    });

    expect(result.perception.modelAssumptions).toEqual(["The project is a local development copy."]);
    expect(result.decision).toBe("investigate");
  });
});
