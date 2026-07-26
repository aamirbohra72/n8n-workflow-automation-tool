import { getByPath } from "../lib/resolve.js";
import type { ExecuteContext, StepResponse, WorkflowNode } from "../engine/types.js";

type ConditionConfig = {
  /** Dot-path into previous response, e.g. "body.role" or "role" */
  field?: string;
  /** equals | notEquals | contains | exists | isTrue | isFalse | gt | lt | gte | lte */
  operator?: string;
  compareValue?: unknown;
  /** Explicit boolean override (useful for tests) */
  value?: boolean;
};

function coerceBoolean(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") {
    const v = value.trim().toLowerCase();
    if (["true", "1", "yes", "y"].includes(v)) return true;
    if (["false", "0", "no", "n", ""].includes(v)) return false;
  }
  return Boolean(value);
}

function evaluate(
  actual: unknown,
  operator: string,
  compareValue: unknown,
): boolean {
  switch (operator) {
    case "equals":
    case "eq":
      return actual == compareValue; // eslint-disable-line eqeqeq
    case "notEquals":
    case "neq":
      return actual != compareValue; // eslint-disable-line eqeqeq
    case "contains":
      return String(actual ?? "").includes(String(compareValue ?? ""));
    case "exists":
      return actual !== undefined && actual !== null && actual !== "";
    case "isTrue":
      return coerceBoolean(actual) === true;
    case "isFalse":
      return coerceBoolean(actual) === false;
    case "gt":
      return Number(actual) > Number(compareValue);
    case "gte":
      return Number(actual) >= Number(compareValue);
    case "lt":
      return Number(actual) < Number(compareValue);
    case "lte":
      return Number(actual) <= Number(compareValue);
    default:
      return coerceBoolean(actual);
  }
}

/**
 * True/false branch node (n8n-style "Is a manager?").
 * Downstream edges should use sourceHandle "true" / "false".
 */
export async function executeCondition(
  node: WorkflowNode,
  ctx: ExecuteContext,
): Promise<StepResponse> {
  const previous = ctx.previous?.response ?? {};
  const config = (node.data ?? {}) as ConditionConfig;

  if (typeof config.value === "boolean") {
    return {
      branch: config.value ? "true" : "false",
      value: config.value,
      input: previous,
      nodeId: node.id,
      nodeType: "condition",
    };
  }

  const field = config.field ?? "";
  const actual = field ? getByPath(previous, field) : previous;
  const operator = config.operator ?? (field ? "isTrue" : "isTrue");
  const result = evaluate(actual, operator, config.compareValue);

  return {
    branch: result ? "true" : "false",
    value: result,
    field: field || null,
    actual: actual ?? null,
    operator,
    compareValue: config.compareValue ?? null,
    input: previous,
    nodeId: node.id,
    nodeType: "condition",
  };
}
