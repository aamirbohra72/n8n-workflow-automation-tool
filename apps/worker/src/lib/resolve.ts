/**
 * Resolve `{{path.to.value}}` templates against a context object.
 * Also supports `$json.path` style references inside strings.
 */
export function getByPath(obj: unknown, path: string): unknown {
  if (!path) return obj;
  const cleaned = path.replace(/^\$json\.?/, "").replace(/^json\.?/, "");
  if (!cleaned) return obj;

  return cleaned.split(".").reduce<unknown>((acc, key) => {
    if (acc === null || acc === undefined) return undefined;
    if (typeof acc !== "object") return undefined;
    return (acc as Record<string, unknown>)[key];
  }, obj);
}

export function resolveTemplates(
  value: unknown,
  context: Record<string, unknown>,
): unknown {
  if (typeof value === "string") {
    const full = value.match(/^\{\{\s*(.+?)\s*\}\}$/);
    if (full) {
      return getByPath(context, full[1]!);
    }
    return value.replace(/\{\{\s*(.+?)\s*\}\}/g, (_, path: string) => {
      const resolved = getByPath(context, path);
      if (resolved === undefined || resolved === null) return "";
      return typeof resolved === "string" ? resolved : JSON.stringify(resolved);
    });
  }

  if (Array.isArray(value)) {
    return value.map((item) => resolveTemplates(item, context));
  }

  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = resolveTemplates(v, context);
    }
    return out;
  }

  return value;
}
