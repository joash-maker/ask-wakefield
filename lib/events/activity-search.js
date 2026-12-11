// A narrow vocabulary for workshop refinements, backed by event titles or
// descriptions. Keep the intent separate from the requested calendar window.
const topics = {
  'lantern making': /\b(?:lantern[ -]+mak(?:ing|ers?)|mak(?:e|ing) (?:your own |(?:a|the) )?(?:festive )?lanterns?|lanterns? workshop)\b/i,
  'wreath making': /\b(?:wreath[ -]+mak(?:ing|ers?)|mak(?:e|ing) (?:your own |(?:a|the) )?(?:festive )?wreaths?|wreaths? workshop)\b/i,
  'pottery workshops': /\b(?:pottery (?:workshops?|classes|class|sessions?)|(?:workshops?|classes|class) (?:in|for) pottery)\b/i,
};
export function activityTopic(question) {
  return Object.keys(topics).find(key => topics[key].test(question)) || null;
}
export function activityMatch(record, topic) {
  return !!topics[topic]?.test([record.title, record.description || record.fields?.description].filter(Boolean).join(' '));
}
export const christmasMarketMatch = (record) =>
  record.categories?.includes('christmas-market') ||
  /\b(?:christmas|festive)\s+(?:(?:courtyard|makers?|craft)\s+)?markets?\b|\bmarkets?\s+at\s+christmas\b/i.test(record.title || '');

export const generalMarketMatch = (record) => christmasMarketMatch(record) ||
  record.categories?.includes('market') ||
  /\b(?:markets?|(?:craft|artisan|makers?|street) (?:fair|fayre))\b/i.test(record.title || '');

const checkedAt = '2026-12-11';
const records = [
  {
    title: 'Wakefield Christmas Market', venue: 'Wood Street, Wakefield city centre', area: 'Wakefield city centre', postcode: 'WF1 2ED',
    sourceUrl: 'https://www.wakefield.gov.uk/wakefield-events/christmas-in-the-wakefield-district',
    sessions: [[11,'10:00','18:00'],[12,'10:00','18:00'],[13,'10:00','17:00']],
    categories: ['christmas-market'], priceStatus: 'free',
  },{
    title: 'Tileyard North Christmas Market', venue: 'Tileyard North', area: 'Wakefield city centre', postcode: 'WF1 5FY',
    sourceUrl: 'https://wakefieldchristmasmarkets.co.uk/',
    // The organiser publishes opening times and says "til late"; no end time inferred.
    sessions: [[10,'16:00',null],[11,'16:00',null],[12,'12:00',null],[13,'12:00',null],[17,'16:00',null],[18,'16:00',null],[19,'12:00',null],[20,'12:00',null]],
    categories: ['christmas-market'], priceStatus: 'free',
  },{
    title: 'Ossett Christmas Festival', venue: 'Market Place, Ossett', area: 'Ossett', postcode: 'WF5 8BE',
    sourceUrl: 'https://www.visitossett.co.uk/christmas-festival',
    sessions: [[12,'09:30','15:30']], categories: ['christmas-market'], priceStatus: 'free',
  },{
    title: 'Christmas Markets at Blacker Hall Farm', venue: 'Blacker Hall Farm, Calder Grove', area: 'Calder Grove', postcode: 'WF4 3DN',
    sourceUrl: 'https://blackerhall.com/blogs/news/christmas-markets-at-blacker-hall-farm-2026',
    sessions: [[12,'10:00','16:00'],[13,'10:00','16:00']], categories: ['christmas-market'], priceStatus: 'free',
  },{
    title: 'Castleford Artisan Street Fayre', venue: 'Designer Outlet Leeds, Castleford', area: 'Castleford', postcode: 'WF10 4FR',
    sourceUrl: 'https://artisanstreetfayre.co.uk/pages/visit-castleford',
    // Published hours differ across listings; leave the hours unset.
    sessions: [[12,null,null],[13,null,null]], categories: ['market'], priceStatus: 'free',
  },{
    title: 'Family Workshop: Festive Lantern Making', venue: 'The Hepworth Wakefield', area: 'Wakefield city centre', postcode: 'WF1 5AW',
    sourceUrl: 'https://hepworthwakefield.org/whats-on/family-workshop-festive-lantern-making/',
    sessions: [[20,'10:00','15:45'],[22,'11:00','15:45'],[23,'11:00','15:45']], categories: ['family','workshop'],
    familyVerified: true, minAge: 2, maxAge: 12, priceStatus: 'variable', priceRaw: 'Included with an exhibition ticket',
    activityNote: 'Drop-in for ages 2–12, included with an exhibition ticket. Break from 13:00 to 13:30.',
  },
];
// A short reviewed supplement, not a recurring calendar or a live availability
// check. Expires with its published sessions and cannot roll into another year.
export function reviewedActivityCards(today) {
  if (today < '2026-12-11' || today > '2026-12-23') return [];
  return records.flatMap(({sessions,...record}) => {
    const sessionTimes = sessions.map(([day,start,end]) => ({date:'2026-12-'+day,start,end}));
    const occurrenceDates = sessionTimes.map(s=>s.date);
    if (!occurrenceDates.some(date=>date>=today)) return [];
    return [{...record, startDate:occurrenceDates[0],endDate:occurrenceDates.at(-1),occurrenceDates,sessionTimes,
      reviewedStarts:Object.fromEntries(sessionTimes.filter(s=>s.start&&s.end==null).map(s=>[s.date,s.start])),
      status:'scheduled', availability:'unknown', checkedAt, catalogueVerified:true,
      sourceId:'reviewed-december-discovery',parser:'reviewed-district-discovery'}];
  });
}
