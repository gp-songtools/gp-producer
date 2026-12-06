/**
 * The grey set the render notebook builds when a shot gives no objects of its own. The app lists these objects in the panel
 * so nobody has to guess how many there are or where they stand. A test keeps this list identical to the notebook's
 * STANDARD_OBJECTS (docs/templates/render-shots.ipynb), so changing one means changing the other.
 *
 * Positions are in metres from the middle of the set. The camera starts on the side of the negative x and negative y axes,
 * looking in, so "in front of" means nearer that camera and "behind" means farther. The names are for the start of a clip:
 * on a shot where the camera moves around the set they are only right at the beginning.
 */
export interface SetObject {
  shape: 'cube' | 'sphere';
  /** Where its middle is: x, y, z. */
  loc: readonly [number, number, number];
  /** A cube is 2 m a side before scaling and a sphere has a 1 m radius. */
  scale: readonly [number, number, number];
  /** How the reference video shows it, as the prompt says it. */
  name: string;
  /** An example for the box that asks what it becomes. */
  hint: string;
}

export const STANDARD_SET: readonly SetObject[] = [
  { shape: 'cube', loc: [0, 0, 1], scale: [1, 1, 1], name: 'the large central box', hint: 'a rooftop air-conditioning unit with fan grilles' },
  { shape: 'cube', loc: [2, -1.5, 0.5], scale: [0.5, 0.8, 0.5], name: 'the low box in front of it', hint: 'a stack of wooden crates' },
  { shape: 'cube', loc: [-1.5, 2, 1.5], scale: [0.8, 0.8, 1.5], name: 'the tall box directly behind it', hint: 'a brick stairwell hut with a metal door' },
  { shape: 'sphere', loc: [1.5, 1.5, 0.8], scale: [0.8, 0.8, 0.8], name: 'the sphere to the right of the central box', hint: 'a round metal water tank' },
];

export const STANDARD_OBJECT_COUNT = STANDARD_SET.length;
