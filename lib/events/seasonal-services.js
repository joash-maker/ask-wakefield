// Seasonal search categories share the event pipeline, not the model fallback.
export const seasonalServiceTitles = {
  christingle: /\b(?:christingle|kristingle)\b/i,
  'midnight-mass': /\bmidnight\s+(?:(?:holy\s+)?communion|mass|eucharist)\b/i,
};
export const seasonalServiceKind = text =>
  Object.keys(seasonalServiceTitles).find(key => seasonalServiceTitles[key].test(text)) || null;

export function christmasWindow(text, today) {
  const exact = text.match(/\bchristmas (eve|day)(?:\s+(20\d{2}))?\b/i);
  const season = text.match(/\b(this|next) christmas\b|\bchristmas (20\d{2})\b/i);
  if (!exact && !season) return null;
  const current = +today.slice(0, 4);
  let year = exact?.[2] || season?.[2] || current + (today.slice(5) > '12-25' ? 1 : 0);
  if (season?.[1]?.toLowerCase() === 'next') year = current + 1;
  if (exact) {
    const suffix = exact[1].toLowerCase() === 'eve' ? '-12-24' : '-12-25';
    if (!exact[2] && year + suffix < today) year = +year + 1;
    return {kind:'day',start:year+suffix,from:year+suffix,end:year+suffix,today};
  }
  const start = year+'-12-01', end = year+'-12-31';
  const from = today >= start && today <= end ? today : start;
  return {kind:'seasonal',start:from,from,end,today};
}

// The parish near Pontefract is in Knottingley, not Pontefract itself.
export const nearPontefract = text => /\bnear(?: to)? pontefract\b/i.test(text);

// Parish-published 2026 dates reviewed on 10 December. Only used during a
// temporary read failure, never in place of an updated listing or cancellation.
const reviewedAt='2026-12-10T12:00:00Z';
const christmasServices2026={
  'lupset-christingle':['Christingle','2026-12-13','16:00','17:00'],
  'south-ossett-carols':['Christingle','2026-12-24','16:00',null],
  'knottingley-christingle':['Christingle and Crib Service','2026-12-24','16:00','17:00'],
  'st-john-midnight':['Christmas Eve Midnight Communion','2026-12-24','23:00','23:59'],
  'lupset-midnight':['Midnight Mass','2026-12-24','23:30',null],
};
export function reviewedSeasonalService(source,now){
  const entry=christmasServices2026[source?.id];
  if(!entry||+now<Date.parse(reviewedAt)||+now>=Date.parse('2026-12-25T00:00:00Z'))return [];
  const [title,date,startTime,endTime]=entry;
  return [{
    id:'reviewed-christmas-2026-'+source.id,title,venue:source.venue,area:source.area,sourceId:source.id,
    startDate:date,endDate:date,startTime,endTime,sourceUrl:source.url,
    status:'scheduled',availability:'unknown',priceStatus:'unknown',ongoing:false,issues:[],
    categories:[],description:'',checkedAt:reviewedAt,parser:'reviewed-christmas-service',
  }];
}
