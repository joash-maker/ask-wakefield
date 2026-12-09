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
