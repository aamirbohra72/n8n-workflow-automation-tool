"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";

const WorkflowCanvas = dynamic(
  () =>
    import("@/components/workflow/WorkflowCanvas").then((m) => m.WorkflowCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-screen items-center justify-center bg-[#0b0f14] text-slate-400">
        Loading canvas…
      </div>
    ),
  },
);

export default function WorkflowPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center bg-[#0b0f14] text-slate-400">
          Loading canvas…
        </div>
      }
    >
      <WorkflowCanvas />
    </Suspense>
  );
}
