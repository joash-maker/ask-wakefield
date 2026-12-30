import {townPrompt,warmIntent} from "./warmSpaces.ts";
import {seenIdeas} from "./residents.ts";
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
  // A town-only reply belongs to the immediately preceding invitation.
  if (!previous && messages.at(-2)?.role==="assistant" && messages.at(-2)?.content?.endsWith(townPrompt)
      && warmIntent.test(messages.at(-3)?.content||"")) prev.constraints.awaitWarmTown=true;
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
  const { route, delta, state } = await planTurn(question, prev, messages);
  if(route==="urgent"||route==="general")delete prev.constraints.awaitWarmTown;
  if (route === "urgent")
    return {
      ...general({reply:"I’m sorry things are this hard. If you might hurt yourself now, call 999. If you can, tell someone you trust and ask them to stay with you. You can also call Samaritans free on 116 123.",provider:"fixed"}),
      verification:"urgent-guidance-v1",
    };
  if (route === "general") {
    const answer = await openAnswer(messages, prev);
    if (answer) return general(answer);
  }
  const seen=seenIdeas(messages.filter(m=>m.role==="assistant").map(m=>m.content).join(" "),prev.constraints.seenIdeas);
  if(seen.length)state.constraints.seenIdeas=seen;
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
    if (topic) return { ...topic, state };
    // A missing sports listing is not a cue for the general model to guess a
    // ground, opening time or result outside the Wakefield district.
    if (/^wher[ea] (?:can|could|do|should) (?:i|we) (?:go (?:and )?)?play\b/i.test(question.trim()))
      return {...verifyAndRenderResponse({...retrieval,mode:"clarify",provenance:"unverified-local-sport"},state),composedBy:"rules",state:prev};

    const lost = await openAnswer(messages, prev, {
      lost: !undatedEvents && prev.topic !== "general",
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
  const next = delta.requirements?.trustAside ? prev : commitRetrievedState(state, all, visibleIds, retrieval.context);
  if (warmIntent.test(question) && response.reply.endsWith(townPrompt)) next.constraints.awaitWarmTown=true;
  else delete next.constraints.awaitWarmTown;
  const remembered=seenIdeas(response.reply,seen);
  if(remembered.length)next.constraints.seenIdeas=remembered;
  return { ...response, state: next };
}
