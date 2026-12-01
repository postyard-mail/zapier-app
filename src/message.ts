import type { ZObject } from "zapier-platform-core";
import { route } from "./api.js";

/** `MessageView` of the API, as far as it is used here. */
export interface Message {
  id: string;
  conversation_id: string;
  mailbox_id: string;
  direction: string;
  folder: string;
  from?: string | null;
  from_name?: string | null;
  to: string[];
  cc: string[];
  reply_to: string[];
  subject: string;
  preview: string;
  received_at: string;
  has_attachments: boolean;
}

/** `MessageDetail` of the API. */
export interface MessageDetail {
  message: Message;
  text?: string | null;
  text_is_preview?: boolean;
  html?: string | null;
  attachments: { name?: string | null; size: number; content_type: string }[];
}

export interface Conversation {
  id: string;
  mailbox_id: string;
  mailbox_address: string;
  subject: string;
  participants: string[];
  preview: string;
  last_message_at: string;
  message_count: number;
  unread: boolean;
  has_attachments: boolean;
}

/** So that a huge body cannot push a Zap over Zapier's limits. */
const MAX_BODY = 100_000;

export const conversationUrl = (id: string): string => `https://app.postyard.dev/inbox?c=${id}`;

/** What the New Email trigger returns, for a delivery and for the sample alike. */
export function emailOutput({ message, text, text_is_preview: isPreview, html, attachments }: MessageDetail) {
  // The sender's raw HTML is only worth its risk when there is no text to use.
  const rawHtml = isPreview || !text ? (html ?? "") : "";
  return {
    id: message.id,
    conversation_id: message.conversation_id,
    mailbox_id: message.mailbox_id,
    from_email: message.from ?? "",
    from_name: message.from_name ?? "",
    reply_to: message.reply_to.join(", "),
    to: message.to.join(", "),
    cc: message.cc.join(", "),
    subject: message.subject,
    preview: message.preview,
    body_text: (text ?? "").slice(0, MAX_BODY),
    body_text_is_preview: isPreview ?? false,
    body_html: rawHtml.slice(0, MAX_BODY),
    body_truncated: (text ?? "").length > MAX_BODY || rawHtml.length > MAX_BODY,
    folder: message.folder,
    received_at: message.received_at,
    attachment_names: attachments.flatMap(({ name }) => (name ? [name] : [])).join(", "),
    attachment_count: attachments.length,
    url: conversationUrl(message.conversation_id),
  };
}

export async function getMessage(z: ZObject, id: unknown): Promise<MessageDetail> {
  const response = await z.request<MessageDetail>({ url: route(z, "/v1/messages/{id}", id) });
  return response.data;
}

export async function getConversation(z: ZObject, id: string): Promise<{ conversation: Conversation; messages: Message[] }> {
  const response = await z.request<{ conversation: Conversation; messages: Message[] }>({
    url: route(z, "/v1/conversations/{id}", id),
  });
  return response.data;
}

export async function listConversations(
  z: ZObject,
  params: { mailbox_id?: string; folder: string; q?: string; include_handled?: boolean; limit: number },
): Promise<Conversation[]> {
  const response = await z.request<{ items: Conversation[] }>({
    url: route(z, "/v1/conversations"),
    params: Object.fromEntries(Object.entries(params).filter(([, value]) => value !== undefined && value !== "")),
  });
  return response.data.items;
}

/** The newest received message. `messages` are oldest first. */
export function newestInbound(messages: Message[]): Message | undefined {
  return messages.findLast(({ direction, folder }) => direction === "inbound" && folder !== "trash");
}
