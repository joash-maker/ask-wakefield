// First-party exhibition evidence checked 30 December 2026, against the
// gallery's listing and individual exhibition pages. Only a short-lived
// fallback for an unavailable live listing; never overrides a successful read.
export const hepworthHighlights = [
 { title:"Marc Chagall: The Circus", endDate:"2027-04-25", sourceUrl:"https://hepworthwakefield.org/whats-on/marc-chagall-the-circus/" },
 { title:"Ida Ekblad: WORLD'S LARGEST METAPHOR", endDate:"2027-05-03", sourceUrl:"https://hepworthwakefield.org/whats-on/ida-ekblad-worlds-largest-metaphor/" },
];
export function officialHepworth(card) {
 try {
  const url = new URL(card.sourceUrl || card.url);
  return url.protocol==="https:" && url.hostname==="hepworthwakefield.org" && /^\/whats-on\/[^/]+\/$/.test(url.pathname);
 } catch { return false; }
}
export function reviewedHepworth(window){
 if (window.today<"2026-12-30" || window.today>"2027-01-06") return [];
 return hepworthHighlights.filter(e=>e.endDate>=window.from && "2026-11-21"<=window.end).map(e=>({
  ...e,id:"reviewed-hepworth-"+e.endDate,sourceId:"hepworth",venue:"The Hepworth Wakefield",
  area:"Wakefield city centre",startDate:"2026-11-21",ongoing:false,status:"scheduled",availability:"unknown",
  priceStatus:"conditional",priceRaw:"£14 / £12 / FREE for Members, Wakefield District residents and under 18s",
  categories:[],familyVerified:false,issues:[],parser:"hepworth-listing",checkedAt:"2026-12-30T21:20:00Z",
  reviewSnapshot:true,highlight:true
 }));
}

// A stale or automatically quarantined catalogue entry is not a human hold.
// For these exact recently rechecked exhibition records, the current gallery
// pages resolve aggregator date/price disagreements. Never override a human
// hold, cancellation, postponement, sold-out status or an unknown block reason.
export function hepworthCatalogueBlocks(candidate, blocked, window) {
 const verified=reviewedHepworth(window).some(e=>e.title===candidate.title &&
    e.sourceUrl===candidate.sourceUrl && e.startDate===candidate.startDate && e.endDate===candidate.endDate);
 if(!verified)return blocked;
 return blocked.filter(b=>{
  if(!["automatic","approved","needs-review"].includes(b.decision))return true;
  if(b.status!=="scheduled" || b.availability==="sold-out")return true;
  if(b.stale || b.decision==="needs-review")return false;
  return true;
 });
}
