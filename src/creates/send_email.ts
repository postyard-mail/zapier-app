import { defineCreate, defineInputFields, type CreatePerform } from "zapier-platform-core";
import { route } from "../api.js";
import { bcc, bodyHtml, bodyText, cc, draftBody, mailbox, subject, to } from "../fields.js";
import { idempotencyKey } from "../idempotency.js";

const inputFields = defineInputFields([
  mailbox,
  to,
  subject,
  bodyText,
  {
    key: "unique_value",
    label: "Unique value of this run",
    type: "string",
    required: true,
    helpText:
      "Map a value from the trigger that is different each time, such as its ID. When Zapier replays the run, Postyard does not send the email again. Two runs with the same value, recipients and subject send one email.",
  },
  bodyHtml,
  cc,
  bcc,
]);

/** `SendView` of the API. */
interface Send {
  id: string;
  mailbox_id: string;
  message_id_header: string;
  subject: string;
  created_at: string;
  recipients: { address: string; status: string }[];
}

const perform = (async (z, bundle) => {
  const uniqueValue = String(bundle.inputData.unique_value ?? "").trim();
  if (!uniqueValue) {
    throw new z.errors.Error('"Unique value of this run" is empty. Map a value that every run has.', "InvalidData", 400);
  }
  const body = draftBody(bundle.inputData);
  const { data } = await z.request<Send>({
    method: "POST",
    url: route(z, "/v1/mailboxes/{id}/messages", bundle.inputData.mailbox_id),
    headers: {
      "Idempotency-Key": idempotencyKey(
        uniqueValue,
        bundle.inputData.mailbox_id,
        body,
        bundle.meta?.isLoadingSample ?? false,
      ),
    },
    body,
    middlewareData: { idempotent: true },
  });
  return {
    id: data.id,
    mailbox_id: data.mailbox_id,
    message_id_header: data.message_id_header,
    subject: data.subject,
    created_at: data.created_at,
    recipients: data.recipients,
  };
}) satisfies CreatePerform<typeof inputFields>;

export default defineCreate({
  key: "send_email",
  noun: "Email",
  display: {
    label: "Send Email",
    description: "Sends a new email at once. Needs an API key that may send.",
  },
  operation: {
    inputFields,
    perform,
    sample: {
      id: "0197d5c2-5a3f-7c1e-9d4b-2f6a8e0c1b38",
      mailbox_id: "0197d5c2-5a3f-7c1e-9d4b-2f6a8e0c1b37",
      message_id_header: "<0197d5c2@example.com>",
      subject: "Invoice 1042",
      created_at: "2026-11-30T09:16:00Z",
      recipients: [{ address: "ada@example.org", status: "queued" }],
    },
    outputFields: [
      { key: "id", label: "Send ID" },
      { key: "mailbox_id", label: "Mailbox ID" },
      { key: "message_id_header", label: "Message-ID Header" },
      { key: "subject", label: "Subject" },
      { key: "created_at", label: "Created At", type: "datetime" },
      { key: "recipients[]address", label: "Recipient Email" },
      { key: "recipients[]status", label: "Recipient Status" },
    ],
  },
});
