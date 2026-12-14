/**
 * How every base prompt states its camera, so the video model executes a move instead of guessing one. Adapted from the
 * shot-director skill of cinematic-skills (https://github.com/AustinZ21/cinematic-skills, MIT licence, (c) 2026 AustinZ21).
 * GP Producer's own tests found the same thing for Blender scenes: a move with no stated end kept going (tests 20 to 22).
 */
export const CAMERA_RULES = [
  'One main camera move per shot (two at most, the second started by something in the action, such as "when she reaches the window"). Anything more is a cut to another scene.',
  'Seal every move: say where the camera starts, which way it moves, how fast or how far, where it stops, and what must not change (for example "the camera pushes in slowly from a medium shot to a close-up of her face and stops when her eyes lift; she stays where she is"). A move with no end keeps going until the clip ends. A locked-off camera is a valid choice: say so.',
  'Never mix a zoom with a dolly or push-in by accident: a push-in moves the camera closer, a zoom only enlarges the picture. Name one, and add "no zoom" to a push-in.',
  "Describe where the people are and where they move as well as the camera, or both drift.",
  'The first frame is composed and readable (often the thumbnail): never open on black or a blur.',
];

/** The rules as prompt lines, each starting with "  - ". */
export const cameraRuleLines = () => CAMERA_RULES.map((r) => `  - ${r}`).join('\n');
