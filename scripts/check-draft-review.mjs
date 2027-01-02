import assert from "node:assert/strict";
import {
  isPostIntent,
  isPublishFollowup,
  draftActionFromAnswer,
} from "../lib/ai-actions.ts";
import { canPublishAiDraft, buildAiPostDraft } from "../lib/ai-post-draft.ts";
import { revealFrames } from "../lib/ai-chat-display.ts";
for (const prompt of [
  "Write a post about summer",
  "Bro can u draft a post about cricket",
  "Mere liye aik post likho",
  "میرے لیے ایک پوسٹ لکھیں",
]) {
  assert.ok(isPostIntent(prompt), prompt);
  assert.deepEqual(
    draftActionFromAnswer(prompt, "POST_BODY: Hello from Lahore!"),
    { kind: "post", text: "Hello from Lahore!" },
  );
}
for (const prompt of [
  "How do I write a post?",
  "Do not post this",
  "پوسٹ مت کرو",
])
  assert.equal(isPostIntent(prompt), false);
for (const prompt of ["Post this", "isko post krdo", "یہ پوسٹ کر دو"])
  assert.ok(isPublishFollowup(prompt), prompt);
const draft = buildAiPostDraft("Hello from Lahore!", "test", 1, true);
assert.equal(draft.audience, "followers");
assert.equal(canPublishAiDraft(draft.source, false), false);
assert.equal(canPublishAiDraft(draft.source, true), true);
assert.equal(canPublishAiDraft(undefined, false), true);
const response = "Here is the result. لاہور میں خوش آمدید 👋 ".repeat(48);
const chunks = revealFrames(response, 46);
assert.equal(chunks.join(""), response);
assert.ok(chunks.length <= 46);
console.log(
  "Draft intent, explicit approval, audience and multilingual reveal checks passed.",
);
