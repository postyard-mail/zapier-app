import { defineCreate, defineInputFields, type CreatePerform } from "zapier-platform-core";
import { route } from "../api.js";
import { bodyHtml, bodyText, content, draftOutput, draftOutputFields, draftSample, type Draft } from "../fields.js";

const inputFields = defineInputFields([
  {
    key: "message_id",
    label: "Message",
    type: "string",
    required: true,
    dynamic: "message_list.id.label",
    helpText: "The message to answer. Map **Message ID** from New Email, or **Newest Received Message ID** from Find Conversation.",
  },
  bodyText,
  bodyHtml,
  {
    key: "reply_all",
    label: "Reply to all",
    type: "boolean",
    required: false,
    default: "false",
    helpText: "Also address everyone else on the message.",
  },
]);

const perform = (async (z, bundle) => {
  const { data } = await z.request<Draft>({
    method: "POST",
    url: route(z, "/v1/messages/{id}/reply-drafts", bundle.inputData.message_id),
    body: { ...content(bundle.inputData), reply_all: bundle.inputData.reply_all ?? false },
  });
  return draftOutput(data);
}) satisfies CreatePerform<typeof inputFields>;

export default defineCreate({
  key: "create_reply_draft",
  noun: "Reply Draft",
  display: {
    label: "Create Reply Draft",
    description: "Creates a draft that answers a message, for a person to review and send.",
  },
  operation: { inputFields, perform, sample: draftSample, outputFields: [...draftOutputFields] },
});
