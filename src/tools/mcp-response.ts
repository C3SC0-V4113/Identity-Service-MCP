const REDACTED = "[REDACTED]";
const SENSITIVE_KEY_PATTERN = /(token|secret|password|authorization|credential|api[-_]?key)/iu;
const LIST_KEYS = ["items", "data", "results", "users", "approvals"] as const;
const PAGINATION_KEYS = [
  "cursor",
  "nextCursor",
  "previousCursor",
  "limit",
  "total",
  "hasMore",
  "hasNextPage",
  "page",
  "pageSize",
  "offset",
] as const;

type JsonObject = Record<string, unknown>;

type ResponseOptions = {
  listToolName?: string;
  actionHints?: string[];
};

function isRecord(value: unknown): value is JsonObject {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function redact(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => redact(item));
  }

  if (isRecord(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [
        key,
        SENSITIVE_KEY_PATTERN.test(key) ? REDACTED : redact(entry),
      ]),
    );
  }

  return value;
}

function findListContainer(value: unknown): { key: string; items: unknown[]; container: JsonObject } | undefined {
  if (Array.isArray(value)) {
    return { key: "result", items: value, container: {} };
  }

  if (!isRecord(value)) {
    return undefined;
  }

  for (const key of LIST_KEYS) {
    const candidate = value[key];
    if (Array.isArray(candidate)) {
      return { key, items: candidate, container: value };
    }
  }

  const nestedResult = value.result;
  if (nestedResult !== value) {
    return findListContainer(nestedResult);
  }

  return undefined;
}

function pickPagination(container: JsonObject): JsonObject {
  const pagination: JsonObject = {};

  for (const key of PAGINATION_KEYS) {
    if (container[key] !== undefined) {
      pagination[key] = redact(container[key]);
    }
  }

  const nestedPagination = container.pagination;
  if (isRecord(nestedPagination)) {
    for (const key of PAGINATION_KEYS) {
      if (nestedPagination[key] !== undefined && pagination[key] === undefined) {
        pagination[key] = redact(nestedPagination[key]);
      }
    }
  }

  const pageInfo = container.pageInfo;
  if (isRecord(pageInfo)) {
    for (const key of PAGINATION_KEYS) {
      if (pageInfo[key] !== undefined && pagination[key] === undefined) {
        pagination[key] = redact(pageInfo[key]);
      }
    }
  }

  return pagination;
}

function createListMetadata(value: unknown, options: ResponseOptions): JsonObject | undefined {
  const list = findListContainer(value);
  if (!list) {
    return undefined;
  }

  const pagination = pickPagination(list.container);
  const actionHints = [...(options.actionHints ?? [])];
  if (options.listToolName && (pagination.nextCursor !== undefined || pagination.hasMore === true || pagination.hasNextPage === true)) {
    actionHints.push(`To continue pagination, call ${options.listToolName} again with the returned cursor/nextCursor when the Identity response provides one.`);
  }

  return {
    kind: "list",
    itemKey: list.key,
    itemCount: list.items.length,
    ...(Object.keys(pagination).length > 0 ? { pagination } : {}),
    ...(actionHints.length > 0 ? { actionHints } : {}),
  };
}

export function mcpJsonResponse(value: unknown, options: ResponseOptions = {}) {
  const redacted = redact(value);
  const structuredContent: JsonObject = isRecord(redacted) ? redacted : { result: redacted };
  const listMetadata = createListMetadata(value, options);

  if (listMetadata) {
    structuredContent.client = {
      ...(isRecord(structuredContent.client) ? structuredContent.client : {}),
      list: listMetadata,
    };
  }

  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(structuredContent, null, 2),
      },
    ],
    structuredContent,
  };
}

export function mcpErrorResponse(error: unknown) {
  return mcpJsonResponse({ ok: false, error: redact(error) });
}
