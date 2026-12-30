export const councilHome = 'https://www.wakefield.gov.uk/';
export const councilSignpost = 'Ask Wakefield is independent. For help with council services, visit [Wakefield Council](' + councilHome + ').';

export function isCouncilService(question) {
  const q = question.trim();
  return /^(?:wakefield council|where can i find wakefield council services|(?:wakefield )?council (?:services?|contact)|local services?|contact (?:wakefield |the )?council|help me with a wakefield local service such as\b.*)[?.!\s]*$/i.test(q)
    || /\b(?:council tax|business rates|planning permission|planning applications?|building control|council housing|housing benefit|blue badges?|parking (?:permits?|fines?|tickets?|penalty)|council (?:parking|car parks?)|residents[’']? parking|school admissions?|electoral register|fly[- ]tipping|potholes?|roadworks|road works|streetworks|street works|road closures?|bulky waste|household waste|recycling cent(?:re|er)s?|refuse collection)\b/i.test(q)
    || /\b(?:bins?|recycling)\b/i.test(q) && (/^(?:bins?|bin collection|recycling)[?.!\s]*$/i.test(q) || /\b(?:collection|collected|collect|empt(?:y|ied)|missed|when|what day|what colour|schedule|put (?:the |my |our )?bins? out|replacement|report|request|pick(?:ed)? up|due)\b/i.test(q))
    || /\b(?:road|street|lane)\s+(?:closures?|clos(?:ed|ing))\b|\b(?:is|are)\s+[^?]{2,70}\b(?:road|street|lane)\s+(?:closed|blocked)\b/i.test(q)
    || /\b(?:phone number|contact details|how (?:can|do) i (?:call|contact|complain)|reach someone|speak to someone)\b/i.test(q) && /\b(?:the|wakefield) council\b/i.test(q)
    || /\b(?:my|local|ward) councillor\b|\b(?:renew|return|borrow)\b.*\b(?:library|books?)\b/i.test(q);
}

const collection = ['Check bin collection dates', 'https://www.wakefield.gov.uk/bincollections'];
const missed = ['Report a missed bin collection', 'https://www.wakefield.gov.uk/bins-recycling-and-environmental-health/bins/report-a-missed-bin-collection'];
const roads = ['Check Wakefield roadworks and closures', 'https://www.wakefield.gov.uk/roads-and-travel/roads/streetworks/roadworks-closures-and-highway-licensing'];
const link = ([label,url]) => '[' + label + '](' + url + ')';

export function councilGuidance(q) {
  if (!isCouncilService(q)) return null;
  if (/^help me with a wakefield local service such as\b/i.test(q))
    return {reply:councilSignpost,links:[['Wakefield Council',councilHome]]};
  const links=[];
  let reply;
  if (/\bbins?\b/i.test(q) || /\b(?:missed|uncollected)\s+(?:refuse |rubbish )?collection\b/i.test(q)) {
    const report = /\b(?:missed|uncollected)\b|\b(?:not|never|wasn[’']t|weren[’']t|hasn[’']t|haven[’']t|didn[’']t|did not)\s+(?:been )?(?:collect(?:ed)?|empt(?:y|ied)|pick(?:ed)? up)\b/i.test(q);
    const dates = /\b(?:when|what day|schedule|dates?|due)\b/i.test(q);
    if (!report || dates) links.push(collection);
    if (report) links.push(missed);
    reply='Wakefield Council: '+links.map(link).join(' · ')+'.';
    if (links.includes(collection)) reply+=' Collection days vary by address. Enter your full postcode or house number and street on the council page to check your next waste and recycling dates, including any holiday changes.';
  } else if (/\b(?:roadworks|road works|streetworks|street works|road closures?)\b|\b(?:road|street|lane)\s+clos(?:ed|ing)\b|\b(?:is|are)\s+[^?]{2,70}\b(?:road|street|lane)\s+(?:closed|blocked)\b/i.test(q)) {
    links.push(roads);
    reply='I can’t confirm live road closures. '+link(roads)+' on the council website.';
  } else {
    links.push(['Wakefield Council',councilHome]);
    reply=councilSignpost;
  }
  return {reply,links};
}
