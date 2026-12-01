import { defineCreate, defineInputFields, type CreatePerform } from "zapier-platform-core";
import { route } from "../api.js";

const inputFields = defineInputFields([
  {
    key: "message_id",
    label: "Message",
    type: "string",
    required: true,
    dynamic: "message_list.id.label",
    helpText: "Map **Message ID** from New Email. The message stays unread.",
  },
]);

const perform = (async (z, bundle) => {
  const id = String(bundle.inputData.message_id).trim();
  await z.request({
    method: "POST",
    url: route(z, "/v1/messages/{id}/handled", id),
    body: { handled: true },
  });
  return { id, handled: true };
}) satisfies CreatePerform<typeof inputFields>;

export default defineCreate({
  key: "mark_handled",
  noun: "Message",
  display: {
    label: "Mark Handled",
    description: "Marks a message as processed without marking it as read.",
  },
  operation: {
    inputFields,
    perform,
    sample: { id: "0197d5c2-5a3f-7c1e-9d4b-2f6a8e0c1b35", handled: true },
    outputFields: [
      { key: "id", label: "Message ID" },
      { key: "handled", label: "Handled", type: "boolean" },
    ],
  },
});
