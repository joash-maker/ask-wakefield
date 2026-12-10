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
