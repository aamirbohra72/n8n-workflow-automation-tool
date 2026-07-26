import type { Edge } from "@xyflow/react";
import type { WorkflowRfNode } from "@/components/workflow/WorkflowNode";

/**
 * Ecommerce support: Slack message → AI ticket → GitHub Issue → Slack confirm.
 *
 * Before going live:
 * 1. Replace YOUR_GITHUB_ORG / YOUR_REPO in the GitHub node URL
 * 2. Create credentials (type github_pat / slack_bot) with { "token": "..." }
 * 3. Select those credentials on the two HTTP nodes
 * 4. Save workflow, copy webhook URL into Slack Event Subscriptions
 */
export const SLACK_GITHUB_SUPPORT_TEMPLATE = {
  title: "Ecommerce: Slack → GitHub Issue",
  nodes: [
    {
      id: "slack_webhook",
      type: "workflow" as const,
      position: { x: 40, y: 200 },
      data: {
        label: "Slack message",
        nodeType: "webhook_trigger",
        config: {
          label: "Slack message",
          description: "Receives Slack Events API payloads",
        },
      },
    },
    {
      id: "ticket_agent",
      type: "workflow" as const,
      position: { x: 300, y: 200 },
      data: {
        label: "Refine ticket",
        nodeType: "ai_agent",
        config: {
          label: "Refine ticket",
          model: "mistral-small-latest",
          systemPrompt:
            "You are a support triage assistant for an ecommerce store. " +
            "Convert messy Slack messages into a clean GitHub issue. " +
            "Respond with ONLY valid JSON (no markdown) using keys: " +
            "title (string, <=80 chars), body (string, markdown), " +
            "labels (string array), priority (one of: low|medium|high|urgent).",
          prompt:
            "Slack user {{user}} wrote in channel {{channel}}:\n\n" +
            "{{text}}\n\n" +
            "Create a support ticket JSON object.",
        },
      },
    },
    {
      id: "create_github_issue",
      type: "workflow" as const,
      position: { x: 580, y: 200 },
      data: {
        label: "Create GitHub Issue",
        nodeType: "http_request",
        config: {
          label: "Create GitHub Issue",
          method: "POST",
          // ← edit org/repo, then attach a github_pat credential
          url: "https://api.github.com/repos/YOUR_GITHUB_ORG/YOUR_REPO/issues",
          headers: {
            Accept: "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
          },
          body: {
            title: "{{title}}",
            body: "{{body}}\n\n---\n_Source: Slack channel `{{channel}}` from user `{{user}}`_",
            labels: ["ecommerce-support"],
          },
        },
      },
    },
    {
      id: "slack_confirm",
      type: "workflow" as const,
      position: { x: 880, y: 200 },
      data: {
        label: "Confirm in Slack",
        nodeType: "http_request",
        config: {
          label: "Confirm in Slack",
          method: "POST",
          url: "https://slack.com/api/chat.postMessage",
          headers: {
            "Content-Type": "application/json",
          },
          body: {
            channel: "{{channel}}",
            text:
              "✅ Created GitHub issue #{{issueNumber}}: *{{issueTitle}}*\n{{issueUrl}}",
          },
        },
      },
    },
  ] satisfies WorkflowRfNode[],
  edges: [
    {
      id: "e_slack_ai",
      source: "slack_webhook",
      target: "ticket_agent",
      sourceHandle: "main",
      targetHandle: "main",
      animated: true,
      style: { stroke: "#6b7c93" },
    },
    {
      id: "e_ai_gh",
      source: "ticket_agent",
      target: "create_github_issue",
      sourceHandle: "main",
      targetHandle: "main",
      animated: true,
      style: { stroke: "#6b7c93" },
    },
    {
      id: "e_gh_slack",
      source: "create_github_issue",
      target: "slack_confirm",
      sourceHandle: "main",
      targetHandle: "main",
      animated: true,
      style: { stroke: "#6b7c93" },
    },
  ] satisfies Edge[],
};

export const WORKFLOW_TEMPLATES = [
  {
    id: "slack-github-support",
    name: "Slack → AI → GitHub → Slack",
    description:
      "Ecommerce support: Slack message becomes a GitHub issue with Slack confirmation",
    template: SLACK_GITHUB_SUPPORT_TEMPLATE,
  },
] as const;
