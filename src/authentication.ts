import type { Authentication, ZObject } from "zapier-platform-core";
import { route } from "./api.js";
import type { Mailbox } from "./triggers/mailbox_list.js";

interface Me {
  organization_id: string;
  scopes: string[];
}

/** `GET /v1/me` needs no permission, so any valid key passes. The rest only labels the connection. */
const test = async (z: ZObject) => {
  const { data: me } = await z.request<Me>({ url: route(z, "/v1/me") });
  let mailboxes = "no mailbox access";
  if (me.scopes.includes("mail.read")) {
    const { data } = await z.request<{ data: Mailbox[] }>({ url: route(z, "/v1/mailboxes") });
    const [first, ...more] = data.data;
    if (first) mailboxes = more.length > 0 ? `${first.address} and ${more.length} more` : first.address;
    else mailboxes = "no mailboxes";
  }
  const has = (scope: string) => me.scopes.includes(scope);
  const access = [
    has("mail.draft") ? "drafts" : undefined,
    has("mail.send") ? "sends" : undefined,
    has("webhooks.manage") ? "new email" : undefined,
  ].filter(Boolean);
  return { organization_id: me.organization_id, label: `${mailboxes} (${access.join(", ") || "read only"})` };
};

export default {
  type: "custom",
  test,
  connectionLabel: "{{label}}",
  fields: [
    {
      key: "api_key",
      label: "API key",
      type: "password",
      required: true,
      helpText:
        "An admin creates it in Postyard under [Agents & API > API keys](https://app.postyard.dev/developer/api-keys). " +
        "Choose **Read, draft and webhooks** for the New Email trigger and drafts. " +
        "For Send Email, add a second connection with a **Read, draft and send** key.",
    },
  ],
} satisfies Authentication;
