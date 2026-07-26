"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  deleteWorkflow,
  listExecutions,
  listWorkflows,
  type ExecutionDto,
  type WorkflowListItem,
} from "@/lib/api";
import { clearSession, getStoredUser, getToken } from "@/lib/auth";

export default function WorkflowsPage() {
  const router = useRouter();
  const [workflows, setWorkflows] = useState<WorkflowListItem[]>([]);
  const [executions, setExecutions] = useState<ExecutionDto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    if (!getToken()) {
      router.replace("/login?next=/workflows");
      return;
    }
    setEmail(getStoredUser()?.email ?? null);

    Promise.all([listWorkflows(), listExecutions()])
      .then(([wfs, exs]) => {
        setWorkflows(wfs);
        setExecutions(exs.slice(0, 12));
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Failed to load"),
      )
      .finally(() => setLoading(false));
  }, [router]);

  const remove = async (id: string) => {
    if (!confirm("Delete this workflow?")) return;
    try {
      await deleteWorkflow(id);
      setWorkflows((list) => list.filter((w) => w.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    }
  };

  return (
    <main className="min-h-screen bg-[#0b0f14] text-slate-100">
      <header className="flex items-center gap-3 border-b border-[#1e2736] bg-[#121821] px-6 py-3">
        <Link href="/" className="text-sm font-semibold text-white">
          n8n-clone
        </Link>
        <span className="text-slate-600">/</span>
        <h1 className="text-sm font-medium text-slate-300">Workflows</h1>
        <div className="ml-auto flex items-center gap-3">
          {email && <span className="text-xs text-slate-500">{email}</span>}
          <Link
            href="/workflow"
            className="rounded-md bg-[#ea4b71] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#d63e63]"
          >
            New workflow
          </Link>
          <button
            type="button"
            onClick={() => {
              clearSession();
              router.push("/login");
            }}
            className="text-xs text-slate-500 hover:text-slate-300"
          >
            Log out
          </button>
        </div>
      </header>

      <div className="mx-auto grid max-w-5xl gap-8 px-6 py-8 lg:grid-cols-[1.4fr_1fr]">
        <section>
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
            Your workflows
          </h2>
          {loading && (
            <p className="text-sm text-slate-500">Loading…</p>
          )}
          {error && <p className="mb-3 text-sm text-rose-400">{error}</p>}
          {!loading && workflows.length === 0 && (
            <p className="text-sm text-slate-500">
              No workflows yet.{" "}
              <Link href="/workflow" className="text-sky-400 hover:underline">
                Create one
              </Link>
            </p>
          )}
          <ul className="space-y-2">
            {workflows.map((wf) => (
              <li
                key={wf.id}
                className="flex items-center gap-3 rounded-lg border border-[#1e2736] bg-[#121821] px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/workflow?id=${wf.id}`}
                    className="block truncate text-sm font-medium text-white hover:text-[#ea4b71]"
                  >
                    {wf.title}
                  </Link>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {wf.nodeCount} nodes · updated{" "}
                    {new Date(wf.updatedAt).toLocaleString()}
                  </p>
                </div>
                <Link
                  href={`/workflow?id=${wf.id}`}
                  className="text-xs text-sky-400 hover:underline"
                >
                  Edit
                </Link>
                <button
                  type="button"
                  onClick={() => void remove(wf.id)}
                  className="text-xs text-rose-400/80 hover:text-rose-300"
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
            Recent executions
          </h2>
          {executions.length === 0 && !loading && (
            <p className="text-sm text-slate-500">No runs yet</p>
          )}
          <ul className="space-y-2">
            {executions.map((ex) => (
              <li key={ex.id}>
                <Link
                  href={`/executions/${ex.id}`}
                  className="block rounded-lg border border-[#1e2736] bg-[#121821] px-3 py-2.5 hover:border-[#2a3a52]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-slate-400">
                      {ex.id.slice(0, 8)}…
                    </span>
                    <span
                      className={`text-[11px] ${
                        ex.status === "success"
                          ? "text-emerald-400"
                          : ex.status === "failed"
                            ? "text-rose-400"
                            : "text-amber-300"
                      }`}
                    >
                      {ex.status}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {ex.trigger} · {new Date(ex.startedAt).toLocaleString()}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}
