"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { WorkflowRfNode } from "./WorkflowNode";
import { getPaletteItem } from "@/lib/node-types";
import { listCredentials, type CredentialDto } from "@/lib/api";

type Props = {
  node: WorkflowRfNode | null;
  onChange: (nodeId: string, patch: Partial<WorkflowRfNode["data"]>) => void;
  onDelete: (nodeId: string) => void;
};

const OPERATORS = [
  "equals",
  "notEquals",
  "contains",
  "exists",
  "isTrue",
  "isFalse",
  "gt",
  "lt",
  "gte",
  "lte",
];

const EXPRESSIONS = [
  { label: "Whole JSON", value: "{{json}}" },
  { label: "Text / body", value: "{{text}}" },
  { label: "Output", value: "{{output}}" },
  { label: "Slack text", value: "{{text}}" },
  { label: "Channel", value: "{{channel}}" },
  { label: "Nested path", value: "{{body.title}}" },
  { label: "Issue number", value: "{{issueNumber}}" },
];

export function ConfigPanel({ node, onChange, onDelete }: Props) {
  const [credentials, setCredentials] = useState<CredentialDto[]>([]);
  const [jsonText, setJsonText] = useState("{}");
  const [jsonError, setJsonError] = useState<string | null>(null);
  const activeInputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(
    null,
  );

  const meta = node ? getPaletteItem(node.data.nodeType) : undefined;

  useEffect(() => {
    listCredentials()
      .then(setCredentials)
      .catch(() => setCredentials([]));
  }, []);

  useEffect(() => {
    if (!node) {
      setJsonText("{}");
      setJsonError(null);
      return;
    }
    setJsonText(JSON.stringify(node.data.config ?? {}, null, 2));
    setJsonError(null);
  }, [node?.id, node?.data.config]);

  const credentialId = useMemo(() => {
    const id = node?.data.config?.credentialId;
    return typeof id === "string" ? id : "";
  }, [node]);

  if (!node) {
    return (
      <aside className="flex w-80 shrink-0 flex-col border-l border-[#1e2736] bg-[#121821]">
        <div className="border-b border-[#1e2736] px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
            Parameters
          </p>
        </div>
        <div className="flex flex-1 items-center justify-center px-6 text-center text-sm text-slate-500">
          Select a node to configure it
        </div>
      </aside>
    );
  }

  const updateConfig = (key: string, value: unknown) => {
    onChange(node.id, {
      config: { ...node.data.config, [key]: value },
    });
  };

  const applyJson = () => {
    try {
      const parsed = JSON.parse(jsonText) as Record<string, unknown>;
      onChange(node.id, { config: parsed });
      setJsonError(null);
    } catch (err) {
      setJsonError(err instanceof Error ? err.message : "Invalid JSON");
    }
  };

  const insertExpression = (expr: string) => {
    const el = activeInputRef.current;
    if (!el || !("name" in el) || !el.name) {
      navigator.clipboard?.writeText(expr).catch(() => undefined);
      return;
    }
    const key = el.name;
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    const next =
      el.value.slice(0, start) + expr + el.value.slice(end);
    updateConfig(key, next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + expr.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const bindFocus = (
    el: HTMLInputElement | HTMLTextAreaElement | null,
  ) => {
    if (el) activeInputRef.current = el;
  };

  return (
    <aside className="flex w-80 shrink-0 flex-col border-l border-[#1e2736] bg-[#121821]">
      <div className="border-b border-[#1e2736] px-4 py-3">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
          Parameters
        </p>
        <p className="mt-1 truncate text-sm font-medium text-slate-100">
          {node.data.label || meta?.label}
        </p>
      </div>

      <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4">
        <Field label="Expressions">
          <div className="flex flex-wrap gap-1.5">
            {EXPRESSIONS.map((item) => (
              <button
                key={item.value + item.label}
                type="button"
                title={item.value}
                onClick={() => insertExpression(item.value)}
                className="rounded border border-[#2a3a52] bg-[#0f141d] px-2 py-1 text-[11px] text-slate-300 hover:border-[#3d5a80] hover:text-white"
              >
                {item.label}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500">
            Focus a field, then click to insert. Copies if nothing focused.
          </p>
        </Field>

        <Field label="Node type">
          <input
            readOnly
            value={node.data.nodeType}
            className="field-input bg-[#0f141d] text-slate-400"
          />
        </Field>

        <Field label="Display name">
          <input
            value={node.data.label ?? ""}
            onChange={(e) => onChange(node.id, { label: e.target.value })}
            className="field-input"
          />
        </Field>

        {node.data.nodeType === "schedule_trigger" && (
          <>
            <Field label="Cron">
              <input
                name="cron"
                ref={bindFocus}
                className="field-input font-mono text-xs"
                value={String(node.data.config.cron ?? "*/5 * * * *")}
                onChange={(e) => updateConfig("cron", e.target.value)}
                onFocus={(e) => bindFocus(e.target)}
              />
            </Field>
            <Field label="Timezone">
              <input
                name="timezone"
                ref={bindFocus}
                className="field-input"
                value={String(node.data.config.timezone ?? "UTC")}
                onChange={(e) => updateConfig("timezone", e.target.value)}
                onFocus={(e) => bindFocus(e.target)}
              />
            </Field>
            <Field label="Enabled">
              <select
                className="field-input"
                value={node.data.config.enabled === false ? "false" : "true"}
                onChange={(e) =>
                  updateConfig("enabled", e.target.value === "true")
                }
              >
                <option value="true">Yes</option>
                <option value="false">No</option>
              </select>
            </Field>
          </>
        )}

        {node.data.nodeType === "http_request" && (
          <>
            <Field label="Method">
              <select
                className="field-input"
                value={String(node.data.config.method ?? "GET")}
                onChange={(e) => updateConfig("method", e.target.value)}
              >
                {["GET", "POST", "PUT", "PATCH", "DELETE"].map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="URL">
              <input
                name="url"
                ref={bindFocus}
                className="field-input"
                value={String(node.data.config.url ?? "")}
                onChange={(e) => updateConfig("url", e.target.value)}
                onFocus={(e) => bindFocus(e.target)}
              />
            </Field>
          </>
        )}

        {node.data.nodeType === "condition" && (
          <>
            <Field label="Field path">
              <input
                name="field"
                ref={bindFocus}
                className="field-input"
                placeholder="body.role"
                value={String(node.data.config.field ?? "")}
                onChange={(e) => updateConfig("field", e.target.value)}
                onFocus={(e) => bindFocus(e.target)}
              />
            </Field>
            <Field label="Operator">
              <select
                className="field-input"
                value={String(node.data.config.operator ?? "equals")}
                onChange={(e) => updateConfig("operator", e.target.value)}
              >
                {OPERATORS.map((op) => (
                  <option key={op} value={op}>
                    {op}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Compare value">
              <input
                name="compareValue"
                ref={bindFocus}
                className="field-input"
                value={String(node.data.config.compareValue ?? "")}
                onChange={(e) => updateConfig("compareValue", e.target.value)}
                onFocus={(e) => bindFocus(e.target)}
              />
            </Field>
          </>
        )}

        {node.data.nodeType === "ai_agent" && (
          <>
            <Field label="Model">
              <input
                className="field-input"
                value={String(
                  node.data.config.model ?? "mistral-small-latest",
                )}
                onChange={(e) => updateConfig("model", e.target.value)}
              />
            </Field>
            <Field label="System prompt">
              <textarea
                name="systemPrompt"
                ref={bindFocus}
                className="field-input min-h-[72px]"
                value={String(node.data.config.systemPrompt ?? "")}
                onChange={(e) => updateConfig("systemPrompt", e.target.value)}
                onFocus={(e) => bindFocus(e.target)}
              />
            </Field>
            <Field label="Prompt">
              <textarea
                name="prompt"
                ref={bindFocus}
                className="field-input min-h-[96px]"
                value={String(node.data.config.prompt ?? "")}
                onChange={(e) => updateConfig("prompt", e.target.value)}
                onFocus={(e) => bindFocus(e.target)}
              />
            </Field>
          </>
        )}

        {node.data.nodeType === "vector_memory" && (
          <>
            <Field label="Operation">
              <select
                className="field-input"
                value={String(node.data.config.operation ?? "store_and_query")}
                onChange={(e) => updateConfig("operation", e.target.value)}
              >
                <option value="store">store</option>
                <option value="query">query</option>
                <option value="store_and_query">store_and_query</option>
              </select>
            </Field>
            <Field label="Collection">
              <input
                className="field-input"
                value={String(node.data.config.collection ?? "default")}
                onChange={(e) => updateConfig("collection", e.target.value)}
              />
            </Field>
            <Field label="Text / template">
              <textarea
                name="text"
                ref={bindFocus}
                className="field-input min-h-[72px]"
                placeholder="Literal text, or {{question}} / {{body.title}} / {{output}}"
                value={String(node.data.config.text ?? "")}
                onChange={(e) => updateConfig("text", e.target.value)}
                onFocus={(e) => bindFocus(e.target)}
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Required for embed. Use a full sentence, or a template from the
                previous step.
              </p>
            </Field>
          </>
        )}

        {(node.data.nodeType === "http_request" ||
          node.data.nodeType === "ai_agent") && (
          <Field label="Credential">
            <select
              className="field-input"
              value={credentialId}
              onChange={(e) =>
                updateConfig(
                  "credentialId",
                  e.target.value ? e.target.value : undefined,
                )
              }
            >
              <option value="">None</option>
              {credentials.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name || c.type} · {c.id.slice(0, 8)}
                </option>
              ))}
            </select>
          </Field>
        )}

        <Field label="JSON config">
          <textarea
            className="field-input min-h-[160px] font-mono text-[11px]"
            value={jsonText}
            onChange={(e) => setJsonText(e.target.value)}
            onBlur={applyJson}
          />
          {jsonError && (
            <p className="mt-1 text-xs text-rose-400">{jsonError}</p>
          )}
          <button
            type="button"
            onClick={applyJson}
            className="mt-2 rounded border border-[#2a3a52] px-2 py-1 text-xs text-slate-300 hover:bg-[#1a2436]"
          >
            Apply JSON
          </button>
        </Field>
      </div>

      <div className="border-t border-[#1e2736] p-4">
        <button
          type="button"
          onClick={() => onDelete(node.id)}
          className="w-full rounded-md border border-rose-900/60 bg-rose-950/40 px-3 py-2 text-sm text-rose-300 hover:bg-rose-950/70"
        >
          Delete node
        </button>
      </div>
    </aside>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[11px] font-medium uppercase tracking-wide text-slate-500">
        {label}
      </span>
      {children}
    </label>
  );
}
