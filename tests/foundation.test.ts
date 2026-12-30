import { describe, expect, it } from "vitest";
import {
  decisionSchema,
  insightInputSchema,
  insightResultSchema,
  memorySchema,
  toolSchema,
} from "../src/index.js";

describe("foundation schemas", () => {
  it("accepts the four supported decisions", () => {
    expect(decisionSchema.options).toEqual(["execute", "investigate", "clarify", "stop"]);
  });

  it("applies safe defaults to an input", () => {
    expect(insightInputSchema.parse({ observation: "Create a text file" })).toMatchObject({
      memories: [],
      availableTools: [],
      context: { values: {} },
    });
  });

  it("rejects malformed memories and tools", () => {
    expect(memorySchema.safeParse({ id: "", content: "" }).success).toBe(false);
    expect(toolSchema.safeParse({ name: "write", description: "write" }).success).toBe(true);
    expect(toolSchema.parse({ name: "write", description: "write" }).impact).toBe("low");
  });

  it("validates a typed decision result", () => {
    const result = {
      perception: {
        observed: ["Request: create a file"],
        verifiedFacts: [],
        userInterpretations: [],
        modelAssumptions: [],
        unknowns: [],
        context: [],
      },
      conditioning: [],
      risks: [],
      decision: "execute",
      rationale: "Information is sufficient.",
      blockers: [],
      traceId: "trace-1",
    };
    expect(insightResultSchema.parse(result)).toEqual(result);
  });
});
