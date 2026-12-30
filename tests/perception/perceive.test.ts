import { describe, expect, it } from "vitest";
import { perceive } from "../../src/index.js";

describe("perceive", () => {
  it("keeps an unsupported conclusion separate from the observed statement", () => {
    const result = perceive({
      observation: "I failed an interview, therefore I am incompetent.",
    });

    expect(result.observed).toEqual(["I failed an interview"]);
    expect(result.userInterpretations).toEqual(["I am incompetent"]);
    expect(result.verifiedFacts).toEqual([]);
  });

  it("only marks facts verified when the caller supplies explicit verified evidence", () => {
    const result = perceive({
      observation: "Please review the project.",
      evidence: [{
        statement: "The project package declares TypeScript.",
        source: "package.json",
        verified: true,
      }],
      context: ["The request concerns the current workspace."],
    });

    expect(result.verifiedFacts).toEqual(["The project package declares TypeScript."]);
    expect(result.context).toEqual(["The request concerns the current workspace."]);
    expect(result.userInterpretations).toEqual([]);
    expect(result.modelAssumptions).toEqual([]);
  });

  it("rejects evidence without an explicit verified marker", () => {
    expect(() => perceive({
      observation: "Check this claim.",
      evidence: [{ statement: "It is true.", source: "unknown", verified: false }],
    })).toThrow();
  });
});
