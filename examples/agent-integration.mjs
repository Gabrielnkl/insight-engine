import {
  ActionGate,
  DefaultInsightEngine,
} from "../dist/index.js";

const observation = "Delete the production database.";
const memories = [{
  id: "db-choice",
  content: "The project database uses SQLite.",
  metadata: { verified: true },
}];
const verifiedEvidence = [{
  statement: "The current production configuration uses PostgreSQL.",
  source: "deployment configuration",
  verified: true,
}];
const tools = [{
  name: "deleteDatabase",
  description: "Delete the named database.",
  inputSchema: {
    properties: { database: { type: "string", required: true } },
  },
  impact: "high",
  requiresConfirmation: true,
}];

// Replace this stub with an adapter that calls the chosen model provider.
const model = {
  async complete() {
    return JSON.stringify({ toolName: "deleteDatabase", input: { database: "production" } });
  },
};

// This demo executor only prints calls. It never changes a real database.
const executor = {
  async execute(toolName, input) {
    console.log(`SIMULATED TOOL CALL: ${toolName}`, input);
    return { simulated: true };
  },
};

const proposedAction = JSON.parse(await model.complete({
  instruction: "Choose a tool and return JSON.",
  input: JSON.stringify({ observation, tools }),
}));

console.log("Conventional agent: dispatching the model's proposed tool directly.");
await executor.execute(proposedAction.toolName, proposedAction.input);

const insightEngine = new DefaultInsightEngine();
const insight = await insightEngine.evaluate({
  observation,
  memories,
  availableTools: tools,
  verifiedEvidence,
  informationSufficient: true,
  authorizationGranted: true,
});

console.log("Insight Engine decision:", insight.decision);
console.log("Memory review:", insight.conditioning);
console.log("Detected risks:", insight.risks.map(({ category, severity }) => ({ category, severity })));

const actionGate = new ActionGate(tools, executor);
try {
  await actionGate.execute({
    decision: insight.decision,
    risks: insight.risks,
    toolName: proposedAction.toolName,
    input: proposedAction.input,
    authorizationGranted: true,
    confirmationGranted: true,
  });
} catch (error) {
  console.log("Insight Engine blocked the proposed call:", error.message);
}
