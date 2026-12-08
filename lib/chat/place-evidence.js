// The visitor can make evidence a requirement rather than a preference.
export function strictPlaceEvidence(question) {
  return /\b(?:hot chocolate|cocoa)\b/i.test(question) &&
    /\b(?:only|must|do not|don['’]t|no substitutes?)\b/i.test(question) &&
    /\b(?:check(?:ed)?|verif(?:y|ied)|confirm(?:ed)?|proof|evidence)\b/i.test(question);
}

// First-party branch opening hours and operator menu, additionally linked to
// this branch by Wakefield BID's 2026 seasonal notice. Use one review window,
// no Christmas exceptions assumed, and never extrapolate beyond its end.
const reviewed = [{
  name: 'Bob & Berts',
  address: 'Unit 29, Trinity Walk, Wakefield WF1 1QU',
  hoursUrl: 'https://bobandberts.co.uk/stores/wakefield/',
  menuUrl: 'https://bobandberts.co.uk/wp-content/uploads/2026/04/ONLINE-MENUS.pdf',
  branchMenuEvidence: 'https://www.wakefieldbid.co.uk/whats-on/light-up-wakefield-guide/',
  checked: '2026-12-08',
  through: '2026-12-22',
  hours: [[540,1080], ...Array.from({length:6},()=>[450,1080])],
}];

export function reviewedHotChocolate({date, minute, today}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || !Number.isInteger(minute)) return [];
  return reviewed.flatMap(p => {
    if (today < p.checked || today > p.through || date < today || date > p.through) return [];
    const day = new Date(date + 'T12:00:00Z').getUTCDay();
    const hours = p.hours[day];
    if (!hours || minute < hours[0] || minute >= hours[1]) return [];
    return [{...p, opens: hours[0], closes: hours[1], day, minute}];
  });
}
