import type { AfterResponseMiddleware, BeforeRequestMiddleware, ZObject } from "zapier-platform-core";

/** Changed by the tests only. Zapier sees the constant. */
const API = process.env.POSTYARD_API_BASE ?? "https://api.postyard.dev";

/** A route of the API. IDs come from earlier steps, so one that would change the route is refused. */
export function route(z: ZObject, path: string, id?: unknown): string {
  if (!path.includes("{id}")) return API + path;
  const value = String(id ?? "").trim();
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)) {
    throw new z.errors.Error(`"${value.slice(0, 60)}" is not a Postyard ID. Choose an item from the list.`, "InvalidData", 400);
  }
  return API + path.replace("{id}", value);
}

/** The body of an error: `{ "error": { code, message, request_id } }`. */
interface ErrorEnvelope {
  error?: { code?: string; message?: string; request_id?: string };
}

const HINTS: Record<string, string> = {
  unauthenticated: "Your API key does not appear to be valid. Connect Postyard again with a current key.",
  missing_scope:
    'The API key lacks a permission. New Email needs a "Read, draft and webhooks" key. Sending needs a "Read, draft and send" key.',
  billing_required: "This needs an active subscription. Check the Plan page in Postyard.",
  not_found: "It does not exist, or the API key has no access to it.",
  idempotency_key_reused:
    "An email with this unique value was already sent with other content. Nothing was sent now. Map a value that is different for each run.",
};

export const authorize: BeforeRequestMiddleware = (request, _z, bundle) => {
  request.headers = { ...request.headers, Accept: "application/json" };
  const key = bundle?.authData?.api_key?.trim();
  if (key) request.headers.Authorization = `Bearer ${key}`;
  request.redirect = "manual";
  // 429 is handled below: waiting does not help against every one of them.
  (request as { throwForThrottlingEarly?: boolean }).throwForThrottlingEarly = false;
  return request;
};

export const checkResponse: AfterResponseMiddleware = (response, z) => {
  if (response.status >= 200 && response.status < 300) return response;

  let error: NonNullable<ErrorEnvelope["error"]> = {};
  try {
    error = (JSON.parse(response.content) as ErrorEnvelope).error ?? {};
  } catch {
    // Not the API's answer.
  }
  const code = error.code ?? `http_${response.status}`;
  const message = [
    HINTS[code] ?? error.message ?? `Postyard answered with HTTP ${response.status}.`,
    error.request_id ? `(${code}, request ${error.request_id})` : `(${code})`,
  ].join(" ");

  // Zapier repeats the step after a throttled error. A read is always safe to repeat, and a send
  // because it carries the same Idempotency-Key. Anything else may already have taken effect,
  // unless it was refused with 429.
  const { method, middlewareData } = response.request;
  const repeatable = method === "GET" || middlewareData?.idempotent === true;
  const wait =
    (response.status === 429 && code !== "limit_reached") ||
    (repeatable && response.status === 503 && code !== "not_configured") ||
    (repeatable && code === "idempotency_in_flight");
  if (wait) {
    const after = Number(response.getHeader("retry-after"));
    throw new z.errors.ThrottledError(message, Number.isFinite(after) && after > 0 ? after : 60);
  }
  throw new z.errors.Error(message, response.status === 401 ? "AuthenticationError" : code, response.status);
};
