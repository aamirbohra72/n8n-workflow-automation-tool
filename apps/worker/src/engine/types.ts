export type WorkflowNode = {
  id: string;
  type: string;
  data?: Record<string, unknown>;
  position?: { x: number; y: number };
};

export type WorkflowEdge = {
  id?: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
};

export type StepResponse = Record<string, unknown>;

export type PreviousState = {
  stepId: number;
  nodeId: string;
  response: StepResponse | null;
  status: string;
};

export type ExecuteContext = {
  executionId: string;
  workflowId: string;
  previous: PreviousState | null;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  /** Optional payload from the webhook (or other trigger) that started this run */
  triggerPayload?: unknown;
};
