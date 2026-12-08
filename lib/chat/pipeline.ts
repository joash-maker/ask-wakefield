import { extractIntentAndDelta } from "./intent.ts";
import {
  initialState,
  mergeConversationState,
  commitRetrievedState,
} from "./state.ts";
import { queryAndFilterCanonicalRecords } from "./canonicalStore.ts";
import { verifyAndRenderResponse } from "./verifier.ts";
import { composeResponse } from "./composer.ts";
import { openAnswer } from "./openChat.ts";
import { topicListingAnswer } from "./topicSearch.ts";
export async function runChatPipeline(messages: any[], previous: any = null) {
  const question =
    messages.filter((m) => m.role === "user").at(-1)?.content || "";
  let prev = initialState(previous);
  // Old clients may provide text history without a signed state. Recover only
  // user-supplied intent/requirements; assistant prose is never fact evidence.
  if (!previous && messages.length > 1) {
    for (const message of messages
      .slice(0, -1)
      .filter((m) => m.role === "user")) {
      const d = await extractIntentAndDelta(message.content, prev, []);
      prev = mergeConversationState(prev, d);
    }
  }
  // An unrelated question leaves the local context exactly as it was.
  const general = (answer: { reply: string; provider: string }) => ({
    reply: answer.reply,
    sources: [],
    followups: [],
    live: false,
    verification: "open-chat-v1",
    pipelineVersion: "unified-v1",
    composedBy: answer.provider,
    state: prev,
  });
  // Timings only, so slow steps can be found without logging visitor text.
  const started = Date.now();
  const open = await openAnswer(messages, prev);
  if (open) return general(open);
  const delta = await extractIntentAndDelta(question, prev, messages);
  const state = mergeConversationState(prev, delta);
  const retrieval = await queryAndFilterCanonicalRecords(
    state,
    delta,
    messages,
  );
  // Wording the lookup cannot place still deserves a natural reply.
  // An open question about events with no date ("winter festivals with lantern
  // making") is a knowledge question, not a request to pick a day and type.
  const undatedEvents =
    retrieval.mode === "clarify-events" &&
    !/\b(?:today|tonight|tomorrow|this (?!winter|season|christmas|year|festive)|next (?!year)|weekend|week|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{1,2}(?:st|nd|rd|th)?\s+(?:dec|jan|feb|nov))\b/i.test(question);
  if (retrieval.mode === "clarify" || undatedEvents) {
    const topic = await topicListingAnswer(question);
    if (topic) return { ...topic, state };
    const lost = await openAnswer(messages, state, {
      lost: !undatedEvents,
      undated: undatedEvents,
    });
    if (lost) return general(lost);
  }
  const looked = Date.now();
  const response = await composeResponse(
    verifyAndRenderResponse(retrieval, state),
    retrieval,
    state,
    messages,
  );
  console.info(
    `AW timing lookup=${looked - started}ms wording=${Date.now() - looked}ms mode=${retrieval.mode}`,
  );
  const visibleIds = retrieval.candidateIds.filter(
    (id) => !retrieval.context?.suggestionIds?.includes(id),
  );
  const all = retrieval.context?.allRecords || retrieval.records;
  const next = commitRetrievedState(state, all, visibleIds, retrieval.context);
  return { ...response, state: next };
}
