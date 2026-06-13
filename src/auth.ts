const encoder = new TextEncoder();

function extractBearerToken(headerValue: string | null): string | null {
  if (!headerValue) {
    return null;
  }

  const [scheme, token, ...extra] = headerValue.trim().split(/\s+/u);
  if (scheme?.toLowerCase() !== "bearer" || !token || extra.length > 0) {
    return null;
  }

  return token;
}

async function sha256(value: string): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return new Uint8Array(digest);
}

async function timingSafeStringEqual(left: string, right: string): Promise<boolean> {
  const [leftHash, rightHash] = await Promise.all([sha256(left), sha256(right)]);

  let diff = leftHash.length ^ rightHash.length;
  const length = Math.max(leftHash.length, rightHash.length);
  for (let index = 0; index < length; index += 1) {
    diff |= (leftHash[index] ?? 0) ^ (rightHash[index] ?? 0);
  }

  return diff === 0;
}

export async function isAuthorized(request: Request, expectedToken: string): Promise<boolean> {
  const providedToken = extractBearerToken(request.headers.get("authorization"));
  if (!providedToken || !expectedToken) {
    return false;
  }

  return timingSafeStringEqual(providedToken, expectedToken);
}

export function unauthorizedResponse(): Response {
  return Response.json(
    { error: "unauthorized", message: "Missing or invalid bearer token." },
    { status: 401, headers: { "www-authenticate": 'Bearer realm="identity-admin-mcp"' } },
  );
}