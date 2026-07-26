export type NodeKind =
  | "webhook_trigger"
  | "schedule_trigger"
  | "http_request"
  | "condition"
  | "ai_agent"
  | "vector_memory";

export type PaletteItem = {
  type: NodeKind;
  label: string;
  description: string;
  accent: string;
  defaultData: Record<string, unknown>;
};

export const NODE_PALETTE: PaletteItem[] = [
  {
    type: "webhook_trigger",
    label: "Webhook",
    description: "Starts the workflow on HTTP POST",
    accent: "#ea4b71",
    defaultData: { label: "Webhook" },
  },
  {
    type: "schedule_trigger",
    label: "Schedule",
    description: "Cron / interval trigger",
    accent: "#f0a202",
    defaultData: {
      label: "Schedule",
      cron: "*/5 * * * *",
      timezone: "UTC",
      enabled: true,
    },
  },
  {
    type: "http_request",
    label: "HTTP Request",
    description: "Call an external API",
    accent: "#ff6d5a",
    defaultData: {
      label: "HTTP Request",
      method: "GET",
      url: "https://jsonplaceholder.typicode.com/todos/1",
      headers: {},
    },
  },
  {
    type: "condition",
    label: "Condition",
    description: "True / false branch",
    accent: "#5b8def",
    defaultData: {
      label: "Condition",
      field: "",
      operator: "equals",
      compareValue: "",
    },
  },
  {
    type: "ai_agent",
    label: "AI Agent",
    description: "Mistral chat + tools",
    accent: "#7c5cfc",
    defaultData: {
      label: "AI Agent",
      prompt: "{{json}}",
      systemPrompt: "You are a helpful workflow agent.",
      model: "mistral-small-latest",
    },
  },
  {
    type: "vector_memory",
    label: "Vector Memory",
    description: "Embed + pgvector RAG",
    accent: "#20b2aa",
    defaultData: {
      label: "Vector Memory",
      operation: "store_and_query",
      collection: "default",
      text: "The n8n-clone engine uses BullMQ queues and Neon pgvector for RAG.",
      topK: 5,
    },
  },
];

export function getPaletteItem(type: string): PaletteItem | undefined {
  return NODE_PALETTE.find((item) => item.type === type);
}
