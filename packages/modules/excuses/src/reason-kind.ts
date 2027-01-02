// The kind of a reason, guessed from what someone typed in English or Filipino (docs/adr/0110). It is only where the form's
// list starts: whoever writes the letter picks another, and theirs stays.

/** What a reason may be, for HR's records. */
export const CATEGORIES = ['Academic', 'Medical', 'Family emergency', 'School activity', 'Personal', 'Other'] as const;

type Kind = (typeof CATEGORIES)[number];

const words = (list: string) => new RegExp(`\\b(?:${list})\\b`, 'i');

const SOMEONE = 'mothers?|fathers?|mom|mama|mommy|dad|papa|daddy|parents?|brothers?|sisters?|siblings?|son|daughters?|child|children|kids?|baby|wife|husband|spouse|grand\\w+|lol[ao]|nanay|tatay|magulang|kapatid|anak|asawa|tit[ao]|aunt\\w*|uncle|cousins?|pinsan|relatives?|family|pamilya|kamag-anak';
const UNWELL = 'fever\\w*|flu|sick\\w*|ill|illness|unwell|feeling (?:well|good|okay|ok)|cough\\w*|colds?|headaches?|migraine|stomach\\w*|diarrhea|vomit\\w*|diz\\w+|pains?|painful|injur\\w+|hospital\\w*|confined|surgery|operation|stroke|dengue|covid\\S*|asthma\\w*|allerg\\w+|infect\\w+|\\w*lagnat\\w*|trangkaso|\\w*ubo|\\w*sipon|\\w*sakit|pakiramdam|\\w*hihilo|\\w*ospital';
const TROUBLE = `${UNWELL}|emergency|accident|critical|died|death`;
/** What may stand between a trouble and whose it is: "may sakit ang nanay ko", "the death of my uncle". */

const WHOSE = '(?:\\s+(?:of|in|for|my|our|the|ang|ng|ni|si|yung|iyong|po|aking|ko))*\\s+';

// In this order: the first that fits is the kind.
const SAYS: readonly (readonly [Kind, RegExp])[] = [
  ['Family emergency', words('family emergency|funeral|burial|bereave\\w*|passed away|libing|lamay|namatay\\w*|pumanaw')],
  ['Family emergency', new RegExp(`\\b(?:${SOMEONE})\\b[^.,;]{0,30}\\b(?:${TROUBLE})\\b|\\b(?:${TROUBLE})${WHOSE}(?:${SOMEONE})\\b`, 'i')],
  // Anyone else's day, or taking them somewhere: a wedding, a graduation, a check-up.
  ['Personal', new RegExp(`\\b(?:my|our|ang|ng|ni)\\s+(?:\\w+\\s+)?(?:${SOMEONE})(?:['’]s?)?\\s+(?:\\w+\\s+)?(?:wedding|birthday|graduation|recognition|kasal|binyag|kaarawan|to the)\\b`, 'i')],
  ['Medical', words(`${UNWELL}|doctor\\S*|dentist\\S*|dental|tooth\\w*|clinic|check-?\\s?up|medical|x-?ray|therapy|doktor|dentista`)],
  ['Academic', words('thesis|defen[cs]e|exam\\w*|quiz\\w*|midterms?|finals|capstone|graduat\\w+|enrol\\w*')],
  ['School activity', words('\\w*fest|intramurals?|foundation day|seminar|workshop|field trip|educational tour|competition|contest|tournament|student council|rehears\\w+|varsity|ceremony|school (?:event|activit\\w+|program)|paligsahan')],
  ['Academic', words('class|classes|lecture|academic|research|professor|recitation|registrar|requirements?|school|university|college|campus|klase|eskwela\\w*|paaralan|pagsusulit')],
  ['Personal', words('personal|wedding|birthday|anniversary|errands?|passport|licen[cs]e|visa|appointment|bank|travel\\w*|vacation|trip|flight|moving|kasal|binyag|kaarawan|lakad|family|pamilya')],
];

/** The kind of the first of these that says one, or Other. */
export function kindOfReason(...said: readonly (string | undefined)[]): Kind {
  for (const text of said) {
    const found = text && SAYS.find(([, says]) => says.test(text));

    if (found) return found[0];
  }

  return 'Other';
}
