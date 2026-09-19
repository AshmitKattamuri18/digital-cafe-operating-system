const BASE_URL = import.meta.env.VITE_API_URL;

if (!BASE_URL) {
  throw new Error(
    'VITE_API_URL is not set. Create a .env file with VITE_API_URL=http://localhost:3000 (or your backend URL).',
  );
}

function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem('cafe-os:raw-auth/v1');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.token ?? null;
  } catch {
    return null;
  }
}

interface ApiError {
  status: number;
  statusText: string;
  message: string;
  data?: unknown;
}

function isApiError(value: unknown): value is ApiError {
  return (
    typeof value === 'object' &&
    value !== null &&
    'status' in value &&
    typeof (value as Record<string, unknown>).status === 'number'
  );
}

function makeApiError(status: number, statusText: string, message: string, data?: unknown): ApiError {
  return { status, statusText, message, data };
}

/** Parse the backend response, normalizing success and error shapes.
 *
 *  Backend success shape: { success: true, data?: ..., message?: ... }
 *  Backend error shape:   { success: false, message: ..., statusCode?: ... }
 *
 *  We also handle plain JSON errors (non-2xx) that may not follow the
 *  backend envelope. */
function parseBody<T>(res: Response): Promise<T> {
  return res.json().then((body) => {
    if (res.ok) {
      // Backend wraps payloads in { success: true, ... }.
      const b = body as { success: boolean; data?: T; message?: string; statusCode?: number };
      if (!b.success) {
        throw makeApiError(
          typeof b.statusCode === 'number' ? b.statusCode : res.status,
          res.statusText,
          typeof b.message === 'string' ? b.message : 'Request failed.',
          body,
        );
      }
      return (b.data as T) ?? (body as T);
    }
    // Non-2xx: try to extract a message from the backend envelope or fall back.
    const e = body as { message?: string; statusCode?: number };
    throw makeApiError(
      typeof e.statusCode === 'number' ? e.statusCode : res.status,
      res.statusText,
      typeof e.message === 'string' ? e.message : `HTTP ${res.status}: ${res.statusText}`,
      body,
    );
  });
}

function headersFor(json: boolean, extra?: Record<string, string>): Headers {
  const h = new Headers(extra);
  if (json) {
    h.set('Content-Type', 'application/json');
  }
  const token = getToken();
  if (token) {
    h.set('Authorization', `Bearer ${token}`);
  }
  return h;
}

/** GET request. Returns parsed JSON. Throws ApiError on non-2xx. */
export async function get<T = unknown>(
  path: string,
  query?: Record<string, string | number | boolean | undefined>,
  opts?: { json?: boolean; headers?: Record<string, string> },
): Promise<T> {
  const url = new URL(`${BASE_URL}${path}`);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined) {
        url.searchParams.set(k, String(v));
      }
    }
  }
  const res = await fetch(url.toString(), {
    method: 'GET',
    headers: headersFor(opts?.json !== false, opts?.headers),
  });
  return parseBody<T>(res);
}

/** POST request with JSON body. Returns parsed JSON. Throws ApiError on non-2xx. */
export async function post<T = unknown>(
  path: string,
  body: unknown,
  opts?: { headers?: Record<string, string> },
): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: headersFor(true, opts?.headers),
    body: JSON.stringify(body),
  });
  return parseBody<T>(res);
}

/** PATCH request with JSON body. Returns parsed JSON. Throws ApiError on non-2xx. */
export async function patch<T = unknown>(
  path: string,
  body: unknown,
  opts?: { headers?: Record<string, string> },
): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'PATCH',
    headers: headersFor(true, opts?.headers),
    body: JSON.stringify(body),
  });
  return parseBody<T>(res);
}

/** DELETE request. Returns parsed JSON (often the deleted resource or {}). Throws ApiError on non-2xx. */
export async function del<T = unknown>(
  path: string,
  opts?: { headers?: Record<string, string> },
): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'DELETE',
    headers: headersFor(false, opts?.headers),
  });
  return parseBody<T>(res);
}

export { makeApiError, isApiError, type ApiError };
export { getToken };

/** Perform a Socket.IO emit with acknowledgment.
 *  Wraps the `socket.emit(event, ...args, ack)` pattern so consumers can
 *  use it without a direct socket reference. Resolves with the ack payload
 *  or rejects on timeout / socket error. */
export async function emitWithAck(
  socket: import('socket.io-client').Socket,
  event: string,
  ...args: unknown[]
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, ack);
      reject(new Error(`Socket.IO ack timed out for event: ${event}`));
    }, 5000);
    const ack = (response: unknown) => {
      clearTimeout(timer);
      resolve(response);
    };
    try {
      socket.emit(event, ...args, ack);
    } catch (err) {
      clearTimeout(timer);
      reject(err);
    }
    socket.on(event, ack);
  });
}
