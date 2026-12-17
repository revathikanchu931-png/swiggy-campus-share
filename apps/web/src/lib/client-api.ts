export class ClientApiError extends Error {
  constructor(readonly code: string, message: string, readonly status: number, readonly details: unknown) { super(message); }
}

export async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, credentials: "same-origin", headers: { ...(init?.body ? { "content-type": "application/json" } : {}), ...(init?.headers ?? {}) } });
  } catch {
    throw new ClientApiError("OFFLINE", "Connection unavailable. Check your network and try again.", 0, null);
  }
  const body = await response.json() as { data?: T; error?: { code: string; message: string; details: unknown } };
  if (!response.ok || !body.data) {
    throw new ClientApiError(body.error?.code ?? "REQUEST_FAILED", body.error?.message ?? "Request could not be completed", response.status, body.error?.details ?? null);
  }
  return body.data;
}

