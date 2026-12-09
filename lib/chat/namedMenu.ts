import { identityText, resolvePlace, selectedLocalPlace } from "./entityIdentity.ts";
import type { ConversationState } from "./types.ts";

type MenuRef = {name:string,id?:string,menuKey?:string,branchUrl?:string,questionKind:"coffeeOnly"|"menu"|"specific"};
const msStore="https://www.marksandspencer.com/stores/wakefield-1863";
const msMenu="https://www.marksandspencer.com/food/content/cafe";
const msMenuFinder="https://mnscafe.co.uk/";
const kraft="https://experiencewakefield.co.uk/venue/kraft-koffee/";
const vanilla="https://experiencewakefield.co.uk/venue/bakes-by-vanilla-bean/";
const reviewed=[
 {key:"m-and-s",id:"AW-015",name:"M&S Café, Wakefield",alias:/^(?:m s|m and s|marks spencer|marks and spencer)(?: (?:cafe|coffee shop))?(?: (?:wakefield|the ridings|kirkgate|in wakefield|at the ridings|in the ridings))?$/,branchUrl:msStore},
 {key:"kraft",id:"AW-031",name:"KRA:FT Koffee",alias:/^(?:kra ft|kraft)(?: (?:koffee|coffee))?(?: wakefield)?$/,branchUrl:kraft},
 {key:"vanilla",id:"AW-035",name:"Bakes by Vanilla Bean",alias:/^(?:bakes by )?vanilla bean(?: wakefield)?$/,branchUrl:vanilla},
];

export function namedMenuPlan(question:string,previous:ConversationState):MenuRef|undefined{
 const q=question.trim().replace(/[?!. ]+$/,"");
 const enquiry=q.match(/^(?:and\s+)?(?:does|do)\s+(.{2,60}?)\s+(?:only\s+)?(?:do|serve|sell|have|offer|make)\s+(.+)$/i);
 const menuAt=q.match(/^(?:what(?:’s|'s| is) on (?:the |its )?menu (?:at|for)|show (?:me )?(?:the )?menu (?:at|for))\s+(.{2,65})$/i);
 const menuServes=q.match(/^what (?:food|drinks?)?\s*(?:does|do)\s+(.{2,65}?)\s+(?:do|serve|sell|have|offer)$/i);
 const isOnly=q.match(/^is\s+(.{2,65}?)\s+(?:just|only)\s+(?:a )?(?:coffee|coffee shop)$/i);
 const subject=(enquiry?.[1]||menuAt?.[1]||menuServes?.[1]||isOnly?.[1]||"").trim();
 if(!subject||/\b(?:allerg(?:y|ies|ic|en)|coeliac|anaphylaxis|cross[- ]?contamination)\b/i.test(q))return;
 if (/\b(?:in|near|at)\s+(?:leeds|bradford|huddersfield|barnsley|sheffield|york|dewsbury)\b/i.test(q))return;
 const specific=enquiry?.[2]||"";
 const only=Boolean(isOnly)||Boolean(enquiry&&/\b(?:only|just)\b/i.test(q)&&/\bcoffee\b/i.test(specific)&&!/\b(?:free|decaf|iced|gluten|dairy|vegan)\b/i.test(specific));
 const type=only?"coffeeOnly":enquiry?"specific":"menu";
 if(!only&&enquiry&&!/\b(?:coffee|tea|hot chocolate|food|snacks?|cakes?|bakes?|pastr(?:y|ies)|pies?|sandwich(?:es)?|toasties?|breakfast|brunch|lunch|dinner|gluten|vegan|menu|milk|dairy|decaf)\b/i.test(specific))return;
 const ref=identityText(subject);
 const pronoun=/^(?:it|they|there|that cafe|that place)$/.test(ref);
 const selected=selectedLocalPlace(previous);
 const saved=pronoun&&previous.topic==="food"?previous.constraints.namedMenuVenue as MenuRef|undefined:undefined;
 if(saved&&saved.name)return {...saved,questionKind:type};
 const selection=pronoun&&selected?identityText(selected.name):ref;
 const curated=reviewed.find(e=>e.alias.test(selection)||selected?.id===e.id&&pronoun);
 if(curated)return {name:curated.name,id:curated.id,menuKey:curated.key,branchUrl:curated.branchUrl,questionKind:type};
 const known=pronoun?selected:resolvePlace({name:subject});
 if(known?.name)return {name:known.name,id:known.id,branchUrl:known.source,questionKind:type};
 const previousMatch=previous.topic==="food"?previous.resultCards.filter(c=>{
  const name=identityText(c?.title||c?.fields?.name);
  return c?.entityType==="place"&&name&&name===selection;
 }):[];
 if(previousMatch.length===1){
  const c=previousMatch[0];
  return {name:c.title,id:c.id,branchUrl:c.sourceUrl||undefined,questionKind:type};
 }
 if(pronoun||/^(?:any|the|a|some)\s/i.test(subject)||!/\b(?:cafe|diner|restaurant|bakery|coffee|koffee|tearoom|tea room)\b/.test(ref))return;
 // A named but unchecked business is not proof that it exists or has that menu.
 return {name:subject.replace(/[\[\]<>*]/g,"").slice(0,60),questionKind:type};
}

export function namedMenuAnswer(ref:MenuRef) {
 const result=(reply:string,sources:{title:string,url:string}[])=>({reply,sources,choices:[],verification:"district-named-menu-v1",state:{constraints:{namedMenuVenue:ref}}});
 if(ref.menuKey==="m-and-s"&&ref.questionKind!=="specific")return result(
  "Not just coffee. [M&S’s published café menu]("+msMenu+") includes food such as toasties and soup. Its [café menu finder]("+msMenuFinder+") lists Wakefield; select it to see the branch menu. The [Wakefield store]("+msStore+") is at 18 Kirkgate.",
  [{title:"M&S café menu",url:msMenu},{title:"M&S café menu finder",url:msMenuFinder},{title:"M&S Wakefield store",url:msStore}]);
 if(ref.menuKey==="kraft"&&ref.questionKind!=="specific")return result(
  "Not just coffee. [KRA:FT Koffee’s venue guide]("+kraft+") lists fresh bakes, tea and hot chocolate alongside speciality coffee. It doesn’t publish a full current menu there.",
  [{title:"KRA:FT Koffee venue guide",url:kraft}]);
 if(ref.menuKey==="vanilla"&&ref.questionKind!=="specific")return result(
  "[Bakes by Vanilla Bean’s venue guide]("+vanilla+") lists brownies, blondies and cookies, not just drinks. Check with the bakery for today’s selection.",
  [{title:"Bakes by Vanilla Bean venue guide",url:vanilla}]);
 const menu=ref.menuKey==="m-and-s"?msMenuFinder:undefined;
 const links=[...(menu?[{title:"M&S café menu finder",url:menu}]:[]),...(ref.branchUrl?[{title:ref.name+" listing",url:ref.branchUrl}]:[])];
 const named="I couldn’t verify that menu detail for "+ref.name+".";
 return result(named+(menu?" Check the [M&S café menu finder]("+menu+") for Wakefield.":ref.branchUrl?" Check directly with the venue using its [listing]("+ref.branchUrl+").":" Check directly with the venue."),links);
}

const towns=["Castleford","Pontefract","Ossett","Horbury","Normanton","Altofts","Featherstone","Knottingley","Hemsworth","South Elmsall","South Kirkby","Sandal","Stanley","Ferrybridge","Walton","Ackworth","Wrenthorpe","Outwood","Crofton","Sharlston","Ryhill","Havercroft"];
export function districtCafeTown(address:unknown,postcode:unknown,locality?:unknown){
 const pc=String(postcode||address||"").toUpperCase().match(/\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/)?.[0]?.replace(/\s+/g,"");
 const outward=pc?.slice(0,-3);
 // Postal locality must be a component or the last word(s) before a postcode,
 // never a town word in a road name such as "Castleford Road".
 const parts=String(address||"").split(",").map(p=>identityText(p.replace(/\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/ig,"")));
 const match=(part:string)=>towns.find(t=>identityText(t)===part);
 const named=[...parts].reverse().map(match).find(Boolean)||match(identityText(locality));
 if(named)return named;
 const unsegmented=String(address||"").replace(/\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b.*$/i,"").trim();
 const trailing=identityText(unsegmented);
 const suffix=towns.find(t=>trailing.length>identityText(t).length&&trailing.endsWith(" "+identityText(t)));
 if(suffix)return suffix;
 if(outward==="WF6")return "Normanton";
 return outward==="WF1"?"Wakefield (WF1)":"Elsewhere in the district";
}
