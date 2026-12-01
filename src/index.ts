import { createRequire } from "node:module";
import zapier, { defineApp } from "zapier-platform-core";
import { authorize, checkResponse } from "./api.js";
import authentication from "./authentication.js";
import createDraft from "./creates/create_draft.js";
import createReplyDraft from "./creates/create_reply_draft.js";
import markHandled from "./creates/mark_handled.js";
import sendEmail from "./creates/send_email.js";
import findConversation from "./searches/find_conversation.js";
import mailboxList from "./triggers/mailbox_list.js";
import messageList from "./triggers/message_list.js";
import newEmail from "./triggers/new_email.js";

const { version } = createRequire(import.meta.url)("../package.json") as { version: string };

export default defineApp({
  version,
  platformVersion: zapier.version,
  flags: { cleanInputData: false },
  authentication,
  beforeRequest: [authorize],
  afterResponse: [checkResponse],
  triggers: {
    [newEmail.key]: newEmail,
    [mailboxList.key]: mailboxList,
    [messageList.key]: messageList,
  },
  creates: {
    [createDraft.key]: createDraft,
    [createReplyDraft.key]: createReplyDraft,
    [markHandled.key]: markHandled,
    [sendEmail.key]: sendEmail,
  },
  searches: {
    [findConversation.key]: findConversation,
  },
});
