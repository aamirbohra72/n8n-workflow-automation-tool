import type { PreviousState, WorkflowEdge, WorkflowNode } from "./types.js";

function isToolHandle(handle: string | null | undefined): boolean {
  return handle === "tools" || handle === "tool" || handle === "ai_tool";
}

function isToolOnlyNode(node: WorkflowNode): boolean {
  return (
    node.data?.asTool === true ||
    node.type.startsWith("tool_") ||
    node.type === "tool_http_request"
  );
}

/** Edges that participate in the main execution graph (not AI tool links). */
export function flowEdges(edges: WorkflowEdge[]): WorkflowEdge[] {
  return edges.filter(
    (e) => !isToolHandle(e.sourceHandle) && !isToolHandle(e.targetHandle),
  );
}

/** Nodes that run as workflow steps (excludes AI tool-only nodes). */
export function flowNodes(nodes: WorkflowNode[]): WorkflowNode[] {
  return nodes.filter((n) => !isToolOnlyNode(n));
}

/**
 * Kahn topological sort of node ids based on the edges array.
 */
export function topologicalOrder(
  nodes: WorkflowNode[],
  edges: WorkflowEdge[],
): string[] {
  const flow = flowNodes(nodes);
  const edgesFlow = flowEdges(edges);
  const ids = new Set(flow.map((n) => n.id));
  const indegree = new Map<string, number>();
  const adjacency = new Map<string, string[]>();

  for (const id of ids) {
    indegree.set(id, 0);
    adjacency.set(id, []);
  }

  for (const edge of edgesFlow) {
    if (!ids.has(edge.source) || !ids.has(edge.target)) continue;
    adjacency.get(edge.source)!.push(edge.target);
    indegree.set(edge.target, (indegree.get(edge.target) ?? 0) + 1);
  }

  const queue = [...ids].filter((id) => (indegree.get(id) ?? 0) === 0);
  // Prefer webhook_trigger as the true start when multiple roots exist
  queue.sort((a, b) => {
    const na = flow.find((n) => n.id === a);
    const nb = flow.find((n) => n.id === b);
    const score = (n?: WorkflowNode) =>
      n?.type === "webhook_trigger" || n?.type === "schedule_trigger" ? -1 : 0;
    return score(na) - score(nb);
  });

  const order: string[] = [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    order.push(id);
    for (const next of adjacency.get(id) ?? []) {
      const nextDeg = (indegree.get(next) ?? 1) - 1;
      indegree.set(next, nextDeg);
      if (nextDeg === 0) queue.push(next);
    }
  }

  for (const node of flow) {
    if (!order.includes(node.id)) order.push(node.id);
  }

  return order;
}

function outgoingEdges(
  edges: WorkflowEdge[],
  nodeId: string,
  branch?: string | null,
): WorkflowEdge[] {
  const fromNode = flowEdges(edges).filter((e) => e.source === nodeId);
  if (!branch) return fromNode;

  const matched = fromNode.filter(
    (e) => (e.sourceHandle ?? "true") === branch,
  );
  return matched.length > 0 ? matched : fromNode;
}

/**
 * Determine the next node to execute.
 * Uses topological order, then follows edges from the previous node
 * (honoring condition branch via `sourceHandle` / `response.branch`).
 */
export function getStep(
  nodes: WorkflowNode[],
  edges: WorkflowEdge[],
  previous: PreviousState | null,
  completedNodeIds: Set<string>,
): WorkflowNode | null {
  const flow = flowNodes(nodes);
  if (flow.length === 0) return null;

  const byId = new Map(flow.map((n) => [n.id, n]));
  const order = topologicalOrder(nodes, edges);
  const edgesFlow = flowEdges(edges);

  if (!previous) {
    const firstId = order.find((id) => !completedNodeIds.has(id));
    return firstId ? (byId.get(firstId) ?? null) : null;
  }

  // Previous node might be tool-only in edge cases — still advance via flow
  const prevNode = byId.get(previous.nodeId) ?? nodes.find((n) => n.id === previous.nodeId);
  const branch =
    prevNode?.type === "condition"
      ? String(previous.response?.branch ?? "true")
      : null;

  const candidates = outgoingEdges(edges, previous.nodeId, branch)
    .map((e) => e.target)
    .filter((id) => byId.has(id) && !completedNodeIds.has(id));

  if (candidates.length > 0) {
    const nextId = order.find((id) => candidates.includes(id)) ?? candidates[0];
    return nextId ? (byId.get(nextId) ?? null) : null;
  }

  const prevIndex = order.indexOf(previous.nodeId);
  for (let i = Math.max(prevIndex, -1) + 1; i < order.length; i++) {
    const id = order[i]!;
    if (!completedNodeIds.has(id)) {
      const preds = edgesFlow
        .filter((e) => e.target === id)
        .map((e) => e.source);
      const ready = preds.every((p) => completedNodeIds.has(p));
      if (ready) return byId.get(id) ?? null;
    }
  }

  return null;
}
