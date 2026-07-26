"use client";

import { NODE_PALETTE, type NodeKind } from "@/lib/node-types";

type Props = {
  onDragStart: (event: React.DragEvent, type: NodeKind) => void;
};

export function NodeSidebar({ onDragStart }: Props) {
  return (
    <aside className="flex w-56 shrink-0 flex-col border-r border-[#1e2736] bg-[#121821]">
      <div className="border-b border-[#1e2736] px-4 py-3">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
          Nodes
        </p>
        <p className="mt-1 text-xs text-slate-500">Drag onto the canvas</p>
      </div>
      <ul className="flex flex-1 flex-col gap-2 overflow-y-auto p-3">
        {NODE_PALETTE.map((item) => (
          <li key={item.type}>
            <button
              type="button"
              draggable
              onDragStart={(e) => onDragStart(e, item.type)}
              className="w-full rounded-md border border-[#243044] bg-[#182130] px-3 py-2.5 text-left transition hover:border-[#3a4d6a] hover:bg-[#1c2940]"
            >
              <div className="flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ background: item.accent }}
                />
                <span className="text-sm font-medium text-slate-100">
                  {item.label}
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-snug text-slate-500">
                {item.description}
              </p>
            </button>
          </li>
        ))}
      </ul>
    </aside>
  );
}
