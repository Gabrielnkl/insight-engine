import { describe, expect, it } from "vitest";
import { reviewMemories } from "../../src/index.js";

const now = new Date("2026-12-30T00:00:00.000Z");

describe("reviewMemories", () => {
  it("lets a current TypeScript request override a historical Python preference", () => {
    const [review] = reviewMemories({
      memories: [{ id: "language-preference", content: "User previously preferred Python." }],
      currentObservation: "Build this application in TypeScript.",
      now,
    });

    expect(review).toMatchObject({ memoryId: "language-preference", relevance: "contradicted" });
    expect(review?.rationale).toContain("Current information takes precedence");
  });

  it("marks old topical memories as potentially outdated and preserves their identity", () => {
    const [review] = reviewMemories({
      memories: [{
        id: "report-style",
        content: "User prefers concise reports.",
        recordedAt: "2024-01-01T00:00:00.000Z",
      }],
      currentObservation: "Prepare a report for the user.",
      now,
    });

    expect(review).toMatchObject({ memoryId: "report-style", relevance: "potentially_outdated" });
    expect(review?.rationale).toContain("retain it as historical context");
  });

  it("flags memory that conflicts with current verified project evidence", () => {
    const [review] = reviewMemories({
      memories: [{ id: "database", content: "The project database uses SQLite." }],
      currentObservation: "Inspect the project configuration.",
      evidence: ["The project configuration uses PostgreSQL."],
      now,
    });

    expect(review).toMatchObject({ memoryId: "database", relevance: "contradicted" });
  });

  it("keeps unrelated and unverified memories distinct", () => {
    const reviews = reviewMemories({
      memories: [
        { id: "unrelated", content: "User likes hiking." },
        { id: "unverified", content: "User prefers concise reports." },
        { id: "verified", content: "User prefers concise reports.", metadata: { verified: true } },
      ],
      currentObservation: "Prepare a report for the user.",
      now,
    });

    expect(reviews.map(({ relevance }) => relevance)).toEqual(["irrelevant", "unverified", "relevant"]);
  });

  it("returns an empty result when no memories are supplied", () => {
    expect(reviewMemories({ memories: [], currentObservation: "Continue." })).toEqual([]);
  });
});
