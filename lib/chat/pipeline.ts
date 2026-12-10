import { planTurn } from "./turnPlan.ts";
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
    qualityOutcome: "answered",
    state: prev,
  });
  // Timings only, so slow steps can be found without logging visitor text.
  const started = Date.now();
  const { route, delta, state } = await planTurn(question, prev, messages);
  if (route === "urgent")
    return {
      ...general({reply:"I’m sorry things are this hard. If you might hurt yourself now, call 999. If you can, tell someone you trust and ask them to stay with you. You can also call Samaritans free on 116 123.",provider:"fixed"}),
      verification:"urgent-guidance-v1",
      qualityOutcome:null,
    };
  if (route === "general") {
    const answer = await openAnswer(messages, prev);
    if (answer) return general(answer);
  }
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
  if (route === "optional" && (retrieval.mode === "clarify" || undatedEvents)) {
    const topic = await topicListingAnswer(question);
    if (topic) return { ...topic, qualityOutcome:"answered", state };
    // A missing sports listing is not a cue for the general model to guess a
    // ground, opening time or result outside the Wakefield district.
    if (/^wher[ea] (?:can|could|do|should) (?:i|we) (?:go (?:and )?)?play\b/i.test(question.trim()))
      return {...verifyAndRenderResponse({...retrieval,mode:"clarify",provenance:"unverified-local-sport"},state),composedBy:"rules",qualityOutcome:"no_verified_results",state:prev};

    const lost = await openAnswer(messages, prev, {
      lost: !undatedEvents && prev.topic !== "general",
      undated: undatedEvents,
    });
    if (lost) return {...general(lost), qualityOutcome:"unmatched"};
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
  const next = delta.requirements?.trustAside ? prev : commitRetrievedState(state, all, visibleIds, retrieval.context);
  const qualityOutcome = retrieval.mode === "clarify" && retrieval.provenance !== "incomplete-local-question" ? "unmatched"
    : ["clarify","clarify-events","event-choice","station-choice","outing-requirements","no-prior-list"].includes(retrieval.mode) ? "clarified"
    : ["event-list","place-list"].includes(retrieval.mode) && !visibleIds.length ? "no_verified_results"
    : "answered";
  return { ...response, qualityOutcome, state: next };
}
