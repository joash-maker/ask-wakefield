import { faithDelta } from "./faithServices.ts";
import { essentialDelta } from "./essentialServices.ts";
import { namedMenuPlan } from "./namedMenu.ts";
import { shortBookingRequest } from "./bookingPolicy.ts";
import { applyVenueScope } from "./venueScope.ts";
import { trustAnswer } from "./localTrust.ts";
import { extractIntentAndDelta } from "./intent.ts";
import { mergeConversationState } from "./state.ts";
import { requirementAnswer } from "../chat-requirements.js";
import type { ConversationState, TurnDelta } from "./types.ts";

type TurnPlan = {
  route: "local" | "general" | "optional" | "urgent";
  delta: TurnDelta;
  state: ConversationState;
};

// This is the one decision before retrieval or wording. Providers receive the
// resolved state; they cannot send a local turn back to the general responder.
export async function planTurn(
  question: string,
  previous: ConversationState,
  messages: any[],
): Promise<TurnPlan> {
  if (/\b(?:kill myself|end my life|going to hurt myself|thinking (?:of|about) (?:harming|hurting) myself|feeling suicidal)\b/i.test(question))
    return {route:"urgent", delta:{question,operation:"clarify"}, state:previous};
  const essential = essentialDelta(question.trim(), previous);
  if (essential) return {route:"local", delta:essential, state:mergeConversationState(previous,essential)};
  // The verified reference response does not replace the visitor’s event or
  // food search. A brief civic question can be an aside in the same chat.
  if (trustAnswer(question.trim(),previous))
    return {route:"local",delta:{question,operation:"clarify",requirements:{trustAside:true}},state:{...previous,question}};
  const faith=faithDelta(question,previous);
  if(faith)return {route:"local",delta:faith,state:mergeConversationState(previous,faith)};
  const whatWhere=question.trim().replace(/\bwhare\b/gi,"where");
  if (/^where (?:can|do|should) (?:i|we)(?:\s+etc)?[?!. ]*$/i.test(whatWhere))
    return {route:"local",delta:{question:whatWhere,operation:"clarify",requirements:{trustAside:true,incompleteWhere:true}},state:{...previous,question:whatWhere}};
  if (shortBookingRequest(question) &&
      !(previous.topic==="activities"&&(previous.constraints.localActivities||previous.constraints.sportGuide)))
    return {route:"local",delta:{question,operation:"clarify",requirements:{trustAside:true,contextualBooking:true}},state:{...previous,question}};
  const menu=namedMenuPlan(question,previous);
  if(menu){
    const delta:TurnDelta={question,topic:"food",operation:"detail",newTopic:previous.topic!=="food",selectedName:menu.name,...(menu.id?{selectedId:menu.id}:{clearSelection:true}),requirements:{namedMenuRequest:menu}};
    return {route:"local",delta,state:mergeConversationState(previous,delta)};
  }
  const delta = applyVenueScope(question,await extractIntentAndDelta(question, previous, messages),previous);
  const state = mergeConversationState(previous, delta);
  const q = question.trim();
  const aside = /^(?:what should (?:i|we) (?:wear|pack|bring)|can you help me invite|thanks,? anything else i should pack|what is \d+ [x×+*-] \d+)\b/i.test(q);
  const localSafety = Boolean(requirementAnswer(q, previous));
  if (aside && !localSafety) return { route: "general", delta, state };
  const refinement = delta.reference ||
    delta.area !== undefined || delta.dateRange !== undefined ||
    delta.weekday !== undefined || delta.placeTime !== undefined ||
    delta.freeOnly !== undefined || delta.paidOnly !== undefined ||
    delta.family !== undefined || Boolean(delta.ages?.length) ||
    Boolean(delta.needs?.length || delta.selectedId || delta.selectedName ||
      delta.includeCategories?.length || delta.excludeCategories?.length ||
      delta.resetFilters || delta.anyCategory || delta.planner) ||
    ["hours","parking","more","ack","detail"].includes(delta.operation);
  const dated = state.topic === "events" && Boolean(state.dateRange);
  const local = localSafety || delta.operation === "ack" ||
    (state.topic !== "general" && (delta.newTopic || refinement)) ||
    (dated && /\b(?:events?|what(?:[’']s| is) on|happening)\b/i.test(q));
  // Undated event discovery can ask for a date after trying topic sources.
  const undatedEvent = state.topic === "events" && !state.dateRange &&
    !state.weekday && !state.constraints.familyVisitDiscovery && !delta.selectedId && !delta.selectedName;
  return { route: local && !undatedEvent ? "local" : "optional", delta, state };
}
