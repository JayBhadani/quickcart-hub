"use client";

export type FieldError = { field: string; message: string };

export class ApiClientError extends Error {
  constructor(
    public status: number,
    message: string,
    public fields: FieldError[] = [],
  ) {
    super(message);
  }
}

/** Small fetch wrapper for the REST API: JSON in, JSON out, readable errors. */
export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(path, {
    method: options.method ?? (options.body ? "POST" : "GET"),
    headers: options.body ? { "Content-Type": "application/json" } : undefined,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const fields = Array.isArray(data.details) ? (data.details as FieldError[]) : [];
    throw new ApiClientError(res.status, data.error ?? `Request failed (${res.status})`, fields);
  }
  return data as T;
}

export function fieldErrors(err: unknown): Record<string, string> {
  if (!(err instanceof ApiClientError)) return {};
  // A field can fail several rules; show the first one (for an empty password that is the length rule).
  const out: Record<string, string> = {};
  for (const f of err.fields) if (!(f.field in out)) out[f.field] = f.message;
  return out;
}
