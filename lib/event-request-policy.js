// Shared by conversation scoping and live-event routing. Ordinary leisure
// wording should not bypass the structured event/date/price path.
export function isLeisureDiscovery(text) {
  return /\bfamily (?:day out|outing)\b|\bwhat\s+(?:(?:free(?:\s+or\s+low[- ]cost)?|family|fun|other|different)\s+)*(?:things?|activities)\s+can\s+(?:we|i|you|families|children|kids)\s+do\b|\b(?:free|fun)\s+things?\s+to\s+do\b|\bwhat\s+can\s+(?:we|i)\s+do\b|\b(?:free|family|fun)\s+(?:family\s+)?activities\b|\b(?:(?:somewhere|a place|places?)\s+to\s+take|where\s+(?:can|should|could)\s+(?:i|we)\s+take)\s+(?:(?:the|our|my)\s+)?(?:kids|children)\b/i.test(String(text || ''));
}

// A date-bearing local discovery prompt belongs to the checked calendar,
// even when it sounds like conversational help planning a visit.
export function datedLeisureRequest(text) {
  return isLeisureDiscovery(text) &&
    /\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow|(?:this|next) week|(?:next|coming) (?:7|seven) days|weekend|half[- ]term|afternoon|morning|evening|\d{1,2} [a-z]+ 20\d{2})\b/i.test(text);
}

export function childAges(text, familyContext = false) {
  const q = String(text || "");
  const age = q.match(/\b(?:(?:kids?|children)\s+(?:(?:aged?|ages?|are)\s+)?|(?:aged?|ages?)\s+)(\d{1,2})\s*(?:and|&)\s*(\d{1,2})\b/i) ||
    (familyContext && q.match(/\b(\d{1,2})\s*(?:and|&)\s*(\d{1,2})\s+years?\s+old\b/i));
  const single = !age &&
    (q.match(/\b(?:child|kid|son|daughter)\s+(?:aged?|is)\s+(\d{1,2})\b/i) ||
     (familyContext && q.match(/\b(\d{1,2})[- ]years?[- ]old\b/i)));
  const ages = age ? [+age[1], +age[2]] : single ? [+single[1]] : [];
  return ages.every(a => a <= 17) ? ages : [];
}
// Conditional admission must never become a generally-free recommendation,
// even when an offer contains £0 or a header also carries a Free badge.
export function conditionalAdmission(text) {
  const value = String(text || '').replace(/\s+/g, ' ').trim();
  const match = value.match(/\bfree\s+(?:(?:entry|admission|tickets?|access)\s+)?(?:only\s+)?(?:for|to|with)\s+(?:(?:all|any|the|a|an)\s+)?(?:[^.!?]{0,65}\b(?:residents?|members?|under[ -]?\d+s?|under[ -]?eighteens?|children|concessions?|passholders?|ticket holders?|paying adults?|paid (?:admission|tickets?)|valid (?:pass|ticket))\b)[^.!?]{0,100}|\b(?:standard|normal|general|paid)\s+admission\s+(?:applies|required|charges? apply)|\b(?:included|free)\s+with\s+(?:(?:a|an)\s+)?(?:paid\s+)?(?:exhibition|admission|entry)\s+ticket\b[^.!?]{0,100}/i);
  return match ? match[0].trim().slice(0, 180) : null;
}

// Advance London civil dates at UTC noon, rather than adding fixed 24h to
// the actual clock across the spring/autumn daylight-saving transitions.
export function londonCalendar(now = new Date()) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const add = days => { const date = new Date(`${today}T12:00:00Z`); date.setUTCDate(date.getUTCDate() + days); return date.toISOString().slice(0, 10); };
  const day = new Date(`${today}T12:00:00Z`).getUTCDay();
  const offset = day === 0 ? -1 : (6 - day);
  return { today, tomorrow: add(1), dayAfterTomorrow: add(2), saturday: add(offset), sunday: add(offset + 1), followingSaturday: add(offset + 7) };
}
