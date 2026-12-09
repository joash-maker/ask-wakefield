import type { ConversationState } from "./types.ts";

export type VenueBooking = {name:string, venueUrl?:string, bookingUrl?:string, enquiry?:boolean};
type ApprovedVenue = VenueBooking & {aliases?:string[]};

// Provider pages reviewed for booking handoff. An official venue can run its
// own payment system behind its page; the chat never links to that intermediary.
const venues:ApprovedVenue[]=[
 {name:"Theatre Royal Wakefield",aliases:["Theatre Royal","Matcham Auditorium"],venueUrl:"https://www.theatreroyalwakefield.co.uk/",bookingUrl:"https://www.theatreroyalwakefield.co.uk/whats-on/"},
 {name:"The Hepworth Wakefield",aliases:["Hepworth Wakefield","The Hepworth"],venueUrl:"https://hepworthwakefield.org/"},
 {name:"Yorkshire Sculpture Park",aliases:["YSP"],venueUrl:"https://ysp.org.uk/"},
 {name:"WX Wakefield Exchange",aliases:["Wakefield Exchange","WX"],venueUrl:"https://wxwakefield.co.uk/"},
 {name:"Nostell",aliases:["Nostell Priory"],venueUrl:"https://www.nationaltrust.org.uk/visit/yorkshire/nostell"},
 {name:"Wakefield Museum",venueUrl:"https://museumsandcastles.wakefield.gov.uk/visit/wakefield-museum/"},
 {name:"Castleford Museum",venueUrl:"https://museumsandcastles.wakefield.gov.uk/visit/castleford-museum/"},
 {name:"Pontefract Museum",venueUrl:"https://museumsandcastles.wakefield.gov.uk/visit/pontefract-museum/"},
 {name:"Wakefield Padel Club",venueUrl:"https://wakefieldsportsclub.com/padel/",bookingUrl:"https://wakefieldsportsclub.com/padel/"},
 {name:"Wakefield Sports Club",venueUrl:"https://wakefieldsportsclub.com/"},
 {name:"Aspire@ThePark",aliases:["Aspire @ The Park"],venueUrl:"https://www.wakefield.gov.uk/sport-and-leisure/leisure-centres-and-facilities/aspire-thepark/",bookingUrl:"https://www.wakefield.gov.uk/sport-and-leisure/leisure-centres-and-facilities/aspire-thepark/"},
 {name:"Sun Lane Leisure",venueUrl:"https://www.wakefield.gov.uk/sport-and-leisure/leisure-centres-and-facilities/sun-lane-leisure"},
 {name:"Normanton Leisure",venueUrl:"https://www.wakefield.gov.uk/sport-and-leisure/leisure-centres-and-facilities/normanton-leisure"},
 {name:"Cromwells",venueUrl:"https://www.cromwellsofpontefract.com/menu"},
];
const normalize=(v:string)=>v.toLowerCase().replace(/[^a-z0-9]/g,"");
export function knownBookingVenue(name:string){
 const key=normalize(name);
 return venues.find(v=>[v.name,...(v.aliases||[])].some(a=>normalize(a)===key));
}
const safeName=(v:string)=>v.replace(/[\[\]<>\r\n*]/g," ").replace(/\s+/g," ").trim().slice(0,100);
const plainUrl=(value:string|undefined)=>{
 if(!value)return null;
 try{
  const u=new URL(value);
  if(u.protocol!=="https:"||u.username||u.password||u.port||u.search||u.hash)return null;
  return u.href;
 }catch{return null;}
};
export const requestsBooking=(q:string)=>
 /\b(?:book(?:ing)?|reserv(?:e|ation))\b/i.test(q) &&
 !/\b(?:books|bookshops?|book a place to park|library books|reading group)\b/i.test(q);
export const shortBookingRequest=(q:string)=>
 requestsBooking(q) && /^(?:(?:and |so )?(?:wher[ea]|how) (?:can|could|do|should) (?:i|we) (?:book|reserve)(?: (?:it|there|that|a court|a slot|tickets?))?|(?:can|could|would) (?:you|i|we) (?:book|reserve)(?: (?:it|there|that|a court|a slot|tickets?))?(?: for (?:me|us))?|book(?:ing| it)?|booking link|how to book)[?!. ]*$/i.test(q.trim());

export function bookingSignpost(venues:VenueBooking[],action=false){
 const unique=[...new Map(venues.filter(v=>safeName(v.name)).map(v=>[normalize(v.name),v])).values()];
 const sources:{title:string,url:string}[]=[];
 const lines=unique.map(v=>{
  const name=safeName(v.name);
  const venueUrl=plainUrl(v.venueUrl);
  const bookingUrl=plainUrl(v.bookingUrl);
  // The booking route must be on the venue's own catalogue host.
  const positive=venueUrl&&bookingUrl&&new URL(venueUrl).hostname.replace(/^www\./,"")===new URL(bookingUrl).hostname.replace(/^www\./,"");
  const url=positive?bookingUrl:venueUrl;
  if(url)sources.push({title:name,url});
  return "**"+name+"** · "+(positive
   ? "["+(v.enquiry?"Send a booking enquiry":"Official booking or timetable")+"]("+url+")"
   : venueUrl?"[Venue page]("+venueUrl+"). Ask the venue about booking."
   :"Ask the venue directly about booking. I haven’t verified an official link.");
 });
 const intro=action?"I can’t make bookings for you. ":"";
 return {
  reply:(lines.length?lines.join("\n")+"\n\n":"Which venue or activity do you mean?\n\n")+intro+"I can’t check live availability.",
  sources,choices:[],verification:"district-booking-signpost-v1",
 };
}

export function contextualBooking(state:ConversationState) {
 if(!["events","food","places","activities"].includes(state.topic))return [];
 const selected=state.selectedId||state.constraints.eventFocus?.id;
 const visible=Array.isArray(state.viewIds)&&state.viewIds.length?new Set(state.viewIds):null;
 const items=state.resultCards.filter(c=>c?.entityType==="event"||c?.entityType==="place");
 const rows=selected&&items.some(c=>c.id===selected)?items.filter(c=>c.id===selected):visible?items.filter(c=>visible.has(c.id)):items;
 return rows.map(row=>{
  const name=String(row.venue||row.fields?.venue||row.title||"");
  const known=knownBookingVenue(name);
  if(known?.name==="Theatre Royal Wakefield"&&row.entityType==="event"){
   const uri=plainUrl(row.sourceUrl||row.fields?.sourceUrl);
   if(uri&&new URL(uri).hostname.replace(/^www\./,"")==="theatreroyalwakefield.co.uk"&&/^\/events\/[^/]+\/?$/.test(new URL(uri).pathname))
    return {...known,bookingUrl:uri};
  }
  // Never use a maps, directory or affiliate link as a venue's own page.
  return known??{name};
 });
}
