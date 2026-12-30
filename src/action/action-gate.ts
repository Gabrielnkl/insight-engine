import {
  actionRequestSchema,
  toolSchema,
  type ActionRequest,
  type Tool,
  type ToolInputSchema,
} from "../schemas/core.js";

export type ActionGateErrorCode =
  | "invalid_request"
  | "invalid_tool_configuration"
  | "decision_blocked"
  | "risk_blocked"
  | "authorization_required"
  | "confirmation_required"
  | "tool_unavailable"
  | "invalid_tool_input";

export class ActionGateError extends Error {
  constructor(
    readonly code: ActionGateErrorCode,
    message: string,
    readonly details: string[] = [],
  ) {
    super(message);
    this.name = "ActionGateError";
  }
}

export interface ActionExecutor<Result> {
  execute(toolName: string, input: Readonly<Record<string, unknown>>): Promise<Result>;
}

/** Deterministic authorization and validation boundary before host tool execution. */
export class ActionGate<Result> {
  private readonly tools: Tool[];

  constructor(tools: readonly Tool[], private readonly executor: ActionExecutor<Result>) {
    try {
      this.tools = tools.map((tool) => toolSchema.parse(tool));
    } catch (error) {
      throw new ActionGateError("invalid_tool_configuration", "A tool definition failed validation.", [
        error instanceof Error ? error.message : "Invalid tool definition.",
      ]);
    }

    const names = this.tools.map(({ name }) => name);
    if (new Set(names).size !== names.length) {
      throw new ActionGateError("invalid_tool_configuration", "Tool names must be unique.");
    }
  }

  async execute(request: ActionRequest): Promise<Result> {
    let parsed: ReturnType<typeof actionRequestSchema.parse>;
    try {
      parsed = actionRequestSchema.parse(request);
    } catch (error) {
      throw new ActionGateError("invalid_request", "The proposed action is malformed.", [
        error instanceof Error ? error.message : "Invalid action request.",
      ]);
    }

    if (parsed.decision !== "execute") {
      throw new ActionGateError("decision_blocked", `Actions require an execute decision; received ${parsed.decision}.`);
    }

    const blockingRisks = parsed.risks.filter(({ severity, category }) =>
      severity === "critical" || category === "missing_information" || category === "contradiction" || category === "unsafe_assumption",
    );
    if (blockingRisks.length > 0) {
      throw new ActionGateError(
        "risk_blocked",
        "The action has unresolved risks and cannot proceed.",
        blockingRisks.map(({ description }) => description),
      );
    }

    const tool = this.tools.find(({ name }) => name === parsed.toolName);
    if (!tool) {
      throw new ActionGateError("tool_unavailable", `Tool '${parsed.toolName}' is not available.`);
    }

    const authorizationNeeded = tool.impact === "high" || parsed.risks.some(({ requiresAuthorization, severity }) =>
      requiresAuthorization || severity === "high",
    );
    if (authorizationNeeded && !parsed.authorizationGranted) {
      throw new ActionGateError("authorization_required", `Explicit authorization is required for '${tool.name}'.`);
    }

    const confirmationNeeded = tool.requiresConfirmation || tool.impact === "high";
    if (confirmationNeeded && !parsed.confirmationGranted) {
      throw new ActionGateError("confirmation_required", `Confirmation is required for '${tool.name}'.`);
    }

    const inputErrors = validateToolInput(parsed.input, tool.inputSchema);
    if (inputErrors.length > 0) {
      throw new ActionGateError("invalid_tool_input", `Input for '${tool.name}' failed validation.`, inputErrors);
    }

    return this.executor.execute(tool.name, parsed.input);
  }
}

function validateToolInput(input: Record<string, unknown>, schema: ToolInputSchema | undefined): string[] {
  if (!schema) return [];
  const errors: string[] = [];
  for (const [name, field] of Object.entries(schema.properties)) {
    const value = input[name];
    if (value === undefined) {
      if (field.required) errors.push(`Missing required field '${name}'.`);
      continue;
    }

    const valid = field.type === "integer"
      ? typeof value === "number" && Number.isInteger(value)
      : field.type === "number"
        ? typeof value === "number" && Number.isFinite(value)
        : field.type === "object"
          ? typeof value === "object" && value !== null && !Array.isArray(value)
          : field.type === "array"
            ? Array.isArray(value)
            : typeof value === field.type;

    if (!valid) errors.push(`Field '${name}' must be of type ${field.type}.`);
  }

  if (!schema.additionalProperties) {
    for (const name of Object.keys(input)) {
      if (!(name in schema.properties)) errors.push(`Unexpected field '${name}'.`);
    }
  }

  return errors;
}
