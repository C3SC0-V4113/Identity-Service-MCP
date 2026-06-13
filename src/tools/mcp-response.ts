const REDACTED = "[REDACTED]";
const SENSITIVE_KEY_PATTERN = /(token|secret|password|authorization|credential|api[-_]?key)/iu;

function redact(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => redact(item));
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [
        key,
        SENSITIVE_KEY_PATTERN.test(key) ? REDACTED : redact(entry),
      ]),
    );
  }

  return value;
}

export function mcpJsonResponse(value: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(redact(value), null, 2),
      },
    ],
  };
}

export function mcpErrorResponse(error: unknown) {
  return mcpJsonResponse({ ok: false, error: redact(error) });
}