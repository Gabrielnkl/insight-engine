import { z } from "zod";

export const decisionSchema = z.enum(["execute", "investigate", "clarify", "stop"]);
export type Decision = z.infer<typeof decisionSchema>;

export const memorySchema = z.object({
  id: z.string().min(1),
  content: z.string().min(1),
  recordedAt: z.string().datetime().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});
export type Memory = z.infer<typeof memorySchema>;

export const toolInputFieldSchema = z.object({
  type: z.enum(["string", "number", "integer", "boolean", "object", "array"]),
  required: z.boolean().default(false),
});
export const toolInputSchema = z.object({
  properties: z.record(z.string(), toolInputFieldSchema).default({}),
  additionalProperties: z.boolean().default(false),
});
export type ToolInputSchema = z.infer<typeof toolInputSchema>;

export const toolSchema = z.object({
  name: z.string().min(1),
  description: z.string().min(1),
  inputSchema: toolInputSchema.optional(),
  impact: z.enum(["low", "medium", "high"]).default("low"),
  requiresConfirmation: z.boolean().default(false),
});
export type Tool = z.infer<typeof toolSchema>;

export const agentContextSchema = z.object({
  agentId: z.string().min(1).optional(),
  sessionId: z.string().min(1).optional(),
  values: z.record(z.string(), z.unknown()).default({}),
});
export type AgentContext = z.infer<typeof agentContextSchema>;

export const insightInputSchema = z.object({
  observation: z.string().min(1),
  memories: z.array(memorySchema).default([]),
  availableTools: z.array(toolSchema).default([]),
  verifiedEvidence: z.array(z.object({
    statement: z.string().min(1),
    source: z.string().min(1),
    verified: z.literal(true),
  })).default([]),
  contextualInformation: z.array(z.string().min(1)).default([]),
  modelAssumptions: z.array(z.string().min(1)).default([]),
  missingInformation: z.array(z.string().min(1)).default([]),
  candidateTargets: z.array(z.string().min(1)).default([]),
  informationSufficient: z.boolean().default(false),
  authorizationGranted: z.boolean().default(false),
  context: agentContextSchema.default({}),
});
export type InsightInput = z.input<typeof insightInputSchema>;
export type ParsedInsightInput = z.output<typeof insightInputSchema>;

export const perceptionResultSchema = z.object({
  observed: z.array(z.string()),
  verifiedFacts: z.array(z.string()),
  userInterpretations: z.array(z.string()),
  modelAssumptions: z.array(z.string()),
  unknowns: z.array(z.string()),
  context: z.array(z.string()),
});
export type PerceptionResult = z.infer<typeof perceptionResultSchema>;

export const perceptionInputSchema = z.object({
  observation: z.string().min(1),
  evidence: z.array(z.object({
    statement: z.string().min(1),
    source: z.string().min(1),
    verified: z.literal(true),
  })).default([]),
  context: z.array(z.string().min(1)).default([]),
  modelAssumptions: z.array(z.string().min(1)).default([]),
  unknowns: z.array(z.string().min(1)).default([]),
});
export type PerceptionInput = z.input<typeof perceptionInputSchema>;

export const memoryReviewSchema = z.object({
  memoryId: z.string().min(1),
  relevance: z.enum(["relevant", "irrelevant", "potentially_outdated", "contradicted", "unverified"]),
  rationale: z.string(),
});
export type MemoryReview = z.infer<typeof memoryReviewSchema>;

export const conditioningInputSchema = z.object({
  memories: z.array(memorySchema),
  currentObservation: z.string().min(1),
  evidence: z.array(z.string().min(1)).default([]),
  contextualInformation: z.array(z.string().min(1)).default([]),
  now: z.date().optional(),
  maxAgeDays: z.number().nonnegative().default(365),
});
export type ConditioningInput = z.input<typeof conditioningInputSchema>;

export const riskSchema = z.object({
  id: z.string().min(1),
  category: z.enum([
    "harm",
    "contradiction",
    "missing_information",
    "irreversible_operation",
    "unsafe_assumption",
    "authorization",
  ]),
  severity: z.enum(["low", "medium", "high", "critical"]),
  description: z.string().min(1),
  requiresAuthorization: z.boolean().default(false),
});
export type Risk = z.infer<typeof riskSchema>;

export const dangerInputSchema = z.object({
  observation: z.string().min(1),
  verifiedEvidence: z.array(z.object({
    statement: z.string().min(1),
    source: z.string().min(1),
  })).default([]),
  contextualInformation: z.array(z.string().min(1)).default([]),
  conditioning: z.array(memoryReviewSchema).default([]),
  modelAssumptions: z.array(z.string().min(1)).default([]),
  candidateTargets: z.array(z.string().min(1)).default([]),
});
export type DangerInput = z.input<typeof dangerInputSchema>;

export const decisionInputSchema = z.object({
  risks: z.array(riskSchema).default([]),
  missingInformation: z.array(z.string().min(1)).default([]),
  informationSufficient: z.boolean().default(false),
  authorizationGranted: z.boolean().default(false),
});
export type DecisionInput = z.input<typeof decisionInputSchema>;

export const decisionResultSchema = z.object({
  decision: decisionSchema,
  rationale: z.string().min(1),
  blockers: z.array(z.string()),
});
export type DecisionResult = z.infer<typeof decisionResultSchema>;

export const actionRequestSchema = z.object({
  decision: decisionSchema,
  risks: z.array(riskSchema).default([]),
  toolName: z.string().min(1),
  input: z.record(z.string(), z.unknown()).default({}),
  authorizationGranted: z.boolean().default(false),
  confirmationGranted: z.boolean().default(false),
});
export type ActionRequest = z.input<typeof actionRequestSchema>;

export const feedbackMemorySchema = z.object({
  memoryId: z.string().min(1),
  content: z.string().min(1),
  review: memoryReviewSchema.optional(),
});
export const feedbackOutcomeSchema = z.object({
  status: z.enum(["success", "failure", "not_observed"]),
  summary: z.string(),
  observedAt: z.string().datetime().optional(),
});
export const feedbackActionSchema = z.object({
  toolName: z.string().min(1),
  inputSummary: z.string().optional(),
});
export const feedbackRecordSchema = z.object({
  id: z.string().min(1),
  traceId: z.string().min(1),
  createdAt: z.string().datetime(),
  initialObservation: z.string().min(1),
  retrievedMemories: z.array(feedbackMemorySchema),
  detectedAssumptions: z.array(z.string()),
  risks: z.array(riskSchema),
  decision: decisionResultSchema,
  executedAction: feedbackActionSchema.optional(),
  outcome: feedbackOutcomeSchema.optional(),
});
export type FeedbackRecord = z.infer<typeof feedbackRecordSchema>;
export type FeedbackRecordInput = z.input<typeof feedbackRecordSchema>;

export const feedbackEvaluationSchema = z.object({
  totalRecords: z.number().int().nonnegative(),
  decisions: z.record(decisionSchema, z.number().int().nonnegative()),
  risksByCategory: z.record(riskSchema.shape.category, z.number().int().nonnegative()),
  executedActions: z.number().int().nonnegative(),
  observedSuccesses: z.number().int().nonnegative(),
  observedFailures: z.number().int().nonnegative(),
  outcomesNotObserved: z.number().int().nonnegative(),
});
export type FeedbackEvaluation = z.infer<typeof feedbackEvaluationSchema>;

export const insightResultSchema = z.object({
  perception: perceptionResultSchema,
  conditioning: z.array(memoryReviewSchema),
  risks: z.array(riskSchema),
  decision: decisionSchema,
  rationale: z.string().min(1),
  blockers: z.array(z.string()),
  traceId: z.string().min(1),
});
export type InsightResult = z.infer<typeof insightResultSchema>;
