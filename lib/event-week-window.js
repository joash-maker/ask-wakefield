import {timesForCard} from './event-session-times.js';
// Calendar arithmetic uses London civil dates, never fixed 24h jumps across DST.
const iso = date => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
const add = (value, days) => { const d = new Date(`${value}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0,10); };
const valid = value => /^\d{4}-\d{2}-\d{2}$/.test(value || '') && !Number.isNaN(Date.parse(value)) && new Date(`${value}T12:00:00Z`).toISOString().slice(0,10) === value;
export const dateLabel = value => new Intl.DateTimeFormat('en-GB', { timeZone:'Europe/London', weekday:'long', day:'numeric', month:'long', year:'numeric' }).format(new Date(`${value}T12:00:00Z`)).replace(',', '');
export function eventWeekWindow(text, now = new Date()) {
  const q = String(text).toLowerCase();
  const today = iso(now);
  const day = new Date(`${today}T12:00:00Z`).getUTCDay();
  const monday = add(today, -((day + 6) % 7));
  const nextDay=q.match(/\bnext (saturday|sunday)\b/);
  if(nextDay && !/\b(?:this week|next week)\b/.test(q)) {
    const target=nextDay[1]==='saturday'?6:0;
    const offset=(target-day+7)%7 || 7;
    const date=add(today,offset);
    return {kind:'day',start:date,end:date,from:date,today};
  }
  if (!/\b(?:this week|next week|weekend|next (?:7|seven) days)\b/.test(q) && /\b(today|tomorrow)\b/.test(q)) {
    const date = /\btomorrow\b/.test(q) ? add(today,1) : today;
    return {kind:'day',start:date,end:date,from:date,today};
  }
  // Keep weekend requests on their existing dedicated path.
  if (/\bweekend\b/.test(q) && !/\b(?:this week|next week|(?:next|coming) (?:7|seven) days)\b/.test(q)) return null;
  if (/\bnext week\b/.test(q)) return {kind:'next-week',start:add(monday,7),end:add(monday,13),from:add(monday,7),today};
  if (/\b(?:next|coming) (?:7|seven) days\b/.test(q)) return {kind:'seven-days',start:today,end:add(today,6),from:today,today};
  if (/\bthis week\b/.test(q)) return {kind:'this-week',start:monday,end:add(monday,6),from:today,today};
  return null;
}
// A short type refinement inherits an explicit day. It never widens the
// calendar silently, and a weekday inside an existing week keeps that week.
export const musicEventRequest = text => /\b(?:music|gigs?|concerts?|jazz|choirs?|blues|orchestras?)\b/i.test(String(text || ''));
export const musicEventCard = card => Array.isArray(card.categories)&&card.categories.some(c=>/^music$/i.test(c)) || /\b(?:music|concerts?|choirs?|jazz|blues|rhythm|orchestras?|gigs?|recitals?|bands?|singing|opera)\b/i.test([card.title,card.category,card.description].filter(Boolean).join(' '));
export function eventDiscoveryWindow(text, storedWeek, now = new Date()) {
  const explicit = eventWeekWindow(text,now);
  if (explicit) return explicit;
  const q = String(text || '').trim();
  const weekday = q.match(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i)?.[1]?.toLowerCase();
  if (weekday && (!storedWeek || storedWeek.kind === 'day') && q.split(/\s+/).length <= 14) {
    const today=iso(now),day=new Date(`${today}T12:00:00Z`).getUTCDay();
    const target=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'].indexOf(weekday);
    const date=add(today,(target-day+7)%7);
    return {kind:'day',start:date,end:date,from:date,today};
  }
  if (storedWeek?.kind === 'day' && musicEventRequest(q) && q.split(/\s+/).length <= 10
      && !/\b(?:week|weekend|upcoming|coming|elsewhere|instead|today|tomorrow)\b/i.test(q)) return {...storedWeek};
  return null;
}
export function confirmedDayCards(cards, window, musicOnly = false) {
  return cards.filter(card => {
    const occurs = !card.ongoing && ((card.startDate === window.start && (card.endDate || card.startDate) === window.start)
      || card.occurrenceDates?.includes(window.start));
    return occurs && (!musicOnly || musicEventCard(card));
  }).map(card => ({...card,startDate:window.start,endDate:window.start,occurrenceDates:[window.start],dates:[window.start]}));
}

// Exact title + date range + event slug across the district and venue source
// identifies one event even when one listing omits its clock. Distinct times
// or different slugs stay separate; a child session is never its parent event.
export function reconcileWeekCards(cards,window=null) {
  const normal = value => String(value || '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const venue=value=>/^(?:nostell(?: national trust)?|national trust nostell)$/.test(normal(value))?'nostell':normal(value);
  const dates=card=>(card.occurrenceDates?.length?card.occurrenceDates:card.startDate===card.endDate?[card.startDate]:[]).filter(d=>!window||d>=window.from&&d<=window.end).sort();
  const nationalTrustPair=(a,b)=>[a,b].includes('nationaltrust.org.uk')&&[a,b].includes('experiencewakefield.co.uk');
  const identity = card => {
    try {
      const u = new URL(card.sourceUrl || card.url);
      const host = u.hostname.replace(/^www\./, '');
      const slug = host === 'experiencewakefield.co.uk' ? u.pathname.match(/^\/event\/([^/]+)/)?.[1]
        : host === 'wxwakefield.co.uk' ? u.searchParams.get('event') : null;
      return { host, slug:slug?.toLowerCase() || null, url:u.origin + u.pathname + u.search };
    } catch { return {}; }
  };
  const result = [];
  for (const card of cards) {
    const id = identity(card);
    const previous = result.find(other => {
      const prior = identity(other);
      const sameSource = id.url && prior.url === id.url;
      const crossSource = id.slug && id.slug === prior.slug && prior.host !== id.host
        && ['experiencewakefield.co.uk','wxwakefield.co.uk'].includes(id.host)
        && ['experiencewakefield.co.uk','wxwakefield.co.uk'].includes(prior.host);
      const a=card.startTime || card.start, b=other.startTime || other.start;
      // National Trust UUIDs cannot share the aggregator's slug. Reconcile
      // only the known Nostell aliases and equal, clock-verified occurrences
      // inside the requested window. Catalogue review IDs stay unchanged.
      const published=dates(card),otherDates=dates(other);
      const sameNostellSession=nationalTrustPair(id.host,prior.host)&&venue(card.venue)==='nostell'&&venue(other.venue)==='nostell'
        && published.length&&JSON.stringify(published)===JSON.stringify(otherDates)
        && published.every(date=>{const x=timesForCard({...card,dates:[date]}),y=timesForCard({...other,dates:[date]});return x.start&&x.end&&x.start===y.start&&x.end===y.end;})
        && !(card.priceStatus&&other.priceStatus&&card.priceStatus!=='unknown'&&other.priceStatus!=='unknown'&&card.priceStatus!==other.priceStatus)
        && !(card.priceRaw&&other.priceRaw&&card.priceRaw!==other.priceRaw);
      if(sameNostellSession&&normal(card.title)===normal(other.title))return true;
      return (sameSource || crossSource) && normal(card.title) === normal(other.title)
        && (card.startDate === other.startDate || card.endDate === other.endDate && (!card.startDate || !other.startDate)) && card.endDate === other.endDate
        && !(a && b && a !== b);
    });
    if (!previous) { result.push({...card}); continue; }
    const primary = nationalTrustPair(id.host,identity(previous).host) ? id.host==='nationaltrust.org.uk'?card:previous : id.host === 'experiencewakefield.co.uk' ? card : previous;
    const fallback = primary === card ? previous : card;
    Object.assign(previous, {...fallback,...primary,
      startDate:primary.startDate || fallback.startDate,
      ongoing:!(primary.startDate || fallback.startDate) && (primary.ongoing || fallback.ongoing),
      availability:card.availability === 'sold-out' || previous.availability === 'sold-out' ? 'sold-out' : primary.availability,
      start:primary.start || primary.startTime || fallback.start || fallback.startTime || null,
      startTime:primary.startTime || primary.start || fallback.startTime || fallback.start || null,
      end:primary.end || primary.endTime || fallback.end || fallback.endTime || null,
      endTime:primary.endTime || primary.end || fallback.endTime || fallback.end || null});
  }
  return result;
}

// A published end clock is usable only for its civil end date. Do not infer
// closing times from a start clock or apply one session clock to a long run.
function endedToday(card, now) {
  const endDate = card.endDate || card.startDate;
  const finish = card.endTime || card.end;
  const start = card.startTime || card.start;
  if (card.ongoing || card.startDate !== endDate || endDate !== iso(now)) return false;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(finish || '')) return false;
  if (start && finish <= start) return false; // Overnight or ambiguous clock.
  const clock = new Intl.DateTimeFormat('en-GB', { timeZone:'Europe/London', hour:'2-digit', minute:'2-digit', hourCycle:'h23' }).format(now);
  return finish <= clock;
}
export function selectWeekCards(cards, window, now = new Date(), prefer = (card) => false) {
  // What the visitor asked for by name keeps its place in the ten-card list.
  const wanted = (a, b) => Number(prefer(b)) - Number(prefer(a));
  const validCards = groupPublishedOccurrences(reconcileWeekCards(cards,window).filter(card=>!endedToday(card,now))).filter(card => {
    const end = card.endDate || card.startDate;
    const ongoing = card.ongoing === true;
    const sourced = card.title && card.venue && /^https:\/\//.test(card.sourceUrl || card.url || '');
    if (endedToday(card, now)) return false;
    if (!sourced || !valid(end) || end < window.from || card.availability === 'sold-out' || ['cancelled','postponed'].includes(card.status)) return false;
    // Ongoing listings have an unknown start. Include them while the published end is still ahead.
    if (ongoing) return true;
    return valid(card.startDate) && end >= card.startDate && card.startDate <= window.end;
  }).sort((a,b)=>(a.startDate || a.endDate || '').localeCompare(b.startDate || b.endDate || '') || a.title.localeCompare(b.title));
  const scheduled = validCards.filter(card => !card.ongoing && card.startDate === (card.endDate || card.startDate));
  const runs = validCards.filter(card => card.ongoing || card.startDate !== (card.endDate || card.startDate)).sort((a,b)=>{
    const finite=card=>!card.ongoing&&card.startDate>=window.start&&card.endDate<=window.end;
    // A run with a published session in the period beats one with none.
    const sessions=card=>Boolean(card.occurrenceDates?.some(day=>day>=window.from&&day<=window.end));
    return wanted(a,b)||Number(sessions(b))-Number(sessions(a))||Number(finite(b))-Number(finite(a))||(a.endDate||'').localeCompare(b.endDate||'');
  });
  // A long run must not crowd every dated weekday event out of a ten-card list.
  // Reserve a small mix of ongoing venues, then round-robin the scheduled dates.
  const selectedRuns = [];
  for (const card of runs) {
    if (!selectedRuns.some(other => other.venue === card.venue)) selectedRuns.push(card);
    if (selectedRuns.length === 2) break;
  }
  // A single day has few dated events, so it can show more of what is running.
  const runLimit = window.kind === 'day' ? 6 : 3;
  const groups = [...new Set(scheduled.map(card => card.startDate))].sort().map(date => scheduled.filter(card => card.startDate === date).sort((a,b)=>wanted(a,b)||Number(a.availability === 'sold-out')-Number(b.availability === 'sold-out') || (a.startTime || a.start || '99:99').localeCompare(b.startTime || b.start || '99:99') || a.title.localeCompare(b.title)));
  const selected = [];
  for (let round = 0; selected.length < 10 - selectedRuns.length; round++) {
    let added = false;
    for (const group of groups) {
      if (group[round] && selected.length < 10 - selectedRuns.length) { selected.push(group[round]); added = true; }
    }
    if (!added) break;
  }
  selected.push(...selectedRuns);
  // On a single day, hear from different venues before repeating one.
  if (window.kind === 'day') for (const card of runs) {
    if (selected.length === 10 || selected.filter(item => runs.includes(item)).length === runLimit) break;
    if (!selected.some(item => runs.includes(item) && item.venue === card.venue)) selected.push(card);
  }
  for (const card of runs) {
    if (selected.length === 10 || selected.filter(item => runs.includes(item)).length === runLimit) break;
    if (!selected.includes(card)) selected.push(card);
  }
  return selected.sort((a,b)=>{
    const ar=a.startDate !== (a.endDate || a.startDate),br=b.startDate !== (b.endDate || b.startDate);
    return Number(ar)-Number(br)||(a.startDate || a.endDate || '').localeCompare(b.startDate || b.endDate || '')||a.title.localeCompare(b.title);
  });
}

// A carol-specific event outranks a wider concert that also includes carols.
export const dedicatedCarolCard = card => /\b(?:carols?|choir|choral|consort)\b/i.test(card.title || '');
export function selectCarolCards(cards, window, now = new Date()) {
  const primary = selectWeekCards(cards.filter(dedicatedCarolCard), window, now);
  if (primary.length >= 10) return primary;
  const additional = selectWeekCards(cards.filter(card => !dedicatedCarolCard(card)), window, now);
  return [...primary, ...additional.slice(0, 10 - primary.length)];
}

// Combine separately published dates for the same event before taking the
// shortlist. Every occurrence comes from a dated record, never a guessed run.
function groupPublishedOccurrences(cards) {
  const groups=new Map(),other=[];
  for(const card of cards){
    if(card.parser==='theatre-session'||card.ongoing||!valid(card.startDate)||card.startDate!==(card.endDate||card.startDate)){other.push(card);continue;}
    const key=JSON.stringify([card.title,card.venue,card.sourceUrl||card.url,card.priceStatus,card.priceRaw,card.status,card.availability,card.familyVerified,card.minAge,card.maxAge]);
    if(!groups.has(key))groups.set(key,[]);groups.get(key).push(card);
  }
  for(const entries of groups.values()){
    const dates=[...new Set(entries.map(c=>c.startDate))].sort();
    if(dates.length<2||dates.length>30){other.push(...entries);continue;}
    const sessions=entries.flatMap(card=>{const t=timesForCard({...card,dates:[card.startDate]});return t.start&&t.end?[{date:card.startDate,start:t.start,end:t.end}]:[];});
    other.push({...entries[0],startDate:dates[0],endDate:dates.at(-1),occurrenceDates:dates,sessionTimes:sessions,start:null,end:null,startTime:null,endTime:null});
  }
  return other;
}
export const weeklyNextWeekPrompt = window => window?.kind === 'this-week' && window.today === window.end
  ? 'Would you like me to check what’s on next week?' : '';

export const marketCard = card => /\b(?:market|fair)\b/i.test(card.title || '') || Boolean(card.categories?.some(c => /^(?:christmas[- ])?market$/i.test(c)));

// Four or more days in a row with the same clock read better as one range.
function sessionRange(days, clocks) {
  if (days.length < 4 || new Set(clocks).size !== 1 || days.some((day, i) => i && add(days[i-1], 1) !== day)) return '';
  return `Daily from ${dateLabel(days[0])} to ${dateLabel(days.at(-1))}${clocks[0] ? ' ' + clocks[0] : ''}`;
}

export function formatWeekCards(cards, window, options = {}) {
  const period = `${dateLabel(window.start)} to ${dateLabel(window.end)}`;
  const intro = window.kind === 'this-week' ? `This week runs from ${period}. Here’s what’s coming up from ${dateLabel(window.from)}.`
    : window.kind === 'seasonal' ? `From ${period}:` : window.kind === 'next-week' ? `Next week means ${period}.` : window.kind === 'weekend' ? `This weekend is ${period}.` : window.kind === 'day' ? `For ${dateLabel(window.start)}:` : `The next seven days means ${period}, including today.`;
  const nextWeekPrompt = weeklyNextWeekPrompt(window);
  const closing = nextWeekPrompt ? `\n\n${nextWeekPrompt}` : '';
  if (!cards.length) return `${intro}\n\nI couldn't verify any matching ${options.musicOnly ? 'music ' : ''}event listings from the current sources I checked. This does not mean there are no events.${closing}`;
  const display = [...cards].sort((a,b) => {
    const first = card => (options.carols
      ? (card.occurrenceDates || []).filter(day => day >= window.from && day <= window.end && (!card.dates?.length || card.dates.includes(day))).sort()[0]
      : (card.occurrenceDates || []).find(day => day >= window.from && day <= window.end)) || card.startDate || card.endDate;
    return Number(a.ongoing === true) - Number(b.ongoing === true) ||
      (options.carols ? Number(dedicatedCarolCard(b)) - Number(dedicatedCarolCard(a)) : 0) ||
      String(first(a)).localeCompare(String(first(b))) || (a.startTime || a.start || '99:99').localeCompare(b.startTime || b.start || '99:99');
  });
  // Keep sessions separately selectable, but don't repeat the same show's
  // heading and booking link for each performance on the same day.
  const shownSessions = new Set();
  const distinct = display.filter(card => {
    if (card.parser !== 'theatre-session') return true;
    const key=JSON.stringify([card.title,card.venue,card.startDate,card.sourceUrl]);
    if(shownSessions.has(key))return false;
    shownSessions.add(key);return true;
  });
  const lines = distinct.map(card => {
    const end = card.endDate || card.startDate;
    const ongoing = card.ongoing === true;
    const run = !ongoing && end !== card.startDate;
    const sessions = [...new Set(card.occurrenceDates || [])].filter(day => valid(day) && day >= window.from && day <= window.end && (!card.dates?.length || card.dates.includes(day)));
    const datedClocks = Boolean(card.sessionTimes?.length);
    const sessionClocks = sessions.map(day=>{const t=timesForCard({...card,dates:[day]});return datedClocks&&t.start?t.start+(t.end?'–'+t.end:''):'';});
    const sessionDetails = sessions.map((day,i)=>dateLabel(day)+(sessionClocks[i]?' '+sessionClocks[i]:''));
    const [only] = [...new Set(sessions.map(day=>{const t=timesForCard({...card,dates:[day]});return t.start?t.start+(t.end?'–'+t.end:''):'';}))];
    const sharedClock = !datedClocks && sessions.length ? '' : only;
    const range = sessionRange(sessions, datedClocks ? sessionClocks : sessions.map(() => sharedClock));
    const date = ongoing
      ? `Ongoing until ${dateLabel(end)}. Check the event page for individual session dates and times.`
      : run && sessions.length ? range || (sessionDetails.length > 2 ? sessionDetails.slice(0,-1).join(', ') + ' and ' + sessionDetails.at(-1) : sessionDetails.join(' and ')) : run ? `Published run: ${dateLabel(card.startDate)} to ${dateLabel(end)}. Check the event page for individual session dates and times.` : dateLabel(card.startDate);
    // Times and prices are optional fields, never interpolated as empty placeholders.
    const {start,end:finish} = timesForCard({...card,dates:sessions.length?sessions:card.dates});
    const clock = value => typeof value === 'string' && /^\d{1,2}:\d{2}$/.test(value);
    const performances=card.parser==='theatre-session'?display.filter(other=>other.title===card.title&&other.venue===card.venue&&other.startDate===card.startDate&&other.sourceUrl===card.sourceUrl&&clock(other.startTime||other.start)):[];
    const sharedLabel=performances.length&&performances.every(p=>p.sessionLabel==='BSL signed')?'BSL signed':null;
    const listedTimes=performances.map(p=>(p.startTime||p.start)+(!sharedLabel&&p.sessionLabel==='BSL signed'?' (BSL signed)':''));
    const theatreTimes=performances.length?'Starts '+[...new Set(listedTimes)].join(' or ')+(sharedLabel?' · '+sharedLabel:''):'';
    const citySingle = options.cityCards && window.kind === 'day' && !ongoing && (!run || sessions.length===1);
    const time = card.timeConflict ? 'Listed times disagree; check with the organiser' : theatreTimes ? theatreTimes : (citySingle || !(run && sessions.length && datedClocks)) && !ongoing && (!run || sessions.length) && clock(start) && (!clock(finish) || finish >= start) ? (clock(finish) ? `${start}–${finish}` : `Starts ${start}`) : '';
    const price = options.showPrice && options.priceLabel ? options.priceLabel(card) : '';
    const availability = card.availability === 'sold-out' ? 'Listed as sold out. Check the event page for any returns or drop-in arrangements.' : '';
    let childAge = "";
    if ((options.cityCards || options.showFamilyAge) && card.familyVerified) {
      if (card.ageEvidence && /^(?:ages?|aged|all ages)\b/i.test(card.ageEvidence))
        childAge = card.ageEvidence.replace(/^aged/i,"Ages");
      // Signed follow-ups retain the parsed bounds, not the raw source copy.
      else if (Number.isInteger(card.minAge))
        childAge = Number.isInteger(card.maxAge) ? `Ages ${card.minAge}–${card.maxAge}` :
          card.minAge === 0 ? "All ages" : `Ages ${card.minAge}+`;
    }
    const meta = [card.venue,citySingle ? '' : date,time,price,childAge,availability].filter(Boolean).join(' · ');
    const source=card.sourceUrl || card.url;
    const label=options.cityCards ? (card.parser==='theatre-session' ? 'Check tickets' : 'Official event details') : 'Event details';
    return `${options.cityCards?`**${card.title}**`:card.title}\n${meta}${source?`\n[${label}](${source})`:''}`;
  });
  if (options.brief && window.kind !== 'day' && window.kind !== 'weekend') return briefWeek(distinct, lines, window, intro, closing, display);
  const allDated = lines.map((line,i)=>({line,card:distinct[i]})).filter(({card})=>!card.ongoing);
  const dated = options.limit ? allDated.slice(0, options.limit) : allDated;
  const ongoing = lines.filter((_, index) => distinct[index].ongoing);
  const lead = options.carols ? dated.filter(({card})=>dedicatedCarolCard(card)) : dated;
  const extras = options.carols ? dated.filter(({card})=>!dedicatedCarolCard(card)) : [];
  const sections = [
    lead.map(({line})=>line).join('\n\n'),
    extras.length ? 'Other concerts that include carols\n\n'+extras.map(({line})=>line).join('\n\n') : '',
    !dated.length ? 'I couldn’t verify any remaining one-day events for this period.' : '',
    ongoing.length ? 'Longer-running listings\nThese published runs overlap the period. Opening days and individual sessions are not confirmed, so check before planning a visit.\n\n' + ongoing.join('\n\n') : '',
  ].filter(Boolean);
  const shortage = options.limit && allDated.length < options.limit && dated.length ? '\n\nI couldn’t verify a second option that matches your request.' : '';
  return `${intro}\n\n${sections.join('\n\n')}${shortage}\n\nThis is a shortlist from the published listings I could check, so there may be others.${closing}`;
}
// A week answer on a phone: today first, then markets, then a few other picks.
const MORE_PICKS = 6;
function briefWeek(display, lines, window, intro, closing, cardsOnDate=display) {
  const today = window.today;
  const onToday = card => Boolean(today) && today >= window.from && today <= window.end && !card.ongoing
    && (card.occurrenceDates?.includes(today) || (card.startDate === today && (card.endDate || card.startDate) === today));
  const todayLine = (card) => {
    const {start,end} = timesForCard({...card,dates:[today]});
    const later = card.occurrenceDates?.some(day => day > today && day <= window.end);
    const sameShow=card.parser==='theatre-session' ? cardsOnDate.filter(c=>c.title===card.title&&c.venue===card.venue&&c.sourceUrl===card.sourceUrl&&c.startDate===today) : [];
    const sessionStarts=[...new Set(sameShow.map(c=>c.startTime||c.start).filter(Boolean))].sort();
    const meta = [card.venue, 'Today' + (sessionStarts.length ? ' · Starts '+sessionStarts.join(' or ') : start ? ' ' + start + (end ? '–' + end : '') : ''), later ? 'also on later dates this period' : ''].filter(Boolean).join(' · ');
    return `${card.title}\n${meta}\n[Event details](${card.sourceUrl || card.url})`;
  };
  const entries = display.map((card, i) => ({card, line: lines[i]}));
  const todays = entries.filter(e => onToday(e.card));
  const markets = entries.filter(e => !todays.includes(e) && marketCard(e.card));
  const others = entries.filter(e => !todays.includes(e) && !markets.includes(e));
  const shown = others.slice(0, MORE_PICKS);
  const hidden = others.length - shown.length;
  const section = (title, list) => list.length ? `${title}\n\n${list.join('\n\n')}` : '';
  const dated = shown.filter(e => !e.card.ongoing), running = shown.filter(e => e.card.ongoing);
  const sections = [
    section('Today', todays.map(e => todayLine(e.card))),
    section(window.kind !== 'this-week' ? 'Markets' : todays.some(e => marketCard(e.card)) ? 'More markets this week' : 'Markets this week', markets.map(e => e.line)),
    section(todays.length || markets.length ? 'Also coming up' : 'Coming up', dated.map(e => e.line)),
    running.length ? 'Longer-running listings\nThese published runs overlap the period. Opening days and individual sessions are not confirmed, so check before planning a visit.\n\n' + running.map(e => e.line).join('\n\n') : '',
  ].filter(Boolean);
  const more = hidden ? `I’ve kept this short. There ${hidden === 1 ? 'is 1 more listing' : `are ${hidden} more listings`}, so say “show me the rest” to see everything.` : 'This is a shortlist from the published listings I could check, so there may be others.';
  return `${intro}\n\n${sections.join('\n\n')}\n\n${more}${closing}`;
}
export function cleanMissingEventFields(reply) {
  return String(reply || '')
    .replace(/\(\s*[,;]?\s*\)/g,'')
    .replace(/\bfrom\s*(?=[—–.,;\n]|$)/gi,'')
    .replace(/,\s*\)/g,')')
    .replace(/\s+([,.!?])/g,'$1')
    .replace(/[ \t]{2,}/g,' ')
    .replace(/,\s*([—–])/g,' $1')
    .replace(/\n{3,}/g,'\n\n').trim();
}

// Only short refinements or explicit references stay attached to a stored list.
// New topics and new date windows must be handled as fresh requests.
export function wakefieldCityScope(text) {
  return /\b(?:wakefield city|city centre|city center|city itself)\b/i.test(text) && !/\b(?:castleford|pontefract|ossett|horbury|normanton|leeds)\b/i.test(text) ? 'Wakefield city' : null;
}
export function weeklyFollowUp(text) {
  const q=String(text || '').toLowerCase().trim();
  if (eventWeekWindow(q) || /\b(?:weekend|today|tomorrow|tonight|next|coffee|food|lunch|dinner|parking|transport|bus|train|pharmacy)\b/.test(q)) return null;
  const area=wakefieldCityScope(q);
  if(q.split(/\s+/).length>12 && !/\b(those|them|these|that list)\b/.test(q)) return null;
  const family=/\b(kids?|children|families|family)\b/.test(q);
  const reset=/\b(full list|whole list|show all|all again|start again|reset)\b/.test(q);
  const day=q.match(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/)?.[1] || null;
  const price=/\bfree\b/.test(q)?'free':/\b(paid|ticketed)\b/.test(q)?'paid':null;
  const showPrice=/\b(how much|prices?|costs?)\b/.test(q);
  const showTime=/\b(what time|times?|when do|when does|start)\b/.test(q);
  const musicOnly=musicEventRequest(q);
  const referenced=/\b(those|them|these|ones|that list|the list|they)\b/.test(q);
  if(!reset&&!day&&!price&&!showPrice&&!showTime&&!referenced&&!family&&!area&&!musicOnly)return null;
  return {reset,day,price,showPrice,showTime,family,...(musicOnly?{musicOnly:true}:{}),...(area?{area}:{}),unsupported:/\b(toddlers?|teens?|wheelchair|accessible|dogs?|indoors?|outdoors?|cheap|budget)\w*\b/.test(q)||(!reset&&!day&&!price&&!showPrice&&!showTime&&!family&&!area&&!musicOnly)};
}

// A district listing is not evidence of a city location. Use named city
// venues only, and leave unfamiliar venues out rather than guessing.
export function eventInWakefieldCity(card) {
  const venue=String(card.venue || '');
  if (/\b(?:castleford|pontefract|ossett|horbury|normanton|nostell|sculpture park|coal mining|knottingley|glasshoughton)\b/i.test(venue)) return false;
  return /\b(?:wakefield city centre|wakefield exchange|wx wakefield|wakefield cathedral|wakefield museum|wakefield library|wakefield town hall|the art house|hepworth wakefield|theatre royal wakefield|trinity walk|the ridings|tileyard north|wakefield one|cathedral precinct|thornes park|clarence park)\b/i.test(venue);
}
export function weekdayInWindow(day,window) {
  const index=['monday','tuesday','wednesday','thursday','friday','saturday','sunday'].indexOf(day);
  if(index<0)return null;
  // Seven-day rolling windows may start on any weekday.
  const startDay=(new Date(`${window.start}T12:00:00Z`).getUTCDay()+6)%7;
  const value=add(window.start,(index-startDay+7)%7);
  return value<=window.end?value:null;
}
