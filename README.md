# Postyard for Zapier

> **Status:** 1.0.0, not on Zapier yet. Tested with Zapier's schema and a mock of the API, not on Zapier itself.

A Zapier integration for [Postyard](https://postyard.dev), email hosting on your own domains for people and AI agents. Built with `zapier-platform-core` 19.3.0.

| Kind | Name | API |
|---|---|---|
| Trigger (instant) | **New Email** | `POST /v1/webhooks`, then `GET /v1/messages/{id}` for each delivery |
| Action | **Create Draft** | `POST /v1/mailboxes/{id}/drafts` |
| Action | **Create Reply Draft** | `POST /v1/messages/{id}/reply-drafts` |
| Action | **Mark Handled** | `POST /v1/messages/{id}/handled` |
| Action | **Send Email** | `POST /v1/mailboxes/{id}/messages` |
| Search | **Find Conversation** | `GET /v1/conversations` |
| Hidden | List Mailboxes, List Messages | Fill the dropdowns |

## Keys

Zapier tests a key with `GET /v1/me`. Choose the smallest preset that does the job, and limit the key to the domains it needs.

| You want to | Preset |
|---|---|
| New Email, drafts, Mark Handled, Find Conversation | **Read, draft and webhooks** (`read_webhooks`). It cannot send, and manages only the webhooks it created |
| Drafts, Mark Handled, Find Conversation, without the trigger | **Read and draft** (`read_draft`) |
| Send Email | **Read, draft and send** (`read_draft_send`), in a second connection |

No preset but Admin has both webhooks and sending, so a Zap that triggers on New Email and sends uses two connections. Do not use an Admin key.

A `read_webhooks` key has at most 8 webhooks, and an organization 20. Each Zap with New Email that is on uses one. Turning on a ninth Zap with the same key fails with the API's message: create another key.

A webhook belongs to the key that created it, and revoking the key turns it off. After you connect another key, turn these Zaps off and on, and revoke the old key.

## Good to know

- **Every delivery is verified.** The signing secret that Postyard returns when the Zap is turned on stays in Zapier's subscription data. The trigger checks the [Standard Webhooks](https://www.standardwebhooks.com) signature over the raw body, in constant time, before it reads anything else. A wrong one halts the run. Deliveries more than 30 minutes old are refused: the guide says 5, but Zapier answers a delivery first and may hold or repeat the run. Within that time a delivery can be replayed, with the same message.
- **Junk is skipped** unless you turn on Include junk. **Handled conversations are skipped** by Find Conversation unless you turn on Include handled. Reading never marks a message as read.
- **Deliveries can repeat**, and Zapier does not deduplicate instant triggers. A delivery that Zapier did not answer comes again with the same message ID.
- **Send Email needs a unique value for each run.** Zapier gives an action no ID of its run. Map the trigger's ID. A replay then returns the first send instead of sending again, and one whose body changed is refused. Without it, replaying a run that timed out could send twice. Tests in the editor always send.
- **Creating a draft is not idempotent.** Replaying a run can leave two drafts.
- **Email is untrusted input.** Let a Zap draft and a person send. Never map the body into a step that runs it, and don't answer mail automatically: autoresponders answer back. `body_html` is the sender's raw HTML, set only when a message has no text.
- Attachments: names and count only.

## Develop

```sh
npm ci --ignore-scripts
npm run typecheck
npm test          # a local mock of the API; also validates the definition against Zapier's schema
npx -p zapier-platform-cli@19.3.0 zapier-platform validate --without-style   # no account needed
```

Report a security problem as [SECURITY.md](SECURITY.md) says.

## License

[MIT](LICENSE)
