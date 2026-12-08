/**
 * The rule every Claude prompt gets when Lip syncing is off in Settings (asked 2026-12-08, after scene 5): no visible singing at all.
 * Without lip sync a moving mouth never matches the song, so the song plays over the pictures and no one performs it on screen.
 */
export const NO_LIP_SYNC_RULE =
  'There is NO lip sync in this video (the user turned it off in Settings). No character is ever shown singing, mouthing words, talking or shouting: no mouth performance at all, even where the lyrics are sung in the first person. The song plays over the pictures. Show the feeling of a sung line through action, a reaction, a look, the body, the light or the camera instead (he stares at the screen, drops his head into his hands, laughs without sound, kicks the bucket; a mouth stays closed or is out of shot). Never write that anyone sings, mouths, speaks or shouts, and never plan a shot around a performing mouth.';

/** Words in a prompt that put a singing or talking mouth on screen. */
export function singingWords(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/\b(?:sings?|singing|sung|mouths|mouthing|lip[- ]?sync\w*|shouts?|shouting|talks?|talking|speaks?|speaking|yells?|yelling)\b/gi))
    if (!out.some((w) => w.toLowerCase() === m[0].toLowerCase())) out.push(m[0]);
  return out;
}
