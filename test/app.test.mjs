import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { createRequire } from "node:module";
import { after, beforeEach, test } from "node:test";
import { CONVERSATION, JUNK, MAILBOX, MESSAGE, SECRET, startMock, WEBHOOK } from "./mock.mjs";

const mock = await startMock();
process.env.POSTYARD_API_BASE = mock.url;
const { default: zapier } = await import("zapier-platform-core");
const { default: App } = await import("../dist/index.js");
const run = zapier.createAppTester(App);
const { validateAppDefinition } = createRequire(createRequire(import.meta.url).resolve("zapier-platform-core"))("zapier-platform-schema");

const authData = { api_key: "py_live_test" };
const { new_email: newEmail, mailbox_list: mailboxList, message_list: messageList } = App.triggers;
const { create_draft: createDraft, create_reply_draft: createReplyDraft, mark_handled: markHandled, send_email: sendEmail } = App.creates;
const last = () => mock.requests.at(-1);

after(() => mock.close());
beforeEach(() => {
  mock.requests.length = 0;
  mock.next = undefined;
});

test("the definition is valid, and samples have the keys of real results", async () => {
  // Zapier's schema knows functions by this name.
  const definition = JSON.parse(JSON.stringify(App, (_key, value) => (typeof value === "function" ? "$func$2$f$" : value)));
  assert.deepEqual(validateAppDefinition(definition).errors, []);
  for (const group of [App.triggers, App.creates, App.searches]) {
    for (const { operation } of Object.values(group)) {
      for (const { key } of operation.outputFields ?? []) {
        assert.ok(key.split("[]")[0] in operation.sample, key);
      }
    }
  }
});

test("authentication reads GET /v1/me and labels the connection", async () => {
  const result = await run(App.authentication.test, { authData });
  assert.equal(mock.requests[0].path, "/v1/me");
  assert.equal(result.label, "support@example.com and 1 more (drafts, new email)");
  await assert.rejects(run(App.authentication.test, { authData: { api_key: "wrong" } }), /does not appear to be valid/);
});

test("New Email subscribes to the chosen mailboxes and unsubscribes", async () => {
  const subscription = await run(newEmail.operation.performSubscribe, {
    authData, targetUrl: "https://hooks.zapier.com/hooks/standard/1/a/", inputData: { mailbox_ids: [MAILBOX] },
  });
  assert.deepEqual(subscription, { id: WEBHOOK, secret: SECRET });
  assert.deepEqual(last().body, {
    url: "https://hooks.zapier.com/hooks/standard/1/a/", description: "Zapier: New Email",
    event_types: ["message.received"], restriction: { type: "mailboxes", ids: [MAILBOX] },
  });
  await run(newEmail.operation.performSubscribe, { authData, targetUrl: "https://hooks.zapier.com/x", inputData: { mailbox_ids: [""] } });
  assert.equal("restriction" in last().body, false);

  assert.deepEqual(await run(newEmail.operation.performUnsubscribe, { authData, subscribeData: subscription }), { deleted: true });
  // Already gone: turning the Zap off still works.
  mock.next = [404, "not_found"];
  assert.deepEqual(await run(newEmail.operation.performUnsubscribe, { authData, subscribeData: subscription }), { deleted: false });
  // No ID: nothing is requested.
  mock.requests.length = 0;
  assert.deepEqual(await run(newEmail.operation.performUnsubscribe, { authData, subscribeData: {} }), { deleted: false });
  assert.equal(mock.requests.length, 0);
});

function delivery({ messageId = MESSAGE, age = 0, secret = SECRET, body, signature } = {}) {
  const content = body ?? JSON.stringify({
    id: "evt_1", type: "message.received", created_at: "2026-11-30T09:15:00Z",
    data: { message_id: messageId, subject: "Zażółć" },
  });
  const timestamp = String(Math.floor(Date.now() / 1000) - age);
  const key = Buffer.from(secret.slice(6), "base64");
  const signed = createHmac("sha256", key).update(`evt_1.${timestamp}.${content}`).digest("base64");
  return {
    authData, inputData: {}, subscribeData: { id: WEBHOOK, secret: SECRET },
    rawRequest: {
      method: "POST", querystring: "", content,
      headers: {
        "Content-Type": "application/json", "Http-Webhook-Id": "evt_1", "Http-Webhook-Timestamp": timestamp,
        "Http-Webhook-Signature": signature?.(signed) ?? `v1,${signed}`,
      },
    },
    cleanedRequest: JSON.parse(content),
  };
}

test("New Email accepts a signed delivery and matches the editor's sample", async () => {
  const [email] = await run(newEmail.operation.perform, delivery());
  assert.equal(email.id, MESSAGE);
  assert.equal(email.body_text, "Hello");
  assert.equal(email.body_html, "");
  assert.deepEqual(Object.keys(email), Object.keys(newEmail.operation.sample));
  assert.deepEqual(await run(newEmail.operation.performList, { authData, inputData: { mailbox_ids: [MAILBOX] } }), [email]);
  // A rotated secret: one of several signatures matches.
  const rotated = delivery({ signature: (signed) => `v1,AAAA v1,${signed}` });
  assert.equal((await run(newEmail.operation.perform, rotated)).length, 1);
});

test("New Email refuses wrong, altered, stale and unsigned deliveries", async () => {
  const other = `whsec_${Buffer.from("another secret of 24 byte").toString("base64")}`;
  const altered = delivery();
  altered.rawRequest.content = altered.rawRequest.content.replace("Zażółć", "Other");
  const unsigned = delivery();
  delete unsigned.rawRequest.headers["Http-Webhook-Signature"];
  const noSecret = delivery({ secret: "whsec_" });
  noSecret.subscribeData = { id: WEBHOOK };
  for (const bundle of [delivery({ secret: other }), altered, delivery({ age: 1801 }), delivery({ age: -1801 }), unsigned, noSecret]) {
    await assert.rejects(run(newEmail.operation.perform, bundle), { name: "HaltedError" });
  }
  assert.equal(mock.requests.length, 0);
  // What Zapier may hold it back for.
  assert.equal((await run(newEmail.operation.perform, delivery({ age: 1700 }))).length, 1);
});

test("New Email skips junk unless asked, deleted mail and other events", async () => {
  assert.deepEqual(await run(newEmail.operation.perform, delivery({ messageId: JUNK })), []);
  const [junk] = await run(newEmail.operation.perform, { ...delivery({ messageId: JUNK }), inputData: { include_junk: true } });
  assert.equal(junk.body_html, "<p>Buy</p>");
  mock.next = [404, "not_found"];
  assert.deepEqual(await run(newEmail.operation.perform, delivery()), []);
  const body = JSON.stringify({ id: "evt_1", type: "webhook.test", data: {} });
  assert.deepEqual(await run(newEmail.operation.perform, delivery({ body })), []);
  mock.next = [503, "unavailable"];
  await assert.rejects(run(newEmail.operation.perform, delivery()), { name: "ThrottledError" });
});

test("drafts, replies and mark handled send the API's fields", async () => {
  const inputData = { mailbox_id: MAILBOX, to: ["ada@example.org, bob@example.org"], subject: "Hi", text: "Hello", html: " " };
  const draft = await run(createDraft.operation.perform, { authData, inputData });
  assert.deepEqual(last().body, { to: ["ada@example.org", "bob@example.org"], cc: [], bcc: [], subject: "Hi", text: "Hello" });
  assert.deepEqual(Object.keys(draft), Object.keys(createDraft.operation.sample));

  await run(createReplyDraft.operation.perform, { authData, inputData: { message_id: MESSAGE, text: "Thanks", html: "<p>Thanks</p>" } });
  assert.deepEqual(last().body, { text: "Thanks", html: "<p>Thanks</p>", reply_all: false });

  assert.deepEqual(await run(markHandled.operation.perform, { authData, inputData: { message_id: MESSAGE } }), { id: MESSAGE, handled: true });
  assert.deepEqual(last().body, { handled: true });
  // A mapped value must not change the route.
  await assert.rejects(run(markHandled.operation.perform, { authData, inputData: { message_id: "../me" } }), /not a Postyard ID/);
  await assert.rejects(run(createDraft.operation.perform, { authData, inputData: { ...inputData, mailbox_id: undefined } }), /not a Postyard ID/);
});

test("Send Email sends once for each run", async () => {
  const send = (extra, meta = {}) =>
    run(sendEmail.operation.perform, {
      authData, meta,
      inputData: { mailbox_id: MAILBOX, to: ["ada@example.org"], subject: "Hi", text: "Hello", unique_value: "run-1", ...extra },
    });
  const first = await send();
  assert.match(last().headers["idempotency-key"], /^zapier-[0-9a-f]{64}$/);
  assert.equal((await send()).id, first.id, "a replay returns the first send");
  assert.notEqual((await send({ unique_value: "run-2" })).id, first.id);
  assert.notEqual((await send({ to: ["bob@example.org"] })).id, first.id, "another step of the same run");
  await assert.rejects(send({ text: "Changed" }), /already sent with other content/);
  assert.notEqual((await send({}, { isLoadingSample: true })).id, first.id, "a test in the editor");
  await assert.rejects(send({ unique_value: " " }), /is empty/);
  mock.next = [503, "unavailable"];
  await assert.rejects(send(), { name: "ThrottledError" });
  mock.next = [409, "idempotency_in_flight"];
  await assert.rejects(send(), { name: "ThrottledError" });
  mock.next = [502, "upstream_error"];
  await assert.rejects(send(), { name: "AppError" });
});

test("what Zapier may repeat", async () => {
  const draft = () => run(createDraft.operation.perform, { authData, inputData: { mailbox_id: MAILBOX, to: [], subject: "", text: "x" } });
  mock.next = [429, "rate_limited"];
  await assert.rejects(draft(), { name: "ThrottledError" });
  mock.next = [429, "limit_reached"];
  await assert.rejects(draft(), { name: "AppError", message: /limit_reached message/ });
  mock.next = [503, "unavailable"];
  await assert.rejects(draft(), { name: "AppError" }, "the draft may exist already");
  mock.next = [403, "missing_scope"];
  await assert.rejects(draft(), /lacks a permission/);
});

test("searches and dropdowns", async () => {
  const [found] = await run(App.searches.find_conversation.operation.perform, {
    authData, inputData: { query: "ada@example.org", mailbox_id: "", folder: "" },
  });
  assert.deepEqual(mock.requests[0].query, { folder: "inbox", q: "ada@example.org", include_handled: "false", limit: "1" });
  assert.equal(found.id, CONVERSATION);
  await run(App.searches.find_conversation.operation.perform, { authData, inputData: { query: "ada", include_handled: true } });
  assert.equal(mock.requests.find(({ query }) => query.q === "ada").query.include_handled, "true");
  assert.equal(found.newest_received_message_id, MESSAGE);
  assert.deepEqual(Object.keys(found), Object.keys(App.searches.find_conversation.operation.sample));

  assert.deepEqual((await run(mailboxList.operation.perform, { authData })).map(({ label }) => label), [
    "Support (support@example.com)", "old@example.com - suspended",
  ]);
  assert.deepEqual(await run(messageList.operation.perform, { authData }), [{ id: MESSAGE, label: "ada@example.org: Invoice 1042" }]);
});
