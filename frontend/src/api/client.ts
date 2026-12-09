// A typed fetch wrapper. Error replies become ApiError with the server's plain message.

export interface FieldError {
  field: string;
  message: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly field: string | null;
  readonly errors: FieldError[];

  constructor(status: number, message: string, field: string | null = null, errors: FieldError[] = []) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.field = field;
    this.errors = errors;
  }
}

export const UNREACHABLE =
  "Can't reach Accountable's server. Check that it's still running in the terminal, then try again.";

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let reply: Response;
  try {
    reply = await fetch(path, {
      method,
      headers: body === undefined ? { Accept: "application/json" } : { "Content-Type": "application/json", Accept: "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, UNREACHABLE);
  }
  if (reply.status === 204) return undefined as T;
  let data: unknown = null;
  const text = await reply.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!reply.ok) {
    const payload = (data ?? {}) as { detail?: unknown; field?: string; errors?: FieldError[] };
    let message = typeof payload.detail === "string" ? payload.detail : "";
    if (!message) {
      // The dev server's proxy answers 5xx with no body when the backend is down.
      if (reply.status >= 502 || (reply.status === 500 && !text)) message = UNREACHABLE;
      else if (reply.status >= 500) message = "Something went wrong on the server, and the change wasn't saved. Try again.";
      else message = "That didn't work. Check the details and try again.";
    }
    throw new ApiError(reply.status, message, payload.field ?? null, payload.errors ?? []);
  }
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T>(path: string, body?: unknown) => request<T>("POST", path, body ?? {}),
  patch: <T>(path: string, body: unknown) => request<T>("PATCH", path, body),
  delete: (path: string) => request<void>("DELETE", path),
};

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return "Something went wrong. Try again.";
}
