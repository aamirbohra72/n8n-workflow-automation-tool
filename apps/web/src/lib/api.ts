import { getToken, clearSession } from "./auth";

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

export type AuthUser = {
  id: string;
  email: string;
  name: string | null;
};

export type WorkflowDto = {
  id: string;
  title: string;
  nodes: unknown[];
  edges: unknown[];
  userId: string;
  createdAt: string;
  updatedAt?: string;
};

export type WorkflowListItem = {
  id: string;
  title: string;
  userId: string;
  createdAt: string;
  updatedAt: string;
  nodeCount: number;
};

export type CredentialDto = {
  id: string;
  type: string;
  name?: string | null;
  userId: string;
  createdAt: string;
  data?: unknown;
};

export type ExecutionDto = {
  id: string;
  workflowId: string;
  startedAt: string;
  trigger: string;
  status: string;
  workflow?: { id: string; title: string } | null;
};

export type ExecutionStepDto = {
  id: string;
  executionId: string;
  stepId: number;
  nodeId: string;
  response: Record<string, unknown> | null;
  status: string;
  createdAt: string;
};

async function request<T>(
  path: string,
  init?: RequestInit,
  auth = true,
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init?.headers as Record<string, string> | undefined),
  };

  if (auth) {
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers,
  });

  if (res.status === 401 && auth) {
    clearSession();
    if (typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
      window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
    }
  }

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`${res.status} ${path}: ${body}`);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return (await res.json()) as T;
}

export function login(email: string, password: string) {
  return request<{ token: string; user: AuthUser }>(
    "/auth/login",
    { method: "POST", body: JSON.stringify({ email, password }) },
    false,
  );
}

export function register(email: string, password: string, name?: string) {
  return request<{ token: string; user: AuthUser }>(
    "/auth/register",
    { method: "POST", body: JSON.stringify({ email, password, name }) },
    false,
  );
}

export function me() {
  return request<{ user: AuthUser }>("/auth/me");
}

export function listCredentials() {
  return request<CredentialDto[]>("/credentials");
}

export function listWorkflows() {
  return request<WorkflowListItem[]>("/workflows");
}

export function createWorkflow(body: {
  title: string;
  nodes: unknown[];
  edges: unknown[];
}) {
  return request<WorkflowDto>("/workflows", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function updateWorkflow(
  id: string,
  body: { title?: string; nodes?: unknown[]; edges?: unknown[] },
) {
  return request<WorkflowDto>(`/workflows/${id}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export function deleteWorkflow(id: string) {
  return request<void>(`/workflows/${id}`, { method: "DELETE" });
}

export function getWorkflow(id: string) {
  return request<WorkflowDto>(`/workflows/${id}`);
}

export function getExecution(id: string) {
  return request<ExecutionDto>(`/executions/${id}`);
}

export function getExecutionSteps(id: string) {
  return request<ExecutionStepDto[]>(`/executions/${id}/steps`);
}

export function listExecutions(workflowId?: string) {
  const qs = workflowId
    ? `?workflowId=${encodeURIComponent(workflowId)}`
    : "";
  return request<ExecutionDto[]>(`/executions${qs}`);
}

export function rerunExecution(id: string) {
  return request<{
    executionId: string;
    status: string;
    workflowId: string;
    sourceExecutionId: string;
  }>(`/executions/${id}/rerun`, { method: "POST" });
}

export function triggerWebhook(
  workflowId: string,
  body: unknown = {},
) {
  return request<{
    executionId: string;
    status: string;
    workflowId: string;
  }>(
    `/webhook/${workflowId}`,
    {
      method: "POST",
      body: JSON.stringify(body),
    },
    false,
  );
}
