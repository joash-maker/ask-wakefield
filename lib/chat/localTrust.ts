import type { ConversationState } from "./types.ts";

const origin="https://www.wakefield.gov.uk";
const roads=origin+"/roads-and-travel/roads/streetworks/roadworks-closures-and-highway-licensing";
const bins=origin+"/bincollections";
const missed=origin+"/bins-recycling-and-environmental-health/bins/report-a-missed-bin-collection";
const tax=origin+"/council-tax";
const parks=origin+"/roads-and-travel/parking/car-parks-across-the-district/car-parks-in-wakefield";
const council="0345 8 506 506";

export function trustAnswer(q:string, previous:ConversationState){
  const to = (reply:string, ...sources:[string,string][])=>({reply,sources:sources.map(([title,url])=>({title,url})),verification:"trusted-navigation-v1"});
  const bot = /\b(?:ask wakefield|this (?:site|website|service|assistant|chat)|your (?:site|service|assistant|privacy policy))\b/i.test(q);
  // Do not turn "Is it official?" about a referenced venue into an answer about us.
  if ((bot && /\b(?:official|affiliated|council service|(?:run|owned|made) by (?:wakefield |the )?council|council[’']s|government)\b/i.test(q)) ||
      /^(?:are you (?:the council|official|an official council service|run by (?:the |wakefield )?council)|is this (?:official|run by (?:the |wakefield )?council|a council service|an official council service))[?.!]*$/i.test(q))
    return to("No. Ask Wakefield is an independent local AI assistant built by Mediahubink, not a Wakefield Council service. For official council services, [visit Wakefield Council]("+origin+"/) or call "+council+".",["Wakefield Council",origin+"/"],["About Ask Wakefield","https://www.askwakefield.co.uk/#trust-title"]);
  if ((bot && /\b(?:built|made|created|behind|runs?|owns?|operates?)\b/i.test(q)) || /^(?:who (?:are you|made you|built you|runs this|owns this|runs you|operates you))[?.!]*$/i.test(q))
    return to("Ask Wakefield is an independent local AI assistant for the Wakefield district, built by [Mediahubink Limited](https://www.mediahubink.com/).",["Mediahubink Limited","https://www.mediahubink.com/"],["About Ask Wakefield","https://www.askwakefield.co.uk/#trust-title"]);
  if ((bot && /\b(?:privacy|personal data|save|store|read|keep|retention|messages|chat history)\b/i.test(q)) ||
      /^(?:privacy(?: policy)?|do you (?:save|store|keep|read) (?:my |this )?(?:chat(?:s| history)?|messages|conversation)|what happens to my messages)[?.!]*$/i.test(q))
    return to("There’s no chat-history account. The current conversation can be restored in this browser tab for up to six hours; ‘Start a new chat’ clears it from the tab. Messages may be processed by our AI providers and technical retention can apply. Please don’t share sensitive details. [Privacy information](https://www.askwakefield.co.uk/privacy).",["Ask Wakefield privacy","https://www.askwakefield.co.uk/privacy"]);
  if (/\b(?:missed|uncollected)\s+(?:(?:the |my |our |a )?bins?|(?:refuse |bin |rubbish )?collection)\b|\bbins?\b.{0,65}\b(?:not|never|wasn[’']t|weren[’']t|hasn[’']t(?: been)?|haven[’']t(?: been)?)\s+(?:been )?(?:collected|emptied|picked up)\b|\b(?:didn[’']t|did not)\s+(?:collect|empty|pick up)\b.{0,30}\bbins?\b/i.test(q))
    return to("If the Council hasn’t collected your bin on its scheduled day, wait until the end of that day, then use [Report a missed bin collection]("+missed+"). You can [check your collection day]("+bins+") first. Enter your address only on the Council site.",["Report a missed bin collection",missed],["Check your collection day",bins]);
  if (/^(?:bins?|bins? and (?:recycling|waste)|bin collection(?:s| dates?| day)?)[?.!\s]*$/i.test(q) || /\b(?:bin(?:s| collection)?|recycling)\b/i.test(q) && /\b(?:collection|collected|emptied|put out|what day|what colour|when|due|schedule|pickup)\b/i.test(q))
    return to("Use [Wakefield Council’s bin collection lookup]("+bins+") to check your property’s schedule. Enter your postcode or address there, not in this chat. If the collection was missed, [report it to the Council]("+missed+").",["Council bin collection lookup",bins],["Report a missed bin collection",missed]);
  if (/\b(?:road|street|lane)\s+(?:closure[s]?|clos(?:ed|ing))\b|\b(?:roadworks|road works|streetworks|street works)\b|\b(?:is|are)\s+[^?]{2,70}\b(?:road|street|lane)\s+(?:closed|blocked)\b/i.test(q)){
    const stamp=new Intl.DateTimeFormat("en-GB",{weekday:"long",day:"numeric",month:"long",year:"numeric",timeZone:"Europe/London"}).format(new Date()).replace(",","");
    return to("As of "+stamp+", I haven’t verified any live closures for your journey. [Wakefield Council’s roadworks page]("+roads+") links to its live street works map. Check the map before travelling.",["Wakefield Council roadworks and closures",roads]);
  }
  if (/\bcouncil tax\b/i.test(q))
    return to("For payment, bands or help with a bill, use [Wakefield Council’s Council Tax pages]("+tax+") or call "+council+". I can’t access your account. Don’t share a billing reference or payment details here.",["Wakefield Council Tax",tax]);
  if (/^(?:parking|where can i park in wakefield|wakefield parking|council car parks)[?.!]*$/i.test(q) && !previous.constraints.eventFocus && !previous.constraints.outing?.anchor)
    return to("For council car parks, use the [Wakefield car parks guide]("+parks+"). It links to individual locations with their published charges and opening information. I can’t see live spaces.",["Council car parks in Wakefield",parks]);
  // Only an explicit destination, not a Leeds–Wakefield journey or a Wakefield
  // event mentioning a team or place outside the district.
  const area=q.match(/^(?:(?:what|how) about |(?:in|near) |(?:what[’']?s on|things to do|places to eat|coffee shops|cafés) (?:in|near) )?(leeds(?: city centre)?|bradford|huddersfield|kirklees|dewsbury|barnsley|sheffield|york|doncaster|halifax)(?: (?:today|tonight|tomorrow|this (?:week|weekend)|next week))?[?.!\s]*$/i)?.[1];
  if (area){
    const leeds=/^leeds/i.test(area), service=previous.topic==="services";
    const url=leeds?(service?"https://www.leeds.gov.uk/":"https://www.visitleeds.co.uk/"):null;
    return to("Ask Wakefield covers the Wakefield district, including Castleford, Pontefract, Ossett and Hemsworth. "+area.replace(/\b\w/g,c=>c.toUpperCase())+" is outside that area. "+(url?"Try ["+(service?"Leeds City Council":"Visit Leeds")+"]("+url+") instead.":"Try the local council or visitor information for that area."),...(url?[[service?"Leeds City Council":"Visit Leeds",url] as [string,string]]:[]));
  }
}
