"use client";

import { useParams } from "next/navigation";
import { ExecutionLogView } from "@/components/execution/ExecutionLogView";

export default function ExecutionPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id;

  if (!id) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0b0f14] text-slate-400">
        Missing execution id
      </div>
    );
  }

  return <ExecutionLogView executionId={id} />;
}
