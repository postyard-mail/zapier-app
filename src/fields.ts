import { defineInputField } from "zapier-platform-core";
import { conversationUrl } from "./message.js";

export const mailbox = defineInputField({
  key: "mailbox_id",
  label: "Mailbox",
  type: "string",
  required: true,
  dynamic: "mailbox_list.id.label",
});

export const bodyText = defineInputField({
  key: "text",
  label: "Body",
  type: "text",
  required: true,
  helpText: "Plain text.",
});

export const bodyHtml = defineInputField({
  key: "html",
  label: "HTML body",
  type: "text",
  required: false,
  helpText:
    "Simple formatting only: paragraphs, emphasis, lists, quotes, headings and links. It is sent together with **Body**, which mail apps without HTML show.",
});

const recipients = (key: "to" | "cc" | "bcc", label: string, required: boolean) =>
  defineInputField({
    key,
    label,
    type: "string",
    list: true,
    required,
    helpText: "Email addresses without names, such as ada@example.com.",
  });

export const to = recipients("to", "To", true);
export const cc = recipients("cc", "Cc", false);
export const bcc = recipients("bcc", "Bcc", false);

export const subject = defineInputField({ key: "subject", label: "Subject", type: "string", required: true });

/** The API takes plain addresses, so commas, semicolons and spaces can only separate them. */
export function addresses(value: unknown): string[] {
  return [value]
    .flat()
    .flatMap((entry) => String(entry ?? "").split(/[\s,;]+/))
    .filter(Boolean);
}

/** `DraftInput` of the API. */
export function draftBody(input: Record<string, unknown>) {
  return {
    to: addresses(input.to),
    cc: addresses(input.cc),
    bcc: addresses(input.bcc),
    subject: String(input.subject ?? ""),
    ...content(input),
  };
}

export function content(input: Record<string, unknown>): { text: string; html?: string } {
  const html = String(input.html ?? "");
  return { text: String(input.text ?? ""), ...(html.trim() ? { html } : {}) };
}

/** The draft the API returns (`MessageView`). */
export interface Draft {
  id: string;
  conversation_id: string;
  mailbox_id: string;
  from?: string | null;
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  preview: string;
}

export const draftOutput = (draft: Draft) => ({
  id: draft.id,
  conversation_id: draft.conversation_id,
  mailbox_id: draft.mailbox_id,
  from_email: draft.from ?? "",
  to: draft.to.join(", "),
  cc: draft.cc.join(", "),
  bcc: draft.bcc.join(", "),
  subject: draft.subject,
  preview: draft.preview,
  url: conversationUrl(draft.conversation_id),
});

export const draftSample = draftOutput({
  id: "0197d5c2-5a3f-7c1e-9d4b-2f6a8e0c1b35",
  conversation_id: "0197d5c2-5a3f-7c1e-9d4b-2f6a8e0c1b36",
  mailbox_id: "0197d5c2-5a3f-7c1e-9d4b-2f6a8e0c1b37",
  from: "support@example.com",
  to: ["ada@example.org"],
  cc: [],
  bcc: [],
  subject: "Re: Invoice 1042",
  preview: "Thanks, we are looking into it.",
});

export const draftOutputFields = [
  { key: "id", label: "Draft ID" },
  { key: "conversation_id", label: "Conversation ID" },
  { key: "mailbox_id", label: "Mailbox ID" },
  { key: "from_email", label: "From Email" },
  { key: "to", label: "To" },
  { key: "cc", label: "Cc" },
  { key: "bcc", label: "Bcc" },
  { key: "subject", label: "Subject" },
  { key: "preview", label: "Preview" },
  { key: "url", label: "Postyard URL" },
] as const;
