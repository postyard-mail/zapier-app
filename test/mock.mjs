import { createServer } from "node:http";

export const SECRET = "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw";
export const MAILBOX = "0197d5c2-0000-7000-8000-000000000001";
export const CONVERSATION = "0197d5c2-0000-7000-8000-000000000002";
export const MESSAGE = "0197d5c2-0000-7000-8000-000000000003";
export const JUNK = "0197d5c2-0000-7000-8000-000000000004";
export const WEBHOOK = "0197d5c2-0000-7000-8000-000000000005";

const message = (id, folder) => ({
  id, conversation_id: CONVERSATION, mailbox_id: MAILBOX, direction: "inbound", folder,
  from: "ada@example.org", from_name: "Ada", to: ["support@example.com"], cc: [], bcc: [], reply_to: [],
  subject: "Invoice 1042", preview: "Hello", received_at: "2026-11-30T09:15:00Z", is_read: false,
  is_handled: false, has_attachments: true, attachment_count: 1,
});
const conversation = {
  id: CONVERSATION, mailbox_id: MAILBOX, mailbox_address: "support@example.com", subject: "Invoice 1042",
  participants: ["ada@example.org"], preview: "Hello", last_message_at: "2026-11-30T09:15:00Z",
  message_count: 1, unread: true, has_attachments: true, attachment_count: 1,
};
const fail = (status, code, headers = {}) =>
  [status, { error: { code, message: `${code} message`, request_id: "req_1" } }, headers];

/** A mock of the API's routes the app uses. `next` overrides the answer to the next request. */
export async function startMock() {
  const mock = { requests: [], sends: new Map(), next: undefined };
  const routes = {
    "GET /v1/me": () => [200, { organization_id: "0197d5c2-0000-7000-8000-00000000000a", scopes: ["mail.read", "mail.draft", "webhooks.manage"] }],
    "GET /v1/mailboxes": () => [200, { data: [
      { id: MAILBOX, address: "support@example.com", display_name: "Support", status: "active" },
      { id: JUNK, address: "old@example.com", display_name: "", status: "suspended" },
    ] }],
    "GET /v1/conversations": () => [200, { items: [conversation], next_cursor: null }],
    [`GET /v1/conversations/${CONVERSATION}`]: () => [200, { conversation, messages: [
      message(MESSAGE, "inbox"),
      { ...message("0197d5c2-0000-7000-8000-000000000006", "drafts"), direction: "draft" },
    ] }],
    [`GET /v1/messages/${MESSAGE}`]: () => [200, {
      message: message(MESSAGE, "inbox"), text: "Hello", text_is_preview: false, html: "<p>Hello</p>",
      attachments: [{ id: "b1", name: "order.pdf", content_type: "application/pdf", size: 10 }],
    }],
    [`GET /v1/messages/${JUNK}`]: () => [200, { message: message(JUNK, "junk"), text: null, html: "<p>Buy</p>", attachments: [] }],
    "POST /v1/webhooks": ({ body }) => [201, { endpoint: { id: WEBHOOK, url: body.url, event_types: body.event_types }, secret: SECRET }],
    [`DELETE /v1/webhooks/${WEBHOOK}`]: () => [204],
    [`POST /v1/mailboxes/${MAILBOX}/drafts`]: ({ body }) => [201, { ...message(MESSAGE, "drafts"), direction: "draft", from: "support@example.com", ...body }],
    [`POST /v1/messages/${MESSAGE}/reply-drafts`]: () => [201, { ...message(MESSAGE, "drafts"), direction: "draft" }],
    [`POST /v1/messages/${MESSAGE}/handled`]: () => [204],
    [`POST /v1/mailboxes/${MAILBOX}/messages`]: ({ body, raw, headers }) => {
      const key = headers["idempotency-key"];
      const earlier = mock.sends.get(key);
      if (earlier) return earlier.raw === raw ? [200, earlier.send] : fail(409, "idempotency_key_reused");
      const send = {
        id: crypto.randomUUID(), mailbox_id: MAILBOX, message_id_header: "<1@example.com>", subject: body.subject,
        created_at: "2026-11-30T09:16:00Z", recipients: body.to.map((address) => ({ address, status: "queued" })),
      };
      mock.sends.set(key, { raw, send });
      return [200, send];
    },
  };
  const server = createServer((request, response) => {
    let raw = "";
    request.on("data", (chunk) => (raw += chunk));
    request.on("end", () => {
      const url = new URL(request.url, "http://mock");
      const seen = {
        method: request.method, path: url.pathname, query: Object.fromEntries(url.searchParams), headers: request.headers,
        raw, body: raw ? JSON.parse(raw) : undefined,
      };
      mock.requests.push(seen);
      const answer = mock.next;
      mock.next = undefined;
      const handler = routes[`${seen.method} ${seen.path}`];
      const [status, body, headers = {}] = answer
        ? fail(...answer)
        : seen.headers.authorization !== "Bearer py_live_test"
          ? fail(401, "unauthenticated")
          : handler ? handler(seen) : fail(404, "not_found");
      response.writeHead(status, { "content-type": "application/json", ...headers });
      response.end(body === undefined ? undefined : JSON.stringify(body));
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  mock.url = `http://127.0.0.1:${server.address().port}`;
  mock.close = () => server.close();
  return mock;
}
