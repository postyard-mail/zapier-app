import { defineTrigger, type PollingTriggerPerform } from "zapier-platform-core";
import { route } from "../api.js";

export interface Mailbox {
  id: string;
  address: string;
  display_name: string;
  status: string;
}

const perform = (async (z) => {
  const response = await z.request<{ data: Mailbox[] }>({ url: route(z, "/v1/mailboxes") });
  return response.data.data.map(({ id, address, display_name: name, status }) => ({
    id,
    address,
    label: `${name ? `${name} (${address})` : address}${status === "active" ? "" : ` - ${status}`}`,
  }));
}) satisfies PollingTriggerPerform;

/** Hidden: fills the mailbox dropdowns. */
export default defineTrigger({
  key: "mailbox_list",
  noun: "Mailbox",
  display: {
    label: "List Mailboxes",
    description: "Triggers when a mailbox is created.",
    hidden: true,
  },
  operation: {
    type: "polling",
    perform,
    sample: {
      id: "0197d5c2-5a3f-7c1e-9d4b-2f6a8e0c1b37",
      address: "support@example.com",
      label: "Support (support@example.com)",
    },
  },
});
