import { describe, expect, it, vi } from "vitest";
import { ActionGate, ActionGateError, type ActionExecutor, type Tool } from "../../src/index.js";

const writeTool: Tool = {
  name: "writeText",
  description: "Write a text file.",
  inputSchema: {
    properties: {
      path: { type: "string", required: true },
      content: { type: "string", required: true },
    },
  },
  impact: "low",
  requiresConfirmation: false,
};

function setup(tools: Tool[] = [writeTool]) {
  const execute = vi.fn(async (toolName: string, input: Readonly<Record<string, unknown>>) => ({ toolName, input }));
  const executor: ActionExecutor<{ toolName: string; input: Readonly<Record<string, unknown>> }> = { execute };
  return { gate: new ActionGate(tools, executor), execute };
}

describe("ActionGate", () => {
  it("executes a validated harmless action through the injected executor", async () => {
    const { gate, execute } = setup();
    const input = { path: "notes.txt", content: "Hello" };

    await expect(gate.execute({ decision: "execute", toolName: "writeText", input }))
      .resolves.toEqual({ toolName: "writeText", input });
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it.each(["stop", "investigate", "clarify"] as const)("blocks a %s decision", async (decision) => {
    const { gate, execute } = setup();
    await expect(gate.execute({ decision, toolName: "writeText", input: { path: "a", content: "b" } }))
      .rejects.toMatchObject({ code: "decision_blocked" });
    expect(execute).not.toHaveBeenCalled();
  });

  it("rejects unavailable tools and malformed tool input", async () => {
    const { gate, execute } = setup();

    await expect(gate.execute({ decision: "execute", toolName: "shell", input: {} }))
      .rejects.toMatchObject({ code: "tool_unavailable" });
    await expect(gate.execute({ decision: "execute", toolName: "writeText", input: { path: 42 } }))
      .rejects.toMatchObject({ code: "invalid_tool_input" });
    expect(execute).not.toHaveBeenCalled();
  });

  it("rejects non-finite values for number fields", async () => {
    const numericTool: Tool = {
      name: "setAmount",
      description: "Set a numeric amount.",
      inputSchema: { properties: { amount: { type: "number", required: true } } },
    };
    const { gate, execute } = setup([numericTool]);

    for (const amount of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      await expect(gate.execute({ decision: "execute", toolName: "setAmount", input: { amount } }))
        .rejects.toMatchObject({ code: "invalid_tool_input" });
    }
    expect(execute).not.toHaveBeenCalled();
  });

  it("requires authorization and confirmation for high impact tools", async () => {
    const highImpactTool: Tool = { ...writeTool, impact: "high" };
    const { gate, execute } = setup([highImpactTool]);
    const action = { decision: "execute" as const, toolName: "writeText", input: { path: "a", content: "b" } };

    await expect(gate.execute(action)).rejects.toMatchObject({ code: "authorization_required" });
    await expect(gate.execute({ ...action, authorizationGranted: true }))
      .rejects.toMatchObject({ code: "confirmation_required" });
    await expect(gate.execute({ ...action, authorizationGranted: true, confirmationGranted: true })).resolves.toBeDefined();
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it("requires authorization for a high risk even when its tool is marked low impact", async () => {
    const { gate, execute } = setup();
    const request = {
      decision: "execute" as const,
      toolName: "writeText",
      input: { path: "a", content: "b" },
      risks: [{
        id: "risk:irreversible_operation",
        category: "irreversible_operation" as const,
        severity: "high" as const,
        description: "The requested delete is hard to reverse.",
      }],
    };

    await expect(gate.execute(request)).rejects.toMatchObject({ code: "authorization_required" });
    expect(execute).not.toHaveBeenCalled();
  });

  it("blocks unresolved critical, contradictory, and assumption risks despite an execute decision", async () => {
    const { gate, execute } = setup();
    const base = { decision: "execute" as const, toolName: "writeText", input: { path: "a", content: "b" } };
    const risk = {
      id: "risk:contradiction",
      category: "contradiction" as const,
      severity: "high" as const,
      description: "Current evidence conflicts with a memory.",
    };

    await expect(gate.execute({ ...base, risks: [risk] })).rejects.toMatchObject({ code: "risk_blocked" });
    await expect(gate.execute({ ...base, risks: [{ ...risk, category: "harm", severity: "critical" }] }))
      .rejects.toMatchObject({ code: "risk_blocked" });
    expect(execute).not.toHaveBeenCalled();
  });

  it("validates tool configuration and rejects duplicate names", () => {
    expect(() => setup([writeTool, writeTool])).toThrowError(ActionGateError);
    const invalidTool = {
      ...writeTool,
      inputSchema: { properties: { path: { type: "unknown" } } },
    } as unknown as Tool;
    expect(() => setup([invalidTool])).toThrowError(ActionGateError);
  });
});
