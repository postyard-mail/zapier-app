import {
  defineInputFields,
  defineTrigger,
  type WebhookTriggerPerform,
  type WebhookTriggerPerformList,
  type WebhookTriggerPerformSubscribe,
  type WebhookTriggerPerformUnsubscribe,
  type ZObject,
} from "zapier-platform-core";
import { route } from "../api.js";
import { emailOutput, getConversation, getMessage, listConversations, newestInbound } from "../message.js";
import { isValidDelivery } from "../signature.js";

const inputFields = defineInputFields([
  {
    key: "mailbox_ids",
    label: "Mailboxes",
    type: "string",
    list: true,
    required: false,
    dynamic: "mailbox_list.id.label",
    helpText: "Leave empty for every mailbox the API key can read.",
  },
  {
    key: "include_junk",
    label: "Include junk",
    type: "boolean",
    required: false,
    default: "false",
    helpText: "Also trigger for email in the Junk folder.",
  },
]);

/** What `POST /v1/webhooks` answers. The secret is shown only here, and Zapier keeps it for `perform`. */
interface CreatedWebhook {
  endpoint: { id: string };
  secret: string;
}

interface Subscription {
  id: string;
  secret?: string;
}

const mailboxIds = (input: { mailbox_ids?: unknown }): string[] =>
  [input.mailbox_ids].flat().flatMap((id) => (id ? [String(id)] : []));

const subscribe = (async (z, bundle) => {
  const ids = mailboxIds(bundle.inputData);
  const { data } = await z.request<CreatedWebhook>({
    method: "POST",
    url: route(z, "/v1/webhooks"),
    body: {
      url: bundle.targetUrl,
      description: "Zapier: New Email",
      event_types: ["message.received"],
      // Left out, the webhook gets what the API key may read.
      ...(ids.length > 0 ? { restriction: { type: "mailboxes", ids } } : {}),
    },
  });
  return { id: data.endpoint.id, secret: data.secret };
}) satisfies WebhookTriggerPerformSubscribe<typeof inputFields>;

const unsubscribe = (async (z, bundle) => {
  // Without a subscription there is nothing to delete, and turning the Zap off must not fail.
  const id = bundle.subscribeData?.id;
  if (!id) return { deleted: false };
  const response = await ignoreMissing(() =>
    z.request({ method: "DELETE", url: route(z, "/v1/webhooks/{id}", id) }),
  );
  return { deleted: response !== null };
}) satisfies WebhookTriggerPerformUnsubscribe<typeof inputFields>;

const perform = (async (z, bundle) => {
  const { content: rawBody = "", headers = {} } = bundle.rawRequest ?? {};
  // Zapier renames `webhook-id` to `Http-Webhook-Id`.
  const header = (name: string) =>
    Object.entries(headers).find(([key]) => key.toLowerCase().replace(/^http-/, "") === name)?.[1];
  const valid = isValidDelivery({
    secret: (bundle.subscribeData as Subscription | undefined)?.secret ?? "",
    id: header("webhook-id"),
    timestamp: header("webhook-timestamp"),
    signatures: header("webhook-signature"),
    rawBody,
    nowSeconds: Math.floor(Date.now() / 1000),
  });
  if (!valid) throw new z.errors.HaltedError("This delivery was not signed by Postyard, or it is too old.");

  // Parsed from the signed body, so what was verified is what is used.
  const event = JSON.parse(rawBody) as { type: string; data: { message_id?: string } };
  if (event.type !== "message.received") return [];

  // `null`: deleted, or moved out of the key's reach, since.
  const detail = await ignoreMissing(() => getMessage(z, event.data.message_id));
  if (!detail) return [];
  if (detail.message.folder === "junk" && !bundle.inputData.include_junk) return [];
  return [emailOutput(detail)];
}) satisfies WebhookTriggerPerform<typeof inputFields>;

/** The newest received messages, as samples in the editor. */
const performList = (async (z, bundle) => {
  const ids = mailboxIds(bundle.inputData);
  const pages = await Promise.all(
    (ids.length > 0 ? ids.slice(0, 5) : [undefined]).map((id) => newestEmails(z, id)),
  );
  return pages
    .flat()
    .sort((a, b) => b.received_at.localeCompare(a.received_at))
    .slice(0, 3);
}) satisfies WebhookTriggerPerformList<typeof inputFields>;

async function newestEmails(z: ZObject, mailboxId: string | undefined) {
  const conversations = await listConversations(z, {
    ...(mailboxId ? { mailbox_id: mailboxId } : {}),
    folder: "inbox",
    limit: 3,
  });
  const emails = await Promise.all(
    conversations.map(async ({ id }) => {
      const message = newestInbound((await getConversation(z, id)).messages);
      return message ? emailOutput(await getMessage(z, message.id)) : undefined;
    }),
  );
  return emails.filter((email) => email !== undefined);
}

/** `null` for 404. Other errors throw. */
async function ignoreMissing<T>(call: () => Promise<T>): Promise<T | null> {
  try {
    return await call();
  } catch (error) {
    if (isStatus(error, 404)) return null;
    throw error;
  }
}

/** Zapier's `AppError` carries its status in the message only. */
function isStatus(error: unknown, status: number): boolean {
  try {
    return (JSON.parse((error as Error).message) as { status?: number }).status === status;
  } catch {
    return false;
  }
}

export default defineTrigger({
  key: "new_email",
  noun: "Email",
  display: {
    label: "New Email",
    description: "Triggers when a new email is received.",
  },
  operation: {
    type: "hook",
    inputFields,
    performSubscribe: subscribe,
    performUnsubscribe: unsubscribe,
    perform,
    performList,
    sample: {
      id: "0197d5c2-5a3f-7c1e-9d4b-2f6a8e0c1b35",
      conversation_id: "0197d5c2-5a3f-7c1e-9d4b-2f6a8e0c1b36",
      mailbox_id: "0197d5c2-5a3f-7c1e-9d4b-2f6a8e0c1b37",
      from_email: "ada@example.org",
      from_name: "Ada Example",
      reply_to: "",
      to: "support@example.com",
      cc: "",
      subject: "Invoice 1042",
      preview: "Hello, could you send invoice 1042 again?",
      body_text: "Hello,\n\ncould you send invoice 1042 again?\n\nAda",
      body_text_is_preview: false,
      body_html: "",
      body_truncated: false,
      folder: "inbox",
      received_at: "2026-11-30T09:15:00Z",
      attachment_names: "order.pdf",
      attachment_count: 1,
      url: "https://app.postyard.dev/inbox?c=0197d5c2-5a3f-7c1e-9d4b-2f6a8e0c1b36",
    },
    outputFields: [
      { key: "id", label: "Message ID" },
      { key: "conversation_id", label: "Conversation ID" },
      { key: "mailbox_id", label: "Mailbox ID" },
      { key: "from_email", label: "From Email" },
      { key: "from_name", label: "From Name" },
      { key: "reply_to", label: "Reply-To" },
      { key: "to", label: "To" },
      { key: "cc", label: "Cc" },
      { key: "subject", label: "Subject" },
      { key: "preview", label: "Preview" },
      { key: "body_text", label: "Body" },
      { key: "body_text_is_preview", label: "Body Is Only the Preview", type: "boolean" },
      { key: "body_html", label: "Sender's HTML (Untrusted, Only Without a Text Body)" },
      { key: "body_truncated", label: "Body Was Cut", type: "boolean" },
      { key: "folder", label: "Folder" },
      { key: "received_at", label: "Received At", type: "datetime" },
      { key: "attachment_names", label: "Attachment Names" },
      { key: "attachment_count", label: "Attachment Count", type: "integer" },
      { key: "url", label: "Postyard URL" },
    ],
  },
});
