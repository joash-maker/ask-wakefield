export const councilHome = 'https://www.wakefield.gov.uk/';
export const councilSignpost = 'Ask Wakefield is independent. For help with council services, visit [Wakefield Council](' + councilHome + ').';

export function isCouncilService(question) {
  const q = question.trim();
  return /^(?:wakefield council|where can i find wakefield council services|(?:wakefield )?council (?:services?|contact)|local services?|contact (?:wakefield |the )?council|help me with a wakefield local service such as\b.*)[?.!\s]*$/i.test(q)
    || /\b(?:council tax|business rates|planning permission|planning applications?|building control|council housing|housing benefit|blue badges?|parking (?:permits?|fines?|tickets?|penalty)|council (?:parking|car parks?)|residents[’']? parking|school admissions?|electoral register|fly[- ]tipping|potholes?|roadworks|road works|streetworks|street works|road closures?|bulky (?:waste|items?|collection)|household waste|recycling cent(?:re|er)s?|refuse collection)\b/i.test(q)
    || /\b(?:damaged pavements?|collect (?:a |my |our )?(?:sofa|mattress))\b/i.test(q)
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
  if (!/\b(?:bulky (?:waste|items?|collection)|collect (?:a |my |our )?(?:sofa|mattress))\b/i.test(q) && (/\bbins?\b/i.test(q) || /\b(?:missed|uncollected)\s+(?:refuse |rubbish )?collection\b/i.test(q))) {
    const report = /\b(?:missed|uncollected)\b|\b(?:not|never|wasn[’']t|weren[’']t|hasn[’']t|haven[’']t|didn[’']t|did not)\s+(?:been )?(?:collect(?:ed)?|empt(?:y|ied)|pick(?:ed)? up)\b/i.test(q);
    const dates = /\b(?:when|what day|schedule|dates?|due)\b/i.test(q);
    if (!report || dates) links.push(collection);
    if (report) links.push(missed);
    reply='Wakefield Council: '+links.map(link).join(' · ')+'.';
    if (links.includes(collection)) reply+=' Collection days vary by address. Enter your full postcode or house number and street on the council page to check your next waste and recycling dates, including any holiday changes.';
  } else if (/\b(?:potholes?|damaged pavements?)\b/i.test(q)) {
    links.push(['Report potholes or damaged pavements', councilHome+'roads-and-travel/roads/highway-maintenance/potholes-and-damaged-pavements']);
    reply='Use '+link(links[0])+'. The council asks for the street, nearby landmark and position of the damage, plus a photo if safe to take. For an immediate road hazard, call Wakefield Council on 0345 8 506 506 (24 hours). Do not enter your personal details here.';
  } else if (/\b(?:bulky (?:waste|items?|collection)|collect (?:a |my |our )?(?:sofa|mattress))\b/i.test(q)) {
    links.push(['Request a bulky collection', councilHome+'bins-recycling-and-environmental-health/bins/request-a-bulky-collection/']);
    reply='Wakefield Council lists £35 per collection for up to three eligible household items. '+link(links[0])+', check the accepted-items list and current charge, then select the items and pay on the official form. This is for household waste, not business waste. Do not enter payment details here.';
  } else if (/\bblue badges?\b/i.test(q) && /\b(?:park|parking|car parks?)\b/i.test(q) && !/\b(?:apply|application|renew|replace|cost of a|fee for a)\b/i.test(q)) {
    links.push(['Parking with a Blue Badge',councilHome+'roads-and-travel/parking/parking-with-a-blue-badge']);
    reply='Check '+link(links[0])+' for the council rules. The council lists free parking in its pay-and-display car parks for valid badge holders, but normal charges at Merchant Gate and restrictions in permit-only car parks. Check signs and the individual operator before parking.';
  } else if (/\bblue badges?\b/i.test(q)) {
    links.push(['Apply for or renew a Blue Badge',councilHome+'roads-and-travel/parking/apply-for-a-blue-badge/']);
    reply='Use '+link(links[0])+' to check eligibility and follow the official application link. The council lists a £10 administration fee for successful applications and up to 12 weeks for the process. Prepare proof of identity, proof of address and a recent photo for the official application. For help, call 0345 8 506 506. Do not enter documents or personal details here.';
  } else if (/\b(?:roadworks|road works|streetworks|street works|road closures?)\b|\b(?:road|street|lane)\s+clos(?:ed|ing)\b|\b(?:is|are)\s+[^?]{2,70}\b(?:road|street|lane)\s+(?:closed|blocked)\b/i.test(q)) {
    links.push(roads);
    reply='I can’t confirm live road closures. '+link(roads)+' on the council website.';
  } else {
    links.push(['Wakefield Council',councilHome]);
    reply=councilSignpost;
  }
  return {reply,links};
}
