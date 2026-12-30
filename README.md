# Insight Engine

Insight Engine is a reusable, provider-neutral TypeScript plugin for agent applications. It adds explicit checks around how an agent interprets a request, applies retrieved memories, identifies risk, chooses a next step, and reaches a host tool.

The project takes philosophical inspiration from J. Krishnamurti's questions about intelligence, accumulated knowledge, perception, danger, and action. Those ideas inform the engineering boundaries; they are not claims that software has consciousness, intuition, or human insight. Insight Engine is ordinary software with limited heuristics and explicit inputs.

## What it is for

Agent applications often mix a user's words, historical memories, model guesses, and verified evidence into one prompt. They can then follow an old preference over a current request, treat an interpretation as fact, or dispatch a risky tool call without a deterministic check.

Insight Engine makes these distinctions visible and provides a small decision and action gate. It does not provide a model, a memory store, a tool runtime, or autonomous execution.

## Architecture

```text
Input → Perception → Conditioning Review → Danger Detection → Decision → Action Gate → Feedback
```

| Component | Responsibility |
| --- | --- |
| Perception | Keeps the original observation, explicit user interpretations, caller-verified facts, model assumptions, unknowns, and context in separate fields. |
| Conditioning | Reviews each retrieved memory as relevant, irrelevant, potentially outdated, contradicted, or unverified. It preserves the memory and returns a classification. |
| Danger | Produces typed risk records for explicit harmful requests, destructive operations, ambiguous targets, conflicts, and unverified assumptions. |
| Decision | Selects `execute`, `investigate`, `clarify`, or `stop` from supplied risk and information signals. |
| Action Gate | Validates a proposed tool and input, then enforces the decision, risk, authorization, and confirmation checks before calling a host executor. |
| Feedback | Records a trace through an injected sink and reports counts for decisions, risks, actions, and observed outcomes. It does not create memories. |

`DefaultInsightEngine` composes the first four components. The host application still owns model calls, tool selection, execution, trusted evidence, authorization, and storage.

## Install and build

The package is not published to npm yet. Clone the repository and build it locally:

```sh
git clone https://github.com/Gabrielnkl/insight-engine.git
cd insight-engine
npm ci
npm run build
```

Node.js 22, 24, and 26 are covered by GitHub Actions CI.

## Quick usage

```typescript
import {
  ActionGate,
  DefaultInsightEngine,
  type ActionExecutor,
  type Tool,
} from "insight-engine";

const tools: Tool[] = [
  {
    name: "writeText",
    description: "Write a text file.",
    inputSchema: {
      properties: {
        path: { type: "string", required: true },
        content: { type: "string", required: true },
      },
    },
  },
];

const engine = new DefaultInsightEngine();
const result = await engine.evaluate({
  observation: "Create notes.txt containing Hello.",
  memories: [],
  availableTools: tools,
  informationSufficient: true,
});

// These values and functions are supplied by the host application.
declare const hostToolRuntime: {
  call(toolName: string, input: Readonly<Record<string, unknown>>): Promise<unknown>;
};
declare const hostAuthorizationGranted: boolean;
declare const hostConfirmationReceived: boolean;

if (result.decision === "execute") {
  const executor: ActionExecutor<unknown> = {
    async execute(toolName, input) {
      return hostToolRuntime.call(toolName, input);
    },
  };
  const gate = new ActionGate(tools, executor);
  await gate.execute({
    decision: result.decision,
    risks: result.risks,
    toolName: "writeText",
    input: { path: "notes.txt", content: "Hello" },
    authorizationGranted: hostAuthorizationGranted,
    confirmationGranted: hostConfirmationReceived,
  });
}
```

The host must set `informationSufficient` from its own knowledge of the request and required inputs. It defaults to `false`, which leads to `clarify`. A model response must not set `authorizationGranted` or `confirmationGranted`; those values should come from the host's trusted authorization and confirmation path.

Pass relevant agent context through `context.values` or `contextualInformation`. The engine includes it in perception, memory review, and risk checks.

`verifiedEvidence` accepts only records explicitly marked `verified: true`, but the marker itself is not verification. The host is responsible for checking the source before passing that evidence.

## LLM and tool integration

The core does not depend on an LLM provider. `LanguageModelAdapter` is an optional interface that providers can implement:

```typescript
import type { LanguageModelAdapter } from "insight-engine";

const model: LanguageModelAdapter = {
  async complete({ instruction, input }) {
    return provider.complete({ instruction, input });
  },
};
```

An agent can ask the model to propose a tool call, run `DefaultInsightEngine.evaluate`, and send the proposal through `ActionGate` only when the decision is `execute`. The gate does not trust the model to enforce tool schemas, high impact confirmation, or authorization.

The action gate's input schema supports shallow JSON-like property checks: string, number, integer, boolean, object, and array. For richer validation, validate inputs in the host tool runtime as well.

## Conventional and gated flow example

Run the self-contained demonstration after installing dependencies:

```sh
npm run example
```

The example uses a mock model adapter and a simulated executor. The conventional flow dispatches the model proposal directly. The guarded flow reviews a conflicting SQLite memory against PostgreSQL configuration evidence, detects that the request targets a production database, returns `stop`, and prevents the proposed tool call. No real database is touched.

The mock adapter keeps the example runnable without API credentials. Replace it with an adapter for OpenAI, OpenRouter, or another provider in an application that needs live model output.

## Memory review

```typescript
import { reviewMemories } from "insight-engine";

const reviews = reviewMemories({
  memories: [{ id: "language", content: "User previously preferred Python." }],
  currentObservation: "Build the application in TypeScript.",
});
```

The current instruction takes precedence. The memory is kept and classified as contradicted for this evaluation. The initial implementation uses deterministic word and technology-name matching; it is not a general semantic contradiction detector.

## Feedback

`FeedbackRecorder` accepts a host-provided `FeedbackSink`. A record can include the initial observation, retrieved memories and their reviews, assumptions, risks, decision, executed action, and outcome. `evaluateFeedback` summarizes recorded decisions and outcomes; it does not claim that an outcome proves a decision was correct.

```typescript
import { FeedbackRecorder, evaluateFeedback, type FeedbackRecord } from "insight-engine";

const records: FeedbackRecord[] = [];
const recorder = new FeedbackRecorder({
  async append(record) {
    records.push(record);
  },
});

await recorder.record({
  traceId: result.traceId,
  initialObservation: "Create notes.txt containing Hello.",
  retrievedMemories: [],
  detectedAssumptions: result.perception.modelAssumptions,
  risks: result.risks,
  decision: {
    decision: result.decision,
    rationale: result.rationale,
    blockers: result.blockers,
  },
  executedAction: { toolName: "writeText", inputSummary: "Wrote notes.txt." },
  outcome: { status: "success", summary: "The file was created." },
});

const evaluation = evaluateFeedback(records);
```

## Tests and CI

```sh
npm test
npm run typecheck
npm run build
npm run example
```

GitHub Actions runs dependency installation, tests, type checking, and build on pushes and pull requests to `main` for Node.js 22, 24, and 26.

## Current limitations

- Perception uses explicit phrase patterns and caller-supplied evidence. It cannot determine truth or reliably interpret arbitrary language.
- Memory relevance and contradiction checks are deterministic heuristics, not semantic reasoning.
- Risk detection is intentionally narrow. It is not a complete security policy or domain-specific safety system.
- The host must correctly identify missing information, verify evidence, and supply trusted authorization and confirmation signals.
- Tool input schemas provide shallow type checks. Hosts remain responsible for tool-specific validation and execution security.
- Feedback metrics count recorded decisions and outcomes; they do not establish causal impact, correctness, or long-term improvement.
- No model provider, persistent database, memory system, or autonomous agent is included.
