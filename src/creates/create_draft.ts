import { defineCreate, defineInputFields, type CreatePerform } from "zapier-platform-core";
import { route } from "../api.js";
import {
  bcc, bodyHtml, bodyText, cc, draftBody, draftOutput, draftOutputFields, draftSample, mailbox, subject, to, type Draft,
} from "../fields.js";

const inputFields = defineInputFields([mailbox, to, subject, bodyText, bodyHtml, cc, bcc]);

const perform = (async (z, bundle) => {
  const { data } = await z.request<Draft>({
    method: "POST",
    url: route(z, "/v1/mailboxes/{id}/drafts", bundle.inputData.mailbox_id),
    body: draftBody(bundle.inputData),
  });
  return draftOutput(data);
}) satisfies CreatePerform<typeof inputFields>;

export default defineCreate({
  key: "create_draft",
  noun: "Draft",
  display: {
    label: "Create Draft",
    description: "Creates a draft that a person reviews and sends from their mail app.",
  },
  operation: { inputFields, perform, sample: draftSample, outputFields: [...draftOutputFields] },
});
