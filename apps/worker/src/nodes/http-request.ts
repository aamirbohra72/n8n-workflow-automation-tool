import { createDb } from "@repo/db";
import { env } from "../env.js";
import { loadCredentialData } from "../lib/credentials.js";
import { resolveTemplates } from "../lib/resolve.js";
import type { ExecuteContext, StepResponse, WorkflowNode } from "../engine/types.js";

type HttpConfig = {
  url?: string;
  method?: string;
  headers?: Record<string, string>;
  body?: unknown;
  query?: Record<string, string>;
  credentialId?: string;
  /** When invoked as an AI tool, merge these args into the request. */
  toolArgs?: Record<string, unknown>;
};

function buildUrl(
  rawUrl: string,
  query?: Record<string, string>,
): string {
  if (!query || Object.keys(query).length === 0) return rawUrl;
  const url = new URL(rawUrl);
  for (const [k, v] of Object.entries(query)) {
    url.searchParams.set(k, v);
  }
  return url.toString();
}

async function parseBody(res: Response): Promise<unknown> {
  const contentType = res.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    return res.json();
  }
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/**
 * Execute an HTTP request from node config (and optional credential headers).
 */
export async function executeHttpRequest(
  node: WorkflowNode,
  ctx: ExecuteContext,
  overrides?: { toolArgs?: Record<string, unknown> },
): Promise<StepResponse> {
  const previous = ctx.previous?.response ?? {};
  const config = {
    ...(node.data ?? {}),
    ...(overrides?.toolArgs ? { toolArgs: overrides.toolArgs } : {}),
  } as HttpConfig;

  const context: Record<string, unknown> = {
    ...flattenUpstream(previous),
    ...previous,
    json: previous,
    toolArgs: config.toolArgs ?? {},
  };

  const resolved = resolveTemplates(
    {
      url: config.url,
      method: config.method ?? "GET",
      headers: config.headers ?? {},
      body: config.body,
      query: config.query,
    },
    context,
  ) as {
    url?: string;
    method: string;
    headers: Record<string, string>;
    body?: unknown;
    query?: Record<string, string>;
  };

  // Tool-call args can supply url/method/body overrides
  if (config.toolArgs) {
    if (typeof config.toolArgs.url === "string") resolved.url = config.toolArgs.url;
    if (typeof config.toolArgs.method === "string")
      resolved.method = config.toolArgs.method;
    if (config.toolArgs.body !== undefined) resolved.body = config.toolArgs.body;
    if (
      config.toolArgs.headers &&
      typeof config.toolArgs.headers === "object"
    ) {
      resolved.headers = {
        ...resolved.headers,
        ...(config.toolArgs.headers as Record<string, string>),
      };
    }
  }

  if (!resolved.url || typeof resolved.url !== "string") {
    throw new Error(`http_request node "${node.id}" is missing a url`);
  }

  const trimmedUrl = resolved.url.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmedUrl);
  } catch {
    throw new Error(
      `http_request node "${node.id}" has an invalid URL: "${trimmedUrl}". Set a full URL in the right panel (e.g. https://jsonplaceholder.typicode.com/todos/1).`,
    );
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(
      `http_request node "${node.id}" URL must start with http:// or https://`,
    );
  }
  if (!parsed.hostname) {
    throw new Error(
      `http_request node "${node.id}" URL is incomplete: "${trimmedUrl}". Add a host after https://`,
    );
  }

  let headers: Record<string, string> = { ...resolved.headers };

  if (config.credentialId) {
    const db = createDb(env.databaseUrl);
    const cred = await loadCredentialData(db, config.credentialId);
    if (cred.headers && typeof cred.headers === "object") {
      headers = { ...headers, ...(cred.headers as Record<string, string>) };
    }
    if (typeof cred.Authorization === "string") {
      headers.Authorization = cred.Authorization;
    }
    if (typeof cred.token === "string" && !headers.Authorization) {
      headers.Authorization = `Bearer ${cred.token}`;
    }
    if (typeof cred.apiKey === "string" && !headers.Authorization) {
      headers["X-API-Key"] = cred.apiKey;
    }
  }

  const method = (resolved.method || "GET").toUpperCase();
  const url = buildUrl(trimmedUrl, resolved.query);

  const init: RequestInit = { method, headers };

  if (method !== "GET" && method !== "HEAD" && resolved.body !== undefined) {
    if (typeof resolved.body === "string") {
      init.body = resolved.body;
    } else {
      headers["Content-Type"] = headers["Content-Type"] ?? "application/json";
      init.body = JSON.stringify(resolved.body);
      init.headers = headers;
    }
  }

  const res = await fetch(url, init);
  const responseBody = await parseBody(res);
  const responseHeaders: Record<string, string> = {};
  res.headers.forEach((value, key) => {
    responseHeaders[key] = value;
  });

  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      statusText: res.statusText,
      headers: responseHeaders,
      body: responseBody,
      url,
      method,
      nodeId: node.id,
      nodeType: "http_request",
    };
  }

  return {
    ok: true,
    status: res.status,
    statusText: res.statusText,
    headers: responseHeaders,
    body: responseBody,
    // Flatten common API fields for the next node templates
    ...(responseBody &&
    typeof responseBody === "object" &&
    !Array.isArray(responseBody)
      ? flattenApiBody(responseBody as Record<string, unknown>)
      : {}),
    url,
    method,
    // Keep Slack channel etc. available downstream
    channel: previous.channel ?? (previous as { channel?: unknown }).channel,
    nodeId: node.id,
    nodeType: "http_request",
    input: previous,
  };
}

/** Pull useful fields from nested prior steps (Slack channel, ticket title, …). */
function flattenUpstream(
  previous: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  let cur: unknown = previous;
  let depth = 0;

  while (cur && typeof cur === "object" && !Array.isArray(cur) && depth < 6) {
    const obj = cur as Record<string, unknown>;
    for (const key of [
      "channel",
      "user",
      "text",
      "title",
      "body",
      "labels",
      "priority",
      "ticket",
      "slackText",
      "number",
      "html_url",
      "issueNumber",
      "issueUrl",
      "issueTitle",
    ]) {
      if (obj[key] !== undefined && out[key] === undefined) {
        out[key] = obj[key];
      }
    }
    if (obj.ticket && typeof obj.ticket === "object") {
      const ticket = obj.ticket as Record<string, unknown>;
      if (out.title === undefined) out.title = ticket.title;
      if (out.body === undefined && typeof ticket.body === "string") {
        out.body = ticket.body;
      }
      if (out.labels === undefined) out.labels = ticket.labels;
    }
    cur = obj.input;
    depth += 1;
  }

  if (previous.body && typeof previous.body === "object") {
    Object.assign(out, flattenApiBody(previous.body as Record<string, unknown>));
  }

  return out;
}

function flattenApiBody(body: Record<string, unknown>): Record<string, unknown> {
  return {
    ...body,
    issueNumber: body.number,
    issueUrl: body.html_url,
    issueTitle: body.title,
  };
}
