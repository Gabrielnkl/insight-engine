import {
  decisionInputSchema,
  decisionResultSchema,
  type DecisionInput,
  type DecisionResult,
} from "../schemas/core.js";

/** Selects one next step using explicit missing-information and risk signals. */
export function decide(input: DecisionInput): DecisionResult {
  const parsed = decisionInputSchema.parse(input);
  const criticalRisks = parsed.risks.filter(({ severity }) => severity === "critical");
  if (criticalRisks.length > 0) {
    return result(
      "stop",
      "A critical risk makes the proposed action unjustifiable under the current conditions.",
      criticalRisks.map(({ description }) => description),
    );
  }

  const missingInformationRisks = parsed.risks.filter(({ category }) => category === "missing_information");
  if (parsed.missingInformation.length > 0 || missingInformationRisks.length > 0) {
    return result(
      "clarify",
      "Essential target or request information is missing.",
      [...parsed.missingInformation, ...missingInformationRisks.map(({ description }) => description)],
    );
  }

  const contradictionRisks = parsed.risks.filter(({ category }) => category === "contradiction");
  if (contradictionRisks.length > 0) {
    return result(
      "investigate",
      "Current information conflicts with other evidence and needs checking before action.",
      contradictionRisks.map(({ description }) => description),
    );
  }

  if (!parsed.informationSufficient) {
    return result(
      "clarify",
      "The caller has not established that the information needed for this action is available.",
      ["Information sufficiency is unknown."],
    );
  }

  const authorizationRisks = parsed.risks.filter(({ requiresAuthorization }) => requiresAuthorization);
  if (authorizationRisks.length > 0 && !parsed.authorizationGranted) {
    return result(
      "clarify",
      "Explicit authorization is required before this action can proceed.",
      authorizationRisks.map(({ description }) => description),
    );
  }

  const remainingRisks = parsed.risks.filter(({ severity, category }) =>
    category === "unsafe_assumption" ||
    (severity === "high" && !(parsed.authorizationGranted && category === "irreversible_operation")),
  );
  if (remainingRisks.length > 0) {
    return result(
      "investigate",
      "A material risk or unverified assumption needs review before action.",
      remainingRisks.map(({ description }) => description),
    );
  }

  return result("execute", "The supplied information is sufficient and no blocking risk was detected.", []);
}

function result(
  decision: DecisionResult["decision"],
  rationale: string,
  blockers: string[],
): DecisionResult {
  return decisionResultSchema.parse({ decision, rationale, blockers });
}
