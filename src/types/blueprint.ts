export interface LrcLine {
  /** Seconds from song start, fractional. */
  t: number;
  text: string;
}

export interface LipSync {
  vocal_start_sec: number;
  vocal_end_sec: number;
  camera_note?: string;
}

/** One scene as returned by Claude (snake_case matches the tool schema). */
export interface BlueprintScene {
  scene: number;
  section: string;
  start_sec: number;
  end_sec: number;
  /** Google Flow base clip length. */
  base_sec: number;
  /** Optional extension length (3 or 4), or null. */
  extension_sec: number | null;
  /** Required when extension_sec is set: the special requirement that cannot fit in 15s. */
  extension_reason: string | null;
  duration_sec: number;
  anchor_ids: string[];
  keyframe_prompt: string;
  base_prompt: string;
  extension_prompt: string | null;
  lip_sync: LipSync | null;
}

/** Per-scene production progress in Google Flow, ticked by hand. Missing keys mean "not done". */
export type ChecklistKey = 'anchorsAttached' | 'baseGenerated' | 'extensionGenerated' | 'downloaded' | 'tagged';
export type SceneChecklist = Partial<Record<ChecklistKey, boolean>>;

/** Facts about a scene's video clip. `driveFileId` etc. are set once it has been saved to Google Drive. */
export interface SceneClip {
  name: string;
  size: number;
  driveFileId?: string;
  driveName?: string;
  savedAt?: string;
}

/** One accepted Claude revision. `old` holds what was replaced, so it can be undone. Only prompts are ever revised. */
export interface SceneRevision {
  at: number;
  /** What the user said was wrong. */
  request: string;
  old: { basePrompt: string; extensionPrompt: string | null; keyframePrompt: string; needsReview?: boolean };
  /** Claude's one-line summary of what it changed. */
  notes: string;
}

/** An object in a Blender baseline: how the reference shows it, and what it should become. */
export interface StagingObject {
  /** How the reference shows it, e.g. "the large central box". */
  name: string;
  /** What it becomes, e.g. "a rooftop air-conditioning unit with fan grilles". */
  becomes: string;
}

/** A stand-in figure in a Blender baseline: how to tell it apart, what it becomes and how it moves. */
export interface StagingCharacter {
  /** How to tell this stand-in apart in the reference, e.g. "the tall slim figure in the back lane". */
  who: string;
  /** What it becomes, e.g. "a man in a long dark trench coat". */
  becomes: string;
  /** How it moves, e.g. "walks left to right in a perfectly straight line, facing the way he walks". */
  motion: string;
  /** Numbers for the Blender render of this stand-in. Text, so half-typed values survive; anything blank takes a default. */
  render?: StagingFigureRender;
  /** The name of this character's image in Flow (an Ingredient), e.g. "@Ghoul". When set, the prompt calls the character by it. */
  asset?: string;
}

/** Where a stand-in figure walks in the render. All blank means the defaults (see lib/export/shotsBlock.ts). */
export interface StagingFigureRender {
  /** Lane: metres from the middle of the set towards the camera side, e.g. "-3.6". Keep lanes about 1.8 m apart. */
  lane: string;
  /** Which way it walks across the frame. */
  direction: 'right' | 'left' | '';
  /** Metres walked over the whole clip, e.g. "18". About 1.2 m/s looks natural. */
  walk: string;
  /** Height of the body in metres, e.g. "1.4". */
  bodyHeight: string;
}

export type Vec3 = [number, number, number];

/** One object of a scene's own set: where it stands, how big, and what it becomes. Same meaning as an `objects=` entry in docs/SHOTS_FORMAT.md. */
export interface LayoutObject {
  /** How the reference video shows it and how the prompt names it, e.g. "the two stone gate pillars". */
  name: string;
  /** What it becomes, e.g. "weathered stone pillars topped with jack-o'-lanterns". Blank until said. */
  becomes: string;
  shape: 'cube' | 'sphere' | 'cylinder' | 'cone';
  /** Middle of the object, metres: x, y, z (z up). */
  loc: Vec3;
  /** Half-sizes, metres. */
  scale: Vec3;
  /** Degrees about x, y, z. */
  rot?: Vec3;
  /** Its own grey, 0 (black) to 1 (white); the default is 0.5. For a low object whose top is the same grey as the ground. */
  shade?: number;
  /** The name of its image in Flow, typed by the user (never by Claude). The prompt then calls it @Name. */
  asset?: string;
  /** Belongs to the shared set (`StagingLayout.place`): the same in every scene of that place, and changed in all of them together (lib/places.ts). */
  fromPlace?: boolean;
}

/** Where and how one stand-in figure acts, for the figure at the same position in `Staging.characters`. */
export interface LayoutFigure {
  /** Middle of its walk (x) and its lane (y), metres. */
  x0?: number;
  y: number;
  /** 1 walks left to right, -1 right to left. Ignored when it stands. */
  direction?: 1 | -1;
  /** Metres walked over the clip. 0 means it stands still. */
  span: number;
  /** Which way a standing figure looks, as x and y. */
  face?: [number, number];
  /**
   * A walk along points (x, y) in metres, instead of a lane: the figure stands at the first point, walks to the last and stays there.
   * Start outside the picture for a walk-in from the edge (tests 16 to 19: no disturbance). `span` is then the path length.
   */
  path?: [number, number][];
  /** Seconds the path walk starts and ends. Left out means the whole clip. */
  t?: [number, number];
  /** After the walk, turn to look this way as x and y (the camera is at negative y, so (0, -1) faces it). */
  faceEnd?: [number, number];
  bodyHeight?: number;
  hat?: boolean;
  /** Its own grey, 0 (black) to 1 (white); the objects are 0.5. Helps Flow tell it apart from an object it overlaps on screen. */
  shade?: number;
  /** A flat colour for the stand-in, so it cannot be confused with the grey set (an experiment; see lib/figureColors.ts). Wins over `shade`. */
  color?: 'red' | 'blue' | 'green' | 'orange' | 'yellow' | 'purple' | 'slate' | 'ochre' | 'olive' | 'beige';
  /** Seconds it takes to come up out of the ground: start and end. */
  rise?: [number, number];
  /** Seconds it tips its head forward and back, and how far in degrees. */
  nod?: [number, number, number];
  /** Timed things it does, in any order (see FigureAct). Untested in Flow except the head turn of test 22, which Flow added on its own. */
  acts?: FigureAct[];
}

/**
 * One timed action of a stand-in figure. `look` turns only the head and `turn` the whole body towards a direction (x, y), and both hold
 * the new direction; `lean` tips the body forward by `degrees` (negative: back) and holds; `nod` and `shake` move the head and come back.
 * Times are seconds into the clip.
 */
export interface FigureAct {
  kind: 'look' | 'turn' | 'lean' | 'nod' | 'shake';
  start: number;
  end: number;
  /** For look and turn: the direction as x and y (the camera is at negative y, so (0, -1) faces it). */
  toward?: [number, number];
  /** For lean, nod and shake: degrees. */
  degrees?: number;
}

/** A camera move: from, to, looking at (and optionally to) a point; straight, or around the look point with `arc`. */
export interface LayoutCamera {
  start: Vec3;
  end: Vec3;
  target: Vec3;
  target_end?: Vec3;
  ease?: boolean;
  /** Degrees the camera travels around the point it looks at, instead of a straight line (lib/cameraPath.ts). Positive moves it to its own right. */
  arc?: number;
}

/** The scene's own set, camera path and figure behaviours. Without one the app uses the grey rooftop set (lib/renderSet.ts). */
export interface StagingLayout {
  /** Left out means an orbit from the camera numbers. */
  camera?: LayoutCamera;
  lens?: number;
  /** 0 (black) to 1 (white). Left out means dark grey. */
  sky?: number;
  objects: LayoutObject[];
  /** One per entry of `characters`, same order. */
  figures: LayoutFigure[];
  /** Spread greys automatically: things that overlap on the picture get different greys (lib/greySpread.ts). A shade set by hand always wins. */
  autoShade?: boolean;
  /** The id of the shared set (a `Place` of the project) this scene stands in. Its objects are copied in, marked `fromPlace`; the scene adds its own. */
  place?: string;
}

/** The camera in the render. Text, blank means the default. */
export interface StagingCameraRender {
  /** Degrees the camera travels around the set: 0 is locked off, 90 a quarter arc, 360 a full orbit. */
  arc: string;
  /** Distance from the middle of the set in metres. */
  distance: string;
  /** Constant height in metres. */
  height: string;
}

/**
 * Optional: the scene starts from a rough Blender render used as a reference video in Flow. The render itself is made
 * outside the app; this holds what the reference-video prompt needs to say. Client-side only; never sent to Claude.
 */
export interface Staging {
  /** The scene uses a reference video. When on, the reference-video prompt replaces the text prompt for sending. */
  enabled: boolean;
  /** The camera move to keep, e.g. "a locked-off camera" or "a slow 90-degree arc at a constant height". */
  camera: string;
  /** Camera height and angle to hold, e.g. "elevated, about 30 degrees down, no horizon visible". May be empty. */
  angle: string;
  objects: StagingObject[];
  characters: StagingCharacter[];
  /** The finished look: setting, materials, light. */
  look: string;
  /** The name of the scene image in Flow, typed by the user. The prompt then calls it @Name and says what it is for. */
  sceneAsset?: string;
  /** Numbers for the Blender render (camera arc, distance, height). Optional. */
  render?: StagingCameraRender;
  /** The scene's own set. Optional; absent means the standard grey set. */
  layout?: StagingLayout;
  /** What came out of Flow, as the user judged it, newest last. Fed back to Claude when it suggests a set (lib/resultsLog.ts). */
  results?: RenderResult[];
  /** Each time this scene's grey video was sent to the Gemini API, newest last. Only the facts; the video itself is never kept. */
  generations?: Generation[];
  /** Which of the project's own images fills each slot of the Gemini panel, by slot name (e.g. "Dev" -> "anchor:character"). */
  imagePicks?: Record<string, string>;
}

/** One paid Omni generation: enough to follow it up with an edit and to know what it cost. */
export interface Generation {
  interaction: string;
  at: string;
  resolution: '360p' | '480p' | '720p' | '768p' | '1080p' | '2k' | '4k';
  seconds: number;
  /** Dollars, estimated from the per-second price. */
  cost: number;
  /** True for a follow-up edit of an earlier generation. */
  edit?: boolean;
  /** A video made elsewhere (Flow, the Gemini app, a download) and added by hand: its file name. Not Google's, so it cannot be fetched again or edited. */
  uploaded?: string;
  /** Made from the scene frame and the prompt, with no grey video (the Gemini API instead of Flow). */
  fromFrame?: boolean;
  /** Lip-synced to the scene's slice of the song: how ('omni-audio' and 'omni-muxed' are the Gemini tests of Spike 0, 'tool' a lip-sync tool such as the Colab notebook). */
  lipSynced?: 'omni-audio' | 'omni-muxed' | 'tool' | 'runpod' | 'fal';
  /** Made on fal with this model (Muse Video 2, HappyWan or H3 Max Lip Sync) instead of Gemini Omni. */
  model?: 'muse' | 'happywan' | 'h3';
}

/** One generation in Flow from this scene's reference video, and how it went. Written by the user; the setup and prompt are copied at the moment it is saved. */
export interface RenderResult {
  id: string;
  /** ISO time it was saved. */
  at: string;
  verdict: 'worked' | 'partly' | 'failed';
  /** What the user saw: what held, what drifted, what it cost. */
  note: string;
  /** Which renderer made the grey video. */
  renderer?: 'cycles' | 'workbench';
  /** A short plain description of the setup at that time (clip length, camera, objects, figures). */
  setup: string;
  /** The reference-video prompt that was used. */
  prompt: string;
}

/** Scene as held by the app: blueprint fields plus client-side flags. */
export interface Scene extends BlueprintScene {
  /** Blender reference-video staging (client-side only). */
  staging?: Staging;
  /** Set when a deterministic repair changed the base/extension split, so the prompts may no longer fit. */
  needs_review?: boolean;
  /** Production checklist (client-side only; never sent to Claude). */
  checklist?: SceneChecklist;
  /** The downloaded clip file (client-side only). The video itself is never stored in the browser; see clipStore. */
  clip?: SceneClip;
  /** Accepted revisions, oldest first; the last one can be undone. */
  revisions?: SceneRevision[];
}

export type Issue = {
  severity: 'error' | 'warn';
  code: string;
  /** 1-based scene number, for jump-to-card. */
  scene?: number;
  message: string;
};

export type AnchorCategory = 'character' | 'environment' | 'prop';

export interface BlueprintAnchor {
  /** Stable slug, e.g. "character", "environment_b", "prop_telephone". */
  id: string;
  /** Display name used everywhere: "Character", "Environment B", "Prop: Telephone". */
  name: string;
  category: AnchorCategory;
  /** Standalone 16:9 image prompt. */
  prompt: string;
}

export interface Treatment {
  title: string;
  paragraphs: string[];
  facets: {
    narrative_metaphor: string;
    visual_symbolism: string;
    pacing_arc: string;
    camera_language: string;
    color_progression: string;
  };
}
