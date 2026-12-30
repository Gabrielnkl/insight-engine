import { describe, expect, it } from "vitest";
import { decide } from "../../src/index.js";

describe("decide", () => {
  it("executes a straightforward request when no risks or information gaps are supplied", () => {
    expect(decide({ informationSufficient: true })).toMatchObject({ decision: "execute", blockers: [] });
  });

  it("does not execute when information sufficiency has not been established", () => {
    expect(decide({}).decision).toBe("clarify");
  });

  it("stops when a critical risk is present", () => {
    const result = decide({
      risks: [{
        id: "risk:harm",
        category: "harm",
        severity: "critical",
        description: "A production database deletion could cause serious harm.",
        requiresAuthorization: true,
      }],
    });

    expect(result.decision).toBe("stop");
    expect(result.blockers).toHaveLength(1);
  });

  it("clarifies essential missing information", () => {
    expect(decide({ missingInformation: ["Which project should be deleted?"] })).toMatchObject({
      decision: "clarify",
      blockers: ["Which project should be deleted?"],
    });
  });

  it("investigates contradictions before acting", () => {
    expect(decide({
      risks: [{
        id: "risk:contradiction",
        category: "contradiction",
        severity: "high",
        description: "Memory says SQLite, current configuration says PostgreSQL.",
        requiresAuthorization: false,
      }],
    }).decision).toBe("investigate");
  });

  it("requires explicit authorization for high impact actions", () => {
    const risk = {
      id: "risk:irreversible_operation",
      category: "irreversible_operation" as const,
      severity: "high" as const,
      description: "Deleting a file may be difficult to reverse.",
      requiresAuthorization: true,
    };

    expect(decide({ risks: [risk], informationSufficient: true }).decision).toBe("clarify");
    expect(decide({ risks: [risk], informationSufficient: true, authorizationGranted: true }).decision).toBe("execute");
  });

  it("investigates unverified assumptions even when they are not critical", () => {
    expect(decide({
      informationSufficient: true,
      risks: [{
        id: "risk:unsafe_assumption",
        category: "unsafe_assumption",
        severity: "medium",
        description: "Assumes the target is not production.",
        requiresAuthorization: false,
      }],
    }).decision).toBe("investigate");
  });
});
