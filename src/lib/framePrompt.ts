/**
 * The prompt for a clip made with the Gemini API from the scene frame instead of a grey video: which image is which, then the scene's
 * own prompt. The frame goes first and is the opening picture; each character image after it keeps that person's look.
 */
export function framePrompt(prompt: string, characters: string[], lipSync = true): string {
  const lines = ['The first attached image is the first frame of this video: start exactly on that picture, with the same place, framing, light and people, and move on from it.'];
  characters.forEach((name, i) =>
    lines.push(`Attached image ${i + 2} is only a reference for ${name}'s face, hair and clothes: ignore its background, setting and light completely, and never cut to it or show its place.`),
  );
  if (characters.length) lines.push('The place, the furniture, the light and the framing come only from the first image, and the whole clip stays in that place.');
  const body = prompt.trim();
  const silent = !lipSync && !/no one (?:speaks|sings)|mouths? stays? closed/i.test(body) ? ' No one speaks or sings; mouths stay closed.' : '';
  return `${lines.join(' ')}\n\n${body}${silent}`;
}
