import { defineTrigger, type PollingTriggerPerform } from "zapier-platform-core";
import { getConversation, listConversations, newestInbound } from "../message.js";

const perform = (async (z) => {
  const conversations = await listConversations(z, { folder: "inbox", limit: 10 });
  const details = await Promise.all(conversations.map(({ id }) => getConversation(z, id)));
  return details.flatMap(({ messages }) => {
    const message = newestInbound(messages);
    return message ? [{ id: message.id, label: `${message.from ?? "Unknown sender"}: ${message.subject}` }] : [];
  });
}) satisfies PollingTriggerPerform;

/** Hidden: offers the newest received messages where a message is chosen. */
export default defineTrigger({
  key: "message_list",
  noun: "Message",
  display: {
    label: "List Messages",
    description: "Triggers when a message is received.",
    hidden: true,
  },
  operation: {
    type: "polling",
    perform,
    sample: { id: "0197d5c2-5a3f-7c1e-9d4b-2f6a8e0c1b35", label: "ada@example.org: Invoice 1042" },
  },
});
