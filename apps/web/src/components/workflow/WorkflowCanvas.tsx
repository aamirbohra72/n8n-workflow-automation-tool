"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  addEdge,
  useEdgesState,
  useNodesState,
  type Connection,
  type Edge,
  BackgroundVariant,
  ReactFlowProvider,
  type OnConnect,
  type NodeTypes,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import { NodeSidebar } from "./NodeSidebar";
import { ConfigPanel } from "./ConfigPanel";
import {
  WorkflowNode,
  type WorkflowNodeData,
  type WorkflowRfNode,
} from "./WorkflowNode";
import { getPaletteItem, type NodeKind } from "@/lib/node-types";
import { WORKFLOW_TEMPLATES } from "@/lib/templates/slack-github-support";
import {
  createWorkflow,
  updateWorkflow,
  triggerWebhook,
  getWorkflow,
  API_URL,
} from "@/lib/api";
import { clearSession, getStoredUser, getToken } from "@/lib/auth";

let nodeIdSeq = 1;
function nextNodeId(type: string) {
  return `${type}_${nodeIdSeq++}`;
}

const initialNodes: WorkflowRfNode[] = [
  {
    id: "webhook_trigger_1",
    type: "workflow",
    position: { x: 80, y: 180 },
    data: {
      label: "Webhook",
      nodeType: "webhook_trigger",
      config: { label: "Webhook" },
    },
  },
];

const initialEdges: Edge[] = [];

function toApiNodes(nodes: WorkflowRfNode[]) {
  return nodes.map((n) => ({
    id: n.id,
    type: n.data.nodeType,
    position: n.position,
    data: {
      ...n.data.config,
      label: n.data.label,
    },
  }));
}

function toApiEdges(edges: Edge[]) {
  return edges.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    sourceHandle: e.sourceHandle ?? undefined,
    targetHandle: e.targetHandle ?? undefined,
  }));
}

function fromApiNodes(raw: unknown[]): WorkflowRfNode[] {
  return raw.map((item, i) => {
    const n = item as {
      id?: string;
      type?: string;
      position?: { x: number; y: number };
      data?: Record<string, unknown>;
    };
    const data = n.data ?? {};
    const label =
      typeof data.label === "string"
        ? data.label
        : (n.type ?? "node");
    const { label: _l, ...config } = data;
    return {
      id: n.id ?? `node_${i}`,
      type: "workflow" as const,
      position: n.position ?? { x: 80 + i * 40, y: 120 },
      data: {
        label,
        nodeType: (n.type ?? "http_request") as NodeKind,
        config,
      },
    };
  });
}

const WF_STORAGE_KEY = "n8n-clone:workflow-id";

function CanvasInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const reactFlowWrapper = useRef<HTMLDivElement>(null);
  const [nodes, setNodes, onNodesChange] = useNodesState<WorkflowRfNode>(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);
  const [selectedId, setSelectedId] = useState<string | null>("webhook_trigger_1");
  const [title, setTitle] = useState("Untitled workflow");
  const [workflowId, setWorkflowId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<string | null>(null);
  const [lastExecutionId, setLastExecutionId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [rfInstance, setRfInstance] = useState<{
    screenToFlowPosition: (p: { x: number; y: number }) => { x: number; y: number };
  } | null>(null);

  const persistWorkflowId = (id: string | null) => {
    setWorkflowId(id);
    if (typeof window === "undefined") return;
    if (id) sessionStorage.setItem(WF_STORAGE_KEY, id);
    else sessionStorage.removeItem(WF_STORAGE_KEY);
  };

  useEffect(() => {
    if (!getToken()) {
      router.replace(`/login?next=${encodeURIComponent("/workflow")}`);
      return;
    }
    setUserEmail(getStoredUser()?.email ?? null);

    const idParam = searchParams.get("id");
    const stored =
      idParam ??
      (typeof window !== "undefined"
        ? sessionStorage.getItem(WF_STORAGE_KEY)
        : null);

    if (!stored) {
      setLoading(false);
      return;
    }

    void getWorkflow(stored)
      .then((wf) => {
        setTitle(wf.title);
        setNodes(fromApiNodes(wf.nodes ?? []));
        setEdges((wf.edges as Edge[]) ?? []);
        persistWorkflowId(wf.id);
        setSelectedId(
          Array.isArray(wf.nodes) && wf.nodes[0]
            ? String((wf.nodes[0] as { id?: string }).id ?? null)
            : null,
        );
      })
      .catch(() => {
        persistWorkflowId(null);
        setStatus("Could not load workflow");
      })
      .finally(() => setLoading(false));
  }, [router, searchParams, setNodes, setEdges]);

  const nodeTypes: NodeTypes = useMemo(() => ({ workflow: WorkflowNode }), []);

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedId) ?? null,
    [nodes, selectedId],
  );

  const onConnect: OnConnect = useCallback(
    (connection: Connection) => {
      setEdges((eds) =>
        addEdge(
          {
            ...connection,
            animated: true,
            style: { stroke: "#6b7c93" },
          },
          eds,
        ),
      );
    },
    [setEdges],
  );

  const onDragStart = (event: React.DragEvent, type: NodeKind) => {
    event.dataTransfer.setData("application/n8n-node", type);
    event.dataTransfer.effectAllowed = "move";
  };

  const onDragOver = (event: React.DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
  };

  const onDrop = (event: React.DragEvent) => {
    event.preventDefault();
    const type = event.dataTransfer.getData("application/n8n-node") as NodeKind;
    if (!type || !rfInstance) return;

    const meta = getPaletteItem(type);
    if (!meta) return;

    const position = rfInstance.screenToFlowPosition({
      x: event.clientX,
      y: event.clientY,
    });

    const id = nextNodeId(type);
    const newNode: WorkflowRfNode = {
      id,
      type: "workflow",
      position,
      data: {
        label: meta.label,
        nodeType: type,
        config: { ...meta.defaultData },
      },
    };

    setNodes((nds) => nds.concat(newNode));
    setSelectedId(id);
  };

  const replaceNodeData = (
    nodeId: string,
    patch: Partial<WorkflowNodeData>,
  ) => {
    setNodes((nds) =>
      nds.map((n) =>
        n.id === nodeId
          ? {
              ...n,
              data: {
                ...n.data,
                ...patch,
                config: patch.config ?? n.data.config,
              },
            }
          : n,
      ),
    );
  };

  const deleteNode = (nodeId: string) => {
    setNodes((nds) => nds.filter((n) => n.id !== nodeId));
    setEdges((eds) =>
      eds.filter((e) => e.source !== nodeId && e.target !== nodeId),
    );
    setSelectedId(null);
  };

  const handleSave = async () => {
    setSaving(true);
    setStatus(null);
    try {
      const payload = {
        title,
        nodes: toApiNodes(nodes),
        edges: toApiEdges(edges),
      };

      if (workflowId) {
        const updated = await updateWorkflow(workflowId, payload);
        setStatus(`Saved · ${updated.id.slice(0, 8)}…`);
      } else {
        const created = await createWorkflow(payload);
        persistWorkflowId(created.id);
        router.replace(`/workflow?id=${created.id}`);
        setStatus(`Created · ${created.id}`);
      }
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const handleExecute = async () => {
    setExecuting(true);
    setStatus(null);
    try {
      let id = workflowId;
      const payload = {
        title,
        nodes: toApiNodes(nodes),
        edges: toApiEdges(edges),
      };
      if (!id) {
        const created = await createWorkflow(payload);
        id = created.id;
        persistWorkflowId(created.id);
        router.replace(`/workflow?id=${created.id}`);
      } else {
        await updateWorkflow(id, payload);
      }

      const result = await triggerWebhook(id, {
        type: "event_callback",
        team_id: "T_LOCAL",
        event: {
          type: "message",
          user: "U_CUSTOMER",
          channel: "C_SUPPORT",
          text: "Order 4521 arrived damaged — customer wants a refund ASAP",
          ts: String(Date.now() / 1000),
        },
      });
      setLastExecutionId(result.executionId);
      setStatus(`Queued · ${result.executionId.slice(0, 8)}…`);
      router.push(`/executions/${result.executionId}`);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Execute failed");
    } finally {
      setExecuting(false);
    }
  };

  const loadTemplate = (templateId: string) => {
    const entry = WORKFLOW_TEMPLATES.find((t) => t.id === templateId);
    if (!entry) return;
    const { template } = entry;
    setNodes(template.nodes.map((n) => ({ ...n })));
    setEdges(template.edges.map((e) => ({ ...e })));
    setTitle(template.title);
    persistWorkflowId(null);
    setSelectedId(template.nodes[0]?.id ?? null);
    setStatus(`Loaded template: ${entry.name}`);
  };

  const logout = () => {
    clearSession();
    router.push("/login");
  };

  const webhookUrl =
    workflowId != null ? `${API_URL}/webhook/${workflowId}` : null;

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#0b0f14] text-slate-400">
        Loading workflow…
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col bg-[#0b0f14] text-slate-100">
      <header className="flex items-center gap-3 border-b border-[#1e2736] bg-[#121821] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Link href="/workflows" className="text-sm font-semibold tracking-tight text-white hover:text-[#ea4b71]">
            n8n-clone
          </Link>
          <span className="text-slate-600">/</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="rounded border border-transparent bg-transparent px-2 py-1 text-sm text-slate-100 outline-none hover:border-[#2a3a52] focus:border-[#3d5a80]"
          />
        </div>
        <div className="ml-auto flex items-center gap-3">
          {userEmail && (
            <span className="hidden text-xs text-slate-500 md:inline">
              {userEmail}
            </span>
          )}
          {status && (
            <span
              className={`max-w-md truncate text-xs ${
                status.toLowerCase().includes("fail") ||
                status.match(/^\d{3}\s/)
                  ? "text-rose-400"
                  : "text-emerald-400/90"
              }`}
            >
              {status}
            </span>
          )}
          {webhookUrl && (
            <code className="hidden max-w-xs truncate rounded bg-[#0f141d] px-2 py-1 text-[11px] text-emerald-300/90 lg:inline">
              POST {webhookUrl}
            </code>
          )}
          {lastExecutionId && (
            <a
              href={`/executions/${lastExecutionId}`}
              className="hidden text-xs text-sky-400 hover:underline xl:inline"
            >
              Last run
            </a>
          )}
          <select
            className="rounded-md border border-[#2a3a52] bg-[#0f141d] px-2 py-1.5 text-xs text-slate-200"
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) {
                loadTemplate(e.target.value);
                e.target.value = "";
              }
            }}
          >
            <option value="" disabled>
              Load template…
            </option>
            {WORKFLOW_TEMPLATES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={executing || saving}
            onClick={handleExecute}
            className="rounded-md border border-[#2a3a52] bg-[#182130] px-3.5 py-1.5 text-sm font-medium text-slate-100 hover:bg-[#1c2940] disabled:opacity-60"
          >
            {executing ? "Running…" : "Execute"}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="rounded-md bg-[#ea4b71] px-3.5 py-1.5 text-sm font-medium text-white hover:bg-[#d63e63] disabled:opacity-60"
          >
            {saving ? "Saving…" : workflowId ? "Save" : "Save workflow"}
          </button>
          <button
            type="button"
            onClick={logout}
            className="text-xs text-slate-500 hover:text-slate-300"
          >
            Log out
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <NodeSidebar onDragStart={onDragStart} />

        <div className="relative min-w-0 flex-1" ref={reactFlowWrapper}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onInit={setRfInstance}
            onDrop={onDrop}
            onDragOver={onDragOver}
            onNodeClick={(_, n) => setSelectedId(n.id)}
            onPaneClick={() => setSelectedId(null)}
            nodeTypes={nodeTypes}
            fitView
            proOptions={{ hideAttribution: true }}
            className="bg-[#0b0f14]"
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={18}
              size={1}
              color="#1e2736"
            />
            <Controls className="!border-[#2a3a52] !bg-[#182130] !shadow-none [&>button]:!border-[#2a3a52] [&>button]:!bg-[#182130] [&>button]:!fill-slate-300" />
            <MiniMap
              className="!border-[#2a3a52] !bg-[#121821]"
              nodeColor={() => "#334155"}
              maskColor="rgba(11,15,20,0.7)"
            />
          </ReactFlow>
        </div>

        <ConfigPanel
          node={selectedNode}
          onChange={replaceNodeData}
          onDelete={deleteNode}
        />
      </div>
    </div>
  );
}

export function WorkflowCanvas() {
  return (
    <ReactFlowProvider>
      <CanvasInner />
    </ReactFlowProvider>
  );
}
