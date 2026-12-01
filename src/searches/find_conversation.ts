import { defineInputFields, defineSearch, type SearchPerform } from "zapier-platform-core";
import { conversationUrl, getConversation, listConversations, newestInbound } from "../message.js";

const inputFields = defineInputFields([
  {
    key: "query",
    label: "Search for",
    type: "string",
    required: true,
    helpText:
      "Up to 8 words, such as an email address. All of them must be in one message's subject, sender, recipients or first lines. The rest of the body is not searched.",
  },
  {
    key: "mailbox_id",
    label: "Mailbox",
    type: "string",
    required: false,
    dynamic: "mailbox_list.id.label",
    helpText: "Leave empty to search every mailbox the API key can read.",
  },
  {
    key: "folder",
    label: "Folder",
    type: "string",
    required: false,
    default: "inbox",
    choices: { inbox: "Inbox", sent: "Sent", drafts: "Drafts", junk: "Junk", all: "All, junk included" },
  },
  {
    key: "include_handled",
    label: "Include handled",
    type: "boolean",
    required: false,
    default: "false",
    helpText: "Also find conversations whose received emails are all marked as handled.",
  },
]);

const perform = (async (z, bundle) => {
  const { query, mailbox_id: mailboxId, folder, include_handled: includeHandled } = bundle.inputData;
  const [found] = await listConversations(z, {
    ...(mailboxId ? { mailbox_id: mailboxId } : {}),
    folder: folder || "inbox",
    q: query,
    include_handled: includeHandled ?? false,
    limit: 1,
  });
  if (!found) return [];
  const { conversation, messages } = await getConversation(z, found.id);
  const newest = newestInbound(messages);
  return [
    {
      id: conversation.id,
      mailbox_id: conversation.mailbox_id,
      mailbox_address: conversation.mailbox_address,
      subject: conversation.subject,
      participants: conversation.participants.join(", "),
      preview: conversation.preview,
      last_message_at: conversation.last_message_at,
      message_count: conversation.message_count,
      unread: conversation.unread,
      has_attachments: conversation.has_attachments,
      newest_received_message_id: newest?.id ?? "",
      newest_received_from: newest?.from ?? "",
      url: conversationUrl(conversation.id),
    },
  ];
}) satisfies SearchPerform<typeof inputFields>;

export default defineSearch({
  key: "find_conversation",
  noun: "Conversation",
  display: {
    label: "Find Conversation",
    description: "Finds the newest conversation that matches.",
  },
  operation: {
    inputFields,
    perform,
    sample: {
      id: "0197d5c2-5a3f-7c1e-9d4b-2f6a8e0c1b36",
      mailbox_id: "0197d5c2-5a3f-7c1e-9d4b-2f6a8e0c1b37",
      mailbox_address: "support@example.com",
      subject: "Invoice 1042",
      participants: "ada@example.org",
      preview: "Hello, could you send invoice 1042 again?",
      last_message_at: "2026-11-30T09:15:00Z",
      message_count: 2,
      unread: true,
      has_attachments: false,
      newest_received_message_id: "0197d5c2-5a3f-7c1e-9d4b-2f6a8e0c1b35",
      newest_received_from: "ada@example.org",
      url: "https://app.postyard.dev/inbox?c=0197d5c2-5a3f-7c1e-9d4b-2f6a8e0c1b36",
    },
    outputFields: [
      { key: "id", label: "Conversation ID" },
      { key: "mailbox_id", label: "Mailbox ID" },
      { key: "mailbox_address", label: "Mailbox Address" },
      { key: "subject", label: "Subject" },
      { key: "participants", label: "Participants" },
      { key: "preview", label: "Preview" },
      { key: "last_message_at", label: "Last Message At", type: "datetime" },
      { key: "message_count", label: "Message Count", type: "integer" },
      { key: "unread", label: "Unread", type: "boolean" },
      { key: "has_attachments", label: "Has Attachments", type: "boolean" },
      { key: "newest_received_message_id", label: "Newest Received Message ID" },
      { key: "newest_received_from", label: "Newest Received From" },
      { key: "url", label: "Postyard URL" },
    ],
  },
});
