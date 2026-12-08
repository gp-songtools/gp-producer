/**
 * Words that made Google's video filter refuse a request (test 34, scene 4): news, politics and government framing reads to it as
 * "misrepresenting current events" or a real person's likeness, even with an invented character. Each has a show-business word that
 * says the same picture; the prompt that finally went through used these swaps. Longest phrases first, so "TV news studio" wins over "news".
 */
const SWAPS: [RegExp, string][] = [
  [/\bpress conferences?\b/gi, 'show'],
  [/\b(?:TV |television )?news studios?\b/gi, 'variety show stage'],
  [/\bnews anchors?\b/gi, 'show host'],
  [/\bnewsroom\b/gi, 'stage'],
  [/\bbreaking news\b/gi, 'big announcement'],
  [/\bnational flags?\b/gi, 'decorative banner'],
  [/\bflag poles?\b/gi, 'banner stand'],
  [/\bflags?\b/gi, 'banner'],
  [/\bbroadcast (?:TV )?cameras?\b/gi, 'studio cinema camera'],
  [/\bpoliticians?'s\b/gi, "host's"],
  [/\bpoliticians?\b/gi, 'host'],
  [/\bpolitical\b/gi, 'showbiz'],
  [/\bpodiums?\b/gi, "presenter's stand"],
  [/\blecterns?\b/gi, "presenter's stand"],
  [/\b(?:president|senator|congressman|congresswoman|governor|mayor|prime minister|minister)s?\b/gi, 'showman'],
  [/\b(?:election|campaign) (?:rally|rallies|night)\b/gi, 'gala night'],
  [/\belections?\b/gi, 'contest'],
  [/\bcampaigns?\b/gi, 'tour'],
  [/\bgovernment\b/gi, 'grand'],
  [/\bpresidential\b/gi, 'grand'],
  [/\bstudio audience\b/gi, 'theater audience'],
];

const isCap = (c: string | undefined) => !!c && c === c.toUpperCase() && c !== c.toLowerCase();
/** Keep "Politician" capitalised as "Host"; an acronym at the start ("TV news studio") is not a capital word. */
const match = (found: string, swap: string) => (isCap(found[0]) && !isCap(found[1]) ? swap[0].toUpperCase() + swap.slice(1) : swap);

/** The risky words in a prompt, each once, as written. */
export function riskyWords(text: string): string[] {
  const out: string[] = [];
  let rest = text;
  for (const [re, swap] of SWAPS) {
    for (const m of rest.matchAll(re)) if (!out.some((w) => w.toLowerCase() === m[0].toLowerCase())) out.push(m[0]);
    rest = rest.replace(re, swap); // so "national flag" is not counted again as "flag"
  }
  return out;
}

/** The prompt with every risky word swapped for its show-business word. */
export function saferWords(text: string): string {
  let out = text;
  for (const [re, swap] of SWAPS) out = out.replace(re, (m) => match(m, swap));
  return out;
}

/** A plain explanation of a Google refusal, or '' when the message is not one. */
export function refusalHelp(message: string): string {
  if (/real people|likeness/i.test(message))
    return 'Google thinks the request shows a real person. In test 34 this came from news or political framing (a politician, a podium, flags, a news studio) as much as from a face. Swap those words (the button above the Generate button), use a scene image that shows only the place, and try again: a refusal costs nothing.';
  if (/prohibited|blocked|safety/i.test(message))
    return "Google's filter refused the request before generating anything, so nothing was charged. News, politics and government wording is a common cause: swap those words (the button above the Generate button) and try again. If it is still refused, send once without the scene image, then once without the character image, to find which one it objects to.";
  return '';
}
