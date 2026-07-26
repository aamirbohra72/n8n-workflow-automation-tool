"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  getExecution,
  getExecutionSteps,
  rerunExecution,
  type ExecutionDto,
  type ExecutionStepDto,
} from "@/lib/api";
import { getToken } from "@/lib/auth";

type Props = {
  executionId: string;
};

function statusColor(status: string) {
  switch (status) {
    case "success":
      return "text-emerald-400 bg-emerald-950/50 border-emerald-900/60";
    case "failed":
      return "text-rose-400 bg-rose-950/50 border-rose-900/60";
    case "running":
      return "text-amber-300 bg-amber-950/40 border-amber-900/50";
    case "pending":
      return "text-slate-300 bg-slate-800/60 border-slate-700";
    default:
      return "text-slate-300 bg-slate-800/60 border-slate-700";
  }
}

export function ExecutionLogView({ executionId }: Props) {
  const router = useRouter();
  const [execution, setExecution] = useState<ExecutionDto | null>(null);
  const [steps, setSteps] = useState<ExecutionStepDto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [rerunning, setRerunning] = useState(false);

  useEffect(() => {
    if (!getToken()) {
      router.replace(
        `/login?next=${encodeURIComponent(`/executions/${executionId}`)}`,
      );
    }
  }, [executionId, router]);

  const load = useCallback(async () => {
    try {
      const [ex, st] = await Promise.all([
        getExecution(executionId),
        getExecutionSteps(executionId),
      ]);
      setExecution(ex);
      setSteps(st);
      setError(null);

      if (ex.status === "success" || ex.status === "failed") {
        setAutoRefresh(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load execution");
    }
  }, [executionId]);

  const handleRerun = async () => {
    setRerunning(true);
    setError(null);
    try {
      const result = await rerunExecution(executionId);
      router.push(`/executions/${result.executionId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Re-run failed");
    } finally {
      setRerunning(false);
    }
  };

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!autoRefresh) return;
    const id = window.setInterval(() => {
      void load();
    }, 1500);
    return () => window.clearInterval(id);
  }, [autoRefresh, load]);

  return (
    <div className="min-h-screen bg-[#0b0f14] text-slate-100">
      <header className="flex items-center gap-3 border-b border-[#1e2736] bg-[#121821] px-4 py-3">
        <Link
          href="/workflows"
          className="text-sm text-slate-400 hover:text-slate-200"
        >
          ← Workflows
        </Link>
        <span className="text-slate-600">/</span>
        <h1 className="text-sm font-semibold text-white">Execution log</h1>
        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            disabled={rerunning}
            onClick={() => void handleRerun()}
            className="rounded border border-[#2a3a52] bg-[#182130] px-2.5 py-1 text-xs text-slate-200 hover:bg-[#1c2940] disabled:opacity-60"
          >
            {rerunning ? "Re-running…" : "Re-run"}
          </button>
          <button
            type="button"
            onClick={() => void load()}
            className="rounded border border-[#2a3a52] px-2.5 py-1 text-xs text-slate-300 hover:bg-[#1a2436]"
          >
            Refresh
          </button>
          <label className="flex items-center gap-1.5 text-xs text-slate-400">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
            />
            Auto
          </label>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-6">
        {error && (
          <p className="mb-4 rounded border border-rose-900/50 bg-rose-950/30 px-3 py-2 text-sm text-rose-300">
            {error}
          </p>
        )}

        {execution && (
          <section className="mb-6 rounded-lg border border-[#1e2736] bg-[#121821] p-4">
            <div className="flex flex-wrap items-center gap-3">
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-medium uppercase tracking-wide ${statusColor(execution.status)}`}
              >
                {execution.status}
              </span>
              <code className="text-xs text-slate-400">{execution.id}</code>
            </div>
            <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-[11px] uppercase tracking-wide text-slate-500">
                  Workflow
                </dt>
                <dd className="mt-0.5 text-slate-200">
                  {execution.workflow?.title ?? execution.workflowId}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-wide text-slate-500">
                  Trigger
                </dt>
                <dd className="mt-0.5 text-slate-200">{execution.trigger}</dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-wide text-slate-500">
                  Started
                </dt>
                <dd className="mt-0.5 text-slate-200">
                  {new Date(execution.startedAt).toLocaleString()}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-wide text-slate-500">
                  Steps
                </dt>
                <dd className="mt-0.5 text-slate-200">{steps.length}</dd>
              </div>
            </dl>
          </section>
        )}

        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
            Steps
          </h2>

          {steps.length === 0 && !error && (
            <p className="rounded border border-dashed border-[#2a3a52] px-4 py-8 text-center text-sm text-slate-500">
              No steps yet
              {execution?.status === "pending" || execution?.status === "running"
                ? " — waiting for the worker…"
                : "."}
            </p>
          )}

          {steps.map((step) => {
            const open = expanded[step.id] ?? step.status === "failed";
            return (
              <article
                key={step.id}
                className="overflow-hidden rounded-lg border border-[#1e2736] bg-[#121821]"
              >
                <button
                  type="button"
                  className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-[#161e2c]"
                  onClick={() =>
                    setExpanded((prev) => ({
                      ...prev,
                      [step.id]: !open,
                    }))
                  }
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded bg-[#1c2738] text-xs font-semibold text-slate-300">
                    {step.stepId}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-100">
                      {step.nodeId}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {new Date(step.createdAt).toLocaleTimeString()}
                    </p>
                  </div>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase ${statusColor(step.status)}`}
                  >
                    {step.status}
                  </span>
                </button>

                {open && (
                  <pre className="max-h-96 overflow-auto border-t border-[#1e2736] bg-[#0f141d] p-4 text-[11px] leading-relaxed text-slate-300">
                    {JSON.stringify(step.response, null, 2)}
                  </pre>
                )}
              </article>
            );
          })}
        </section>
      </main>
    </div>
  );
}
