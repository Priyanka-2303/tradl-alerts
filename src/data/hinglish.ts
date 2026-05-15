// Minimal Hinglish/Hindi token map. Applied during normalization so the
// downstream English parser can handle mixed-language inputs.
//
// Scope: ~12 phrases that cover the most common alert intents we saw users
// type. Order matters — multi-word phrases are replaced before single words
// to avoid partial matches.

export const HINGLISH_PHRASES: Array<[RegExp, string]> = [
  // multi-word first
  [/\bke\s+upar\s+jaye\b/gi, ' crosses above '],
  [/\bke\s+upar\s+jaaye\b/gi, ' crosses above '],
  [/\bke\s+niche\s+aaye\b/gi, ' falls below '],
  [/\bke\s+neeche\s+aaye\b/gi, ' falls below '],
  [/\bvolume\s+zyada\b/gi, ' high volume '],
  [/\bkal\s+ka\s+high\b/gi, " yesterday's high "],
  [/\baaj\s+ka\s+high\b/gi, " today's high "],
  [/\baaj\s+ka\s+low\b/gi, " today's low "],
  // single words
  [/\bbatana\b/gi, ' alert me '],
  [/\bbatao\b/gi, ' alert me '],
  [/\btoh\b/gi, ' then '],
  [/\bagar\b/gi, ' if '],
  [/\bcross\s+kare\b/gi, ' crosses '],
  [/\bcross\s+karta\s+hai\b/gi, ' crosses '],
  [/\bgirey\b/gi, ' falls '],
  [/\bgire\b/gi, ' falls '],
  // number words (tiny set)
  [/\bhazaar\b/gi, '000'],
  [/\bsau\b/gi, '00'],
];

export function normalizeHinglish(text: string): string {
  let t = ' ' + text + ' ';
  for (const [re, sub] of HINGLISH_PHRASES) {
    t = t.replace(re, sub);
  }
  return t.replace(/\s+/g, ' ').trim();
}
