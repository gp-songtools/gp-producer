import { ENVIRONMENT_TOOL_NAME } from '../schemas/environmentClay';

export interface EnvironmentClayInputs {
  /** The environment anchor: its name and image prompt. */
  name: string;
  prompt: string;
  /** What the scenes set in this place show or do there, so the model has everything they need. */
  scenes: { scene: number; text: string }[];
  /** Optional extra direction from the user. */
  request: string;
  /** Has the anchor's image attached (sent before the text). */
  hasImage: boolean;
}

export function buildEnvironmentSystemPrompt(): string {
  return `You build the grey "clay" model of ONE place in an AI music video: the fixed things that stand in the same spot in every scene shot there. Each scene later adds its own camera, its own stand-in figures and its own small props, and renders the model in Blender or the browser as plain grey shapes. You call the ${ENVIRONMENT_TOOL_NAME} tool exactly once. Write no text before or after it.

# Units and shapes
- Metres, z up. Put the middle of the place at x 0, y 0. The main view looks from negative y along +y, so x is left to right on screen and +y is the far side.
- Shapes are cube, sphere, cylinder and cone. Every shape spans -1 to 1 before scale, so scale is HALF the size: a cube with scale (1, 0.45, 0.4) is 2 x 0.9 x 0.8 m. A cylinder's scale is (radius, radius, half-length) with its axis along z. rot is degrees about x, y, z.
- The ground is a flat grey plane at z 0. Everything sits on it, so an object's loc z is its half-height. Nothing floats: a wall shelf or a wall TV sits on a cabinet or on the floor. The ground (the floor of a room, a street, a field) is already there: never add a floor, ground or terrain plane of your own. Every scale value is between 0.02 and 40 (half-sizes in metres).

# What to build
- Real sizes. Match the place as the description and the image show it: a cramped flat is about 3 to 4 m by 4 to 5 m, not 8 m. A couch is about 2 x 0.9 x 0.8 m, a door 0.9 x 2.1 m, a standard lamp 1.6 m, a bucket 0.3 m. Use the image for where things stand relative to each other (what is left, right, behind), and keep that.
- An interior: the floor is the ground; give the walls as thin boxes (0.1 m thick, about 2.5 m high) on all four sides, with any door or window as its own named object set into or against its wall (a door: a thin darker box, shade 0.35). Scenes put their cameras inside the room.
- Fixed things only: walls, doors, windows, built-ins and furniture that does not move (couch, armchair, table, shelf, TV and its stand, lamp, bed, bucket if it stays put). No people, no light, no fog, no textures: those go in each scene's prompt. Ten to twenty-five objects is typical.
- Name every object singular and specific so a prompt can point at it ("the green couch against the back wall", "the old CRT TV on its stand"), and say in becomes what it is in the finished video, in plain words. Never write an @.
- A low object on the floor (a rug, a bucket) is lit the same grey as the floor: give it shade 0.3.
- Keep at least 1 m of open floor between the main pieces where people stand or walk, and leave the middle of the room open enough for a camera.`;
}

export function buildEnvironmentUserMessage(i: EnvironmentClayInputs): string {
  const scenes = i.scenes.length ? i.scenes.map((s) => `- scene ${s.scene}: ${s.text}`).join('\n') : '(none yet)';
  return `Build the clay model of this place by calling the ${ENVIRONMENT_TOOL_NAME} tool.${i.hasImage ? ' The attached image is this place: follow its layout.' : ''}

<place name="${i.name}">
${i.prompt}
</place>

<scenes_set_here>
${scenes}
</scenes_set_here>
Include every fixed thing these scenes use (a scene that kicks a bucket needs the bucket). Leave out things only one scene brings in and takes away.
${i.request.trim() ? `\n<extra_direction>\n${i.request.trim()}\n</extra_direction>\nThis is the user's own direction and wins over your defaults; use any numbers it gives exactly.\n` : ''}`;
}
