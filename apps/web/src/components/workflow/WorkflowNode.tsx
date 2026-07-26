"use client";

import { memo } from "react";
import { Handle, Position, type NodeProps, type Node } from "@xyflow/react";
import { getPaletteItem } from "@/lib/node-types";

export type WorkflowNodeData = {
  label?: string;
  nodeType: string;
  config: Record<string, unknown>;
};

export type WorkflowRfNode = Node<WorkflowNodeData, "workflow">;

function WorkflowNodeComponent({ data, selected }: NodeProps<WorkflowRfNode>) {
  const meta = getPaletteItem(data.nodeType);
  const accent = meta?.accent ?? "#64748b";
  const title = (data.label || meta?.label || data.nodeType) as string;
  const isCondition = data.nodeType === "condition";
  const isAgent = data.nodeType === "ai_agent";
  const isTrigger =
    data.nodeType === "webhook_trigger" ||
    data.nodeType === "schedule_trigger";

  return (
    <div
      className={`relative min-w-[180px] rounded-md border bg-[#1c2330] shadow-lg ${
        selected ? "ring-2" : ""
      }`}
      style={{
        borderColor: selected ? accent : "#2a3444",
        boxShadow: selected ? `0 0 0 2px ${accent}` : undefined,
      }}
    >
      <div
        className="flex items-center gap-2 rounded-t-md px-3 py-2 text-xs font-semibold uppercase tracking-wide text-white"
        style={{ background: accent }}
      >
        <span className="inline-block h-2 w-2 rounded-full bg-white/80" />
        {meta?.label ?? data.nodeType}
      </div>
      <div className="px-3 py-2.5">
        <p className="truncate text-sm font-medium text-slate-100">{title}</p>
        <p className="mt-0.5 truncate text-[11px] text-slate-400">
          {data.nodeType}
        </p>
      </div>

      {!isTrigger && (
        <Handle
          type="target"
          position={Position.Left}
          id="main"
          className="!h-2.5 !w-2.5 !border-2 !border-[#1c2330] !bg-slate-300"
        />
      )}

      {isAgent && (
        <Handle
          type="target"
          position={Position.Bottom}
          id="tools"
          className="!h-2.5 !w-2.5 !border-2 !border-[#1c2330] !bg-violet-400"
          style={{ left: "50%" }}
          title="Tools"
        />
      )}

      {isCondition ? (
        <>
          <Handle
            type="source"
            position={Position.Right}
            id="true"
            className="!h-2.5 !w-2.5 !border-2 !border-[#1c2330] !bg-emerald-400"
            style={{ top: "35%" }}
            title="true"
          />
          <Handle
            type="source"
            position={Position.Right}
            id="false"
            className="!h-2.5 !w-2.5 !border-2 !border-[#1c2330] !bg-rose-400"
            style={{ top: "70%" }}
            title="false"
          />
          <div className="pointer-events-none absolute right-[-36px] top-[28%] text-[10px] text-emerald-400">
            true
          </div>
          <div className="pointer-events-none absolute right-[-38px] top-[63%] text-[10px] text-rose-400">
            false
          </div>
        </>
      ) : (
        <Handle
          type="source"
          position={Position.Right}
          id="main"
          className="!h-2.5 !w-2.5 !border-2 !border-[#1c2330] !bg-slate-300"
        />
      )}

      {isAgent && (
        <div className="pointer-events-none absolute bottom-[-16px] left-1/2 -translate-x-1/2 text-[10px] text-violet-300">
          tools
        </div>
      )}
    </div>
  );
}

export const WorkflowNode = memo(WorkflowNodeComponent);
