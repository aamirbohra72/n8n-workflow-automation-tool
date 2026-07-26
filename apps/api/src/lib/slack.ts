/**
 * Slack Events API helpers for the workflow webhook.
 */

export function isSlackUrlVerification(
  body: unknown,
): body is { type: "url_verification"; challenge: string } {
  if (!body || typeof body !== "object") return false;
  const b = body as Record<string, unknown>;
  return b.type === "url_verification" && typeof b.challenge === "string";
}

/**
 * Skip bot echoes / edits so we don't loop (confirmation → new run → …).
 */
export function shouldIgnoreSlackEvent(body: unknown): boolean {
  if (!body || typeof body !== "object") return false;
  const b = body as Record<string, unknown>;
  if (b.type !== "event_callback") return false;

  const event = b.event;
  if (!event || typeof event !== "object") return true;

  const e = event as Record<string, unknown>;
  if (e.bot_id || e.subtype === "bot_message") return true;
  if (e.subtype === "message_changed" || e.subtype === "message_deleted") {
    return true;
  }
  // Only handle plain channel/IM messages for this MVP
  if (e.type !== "message") return true;

  return false;
}

/**
 * Flatten a Slack event_callback into fields the AI / HTTP nodes can use:
 * `text`, `channel`, `user`, etc.
 */
export function normalizeSlackWebhook(
  body: unknown,
): Record<string, unknown> {
  if (!body || typeof body !== "object") {
    return { raw: body, source: "webhook" };
  }

  const b = body as Record<string, unknown>;

  if (b.type === "event_callback" && b.event && typeof b.event === "object") {
    const event = b.event as Record<string, unknown>;
    return {
      source: "slack",
      text: typeof event.text === "string" ? event.text : "",
      channel: event.channel ?? null,
      user: event.user ?? null,
      ts: event.ts ?? null,
      team: b.team_id ?? null,
      eventType: event.type ?? null,
      event,
    };
  }

  return {
    ...b,
    source: typeof b.source === "string" ? b.source : "webhook",
  };
}
