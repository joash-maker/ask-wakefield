import { londonCalendar } from "../event-request-policy.js";
import type { ConversationState } from "./types.ts";

import { councilHome, councilGuidance } from "../council-signpost.js";

const council="0345 8 506 506";

export function trustAnswer(q:string, previous:ConversationState){
  const to = (reply:string, ...sources:[string,string][])=>({reply,sources:sources.map(([title,url])=>({title,url})),verification:"trusted-navigation-v1"});
  const bot = /\b(?:ask wakefield|this (?:site|website|service|assistant|chat)|your (?:site|service|assistant|privacy policy))\b/i.test(q);
  // Do not turn "Is it official?" about a referenced venue into an answer about us.
  if ((bot && /\b(?:official|affiliated|council service|(?:run|owned|made) by (?:wakefield |the )?council|council[’']s|government)\b/i.test(q)) ||
      /^(?:are you (?:the council|official|an official council service|run by (?:the |wakefield )?council)|is this (?:official|run by (?:the |wakefield )?council|a council service|an official council service))[?.!]*$/i.test(q))
    return to("No. Ask Wakefield is an independent local AI assistant built by Mediahubink, not a Wakefield Council service. For official council services, [visit Wakefield Council]("+councilHome+") or call "+council+".",["Wakefield Council",councilHome],["About Ask Wakefield","https://www.askwakefield.co.uk/#trust-title"]);
  if ((bot && /\b(?:built|made|created|behind|runs?|owns?|operates?)\b/i.test(q)) || /^(?:who (?:are you|made you|built you|runs this|owns this|runs you|operates you))[?.!]*$/i.test(q))
    return to("Ask Wakefield is an independent local AI assistant for the Wakefield district, built by [Mediahubink Limited](https://www.mediahubink.com/).",["Mediahubink Limited","https://www.mediahubink.com/"],["About Ask Wakefield","https://www.askwakefield.co.uk/#trust-title"]);
  if ((bot && /\b(?:privacy|personal data|save|store|read|keep|retention|messages|chat history)\b/i.test(q)) ||
      /^(?:privacy(?: policy)?|do you (?:save|store|keep|read) (?:my |this )?(?:chat(?:s| history)?|messages|conversation)|what happens to my messages)[?.!]*$/i.test(q))
    return to("There’s no chat-history account. The current conversation can be restored in this browser tab for up to six hours; ‘Start a new chat’ clears it from the tab. Messages may be processed by our AI providers and technical retention can apply. Please don’t share sensitive details. [Privacy information](https://www.askwakefield.co.uk/privacy).",["Ask Wakefield privacy","https://www.askwakefield.co.uk/privacy"]);
  // These questions are independent asides. Never carry a car park's price
  // or location into the next events search.
  const councilSite="https://www.wakefield.gov.uk/";
  if (/\bsundays?\b/i.test(q) && /\bfree\b/i.test(q) &&
      /\bpark(?:ing)?\b/i.test(q) && /\bwakefield (?:city |town )?centre\b/i.test(q) &&
      !/\b(?:overnight|blue badge|disabled|accessible|permit|motorhome|van|coach|near|outside|at)\b/i.test(q)) {
    const map=councilSite+"roads-and-travel/parking/car-parks-across-the-district/car-parks-in-wakefield";
    const policy=councilSite+"your-district/changes-to-parking-your-questions-answered-1";
    const exception=councilSite+"roads-and-travel/parking/car-parks-across-the-district/merchant-gate-car-park";
    return to("I’d check Carter Street or Borough Road on the [council parking map]("+map+"). Select the car park icon for its hours and charges. The council currently lists [free Sunday parking]("+policy+"), but check the signs for any time limit or ticket requirement. [Merchant Gate]("+exception+") charges on Sundays.",
      ["Council car parks",map],["Sunday parking policy",policy],["Merchant Gate charges",exception]);
  }
  if (/\b(?:school term dates?|school (?:holiday|calendar) dates?|when (?:is|does|are)(?: the| our| next| school| spring| summer| autumn| february| may| october)* half[- ]term)\b/i.test(q) &&
      !/\b(?:events?|activities|things to do|leeds|bradford|kirklees)\b/i.test(q)) {
    const terms=councilSite+"schools-and-education/schools/school-term-and-holiday-dates";
    const calendar=councilSite+"schools-and-education/schools/202627-school-calendar";
    const today=londonCalendar().today;
    const calendarApplies=today>="2026-09-01" && today<="2027-07-22" && !/\b(?:202[89]|203\d|2027[\/–-]28)\b/.test(q);
    const dates=calendarApplies ? "Wakefield’s [2026/27 school calendar]("+calendar+") lists these half-term breaks, with the return date shown.\n\nOctober 2026 • 26 October, back 2 November\nFebruary 2027 • 15 February, back 22 February\nMay 2027 • 31 May, back 7 June\n\n" : "";
    return to(dates+"[Check all Wakefield school term dates]("+terms+"). Check your own school’s calendar too, especially for training days and academy dates.",
      ["School term dates",terms],...(calendarApplies ? [["2026/27 calendar",calendar] as [string,string]] : []));
  }
  if (/\b(?:warm (?:welcome )?spaces?|warm hubs?|somewhere (?:to keep |to stay )?warm)\b/i.test(q)) {
    const spaces=councilSite+"money-benefits-and-support/welcome-spaces";
    const today=londonCalendar().today;
    const winter=today>="2026-12-01" && today<="2027-03-31";
    return to("You can get warm, have a hot drink and meet people for free. "+(winter ?
      "Wakefield district libraries offer warm spaces from 10am to 3pm on days they’re open, until 31 March 2027. " : "")+
      "[Find your nearest warm space]("+spaces+") and check opening hours before travelling, especially over the holidays.\n\nWhich town or village are you near?",
      ["Wakefield Council warm spaces",spaces]);
  }
  // Site-specific opening enquiries need the operator's hours.
  if (/\b(tip|recycling centre|hwrc)\b/i.test(q)&&/ossett|south kirkby|glasshoughton|hemsworth|castleford|pontefract|wakefield/i.test(q)&&/open now|open today|open at the moment/i.test(q)) return null;
  const civic = councilGuidance(q);
  if (civic) return to(civic.reply, ...civic.links as [string,string][]);
  // Only an explicit destination, not a Leeds–Wakefield journey or a Wakefield
  // event mentioning a team or place outside the district.
  const area=q.match(/^(?:(?:what|how) about |(?:in|near) |(?:what[’']?s on|things to do|places to eat|coffee shops|cafés) (?:in|near) )?(leeds(?: city centre)?|bradford|huddersfield|kirklees|dewsbury|barnsley|sheffield|york|doncaster|halifax)(?: (?:today|tonight|tomorrow|this (?:week|weekend)|next week))?[?.!\s]*$/i)?.[1] || q.match(/\b(?:restaurants?|caf[eé]s?|coffee shops?|places to eat|anything)\b[^?!.]{0,36}\bopen (?:right )?now (?:in|near) (leeds(?: city centre)?|bradford|huddersfield|kirklees|dewsbury|barnsley|sheffield|york|doncaster|halifax)[?.!\s]*$/i)?.[1];
  if (area){
    const leeds=/^leeds/i.test(area), service=previous.topic==="services";
    const url=leeds?(service?"https://www.leeds.gov.uk/":"https://www.visitleeds.co.uk/"):null;
    return to("Ask Wakefield covers the Wakefield district, including Castleford, Pontefract, Ossett and Hemsworth. "+area.replace(/\b\w/g,c=>c.toUpperCase())+" is outside that area. "+(url?"Try ["+(service?"Leeds City Council":"Visit Leeds")+"]("+url+") instead.":"Try the local council or visitor information for that area."),...(url?[[service?"Leeds City Council":"Visit Leeds",url] as [string,string]]:[]));
  }
}
