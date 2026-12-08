# GP Producer: features so far (version bd82a74, 2026-12-08)

GP Producer plans and produces an AI-generated music video for a song. Everything runs in the browser. Projects are stored on your own computer (IndexedDB). Requests go out only when you start them: to Anthropic (Claude), Google (Gemini, Drive, Flow) and RunPod.

The four tabs, in order: **Setup → Blueprint → Production → Post**.

## What it needs from you

- **Timed lyrics as `.lrc`**, one line per sung line (`[00:14.20] I don't belong here`). Lines in parentheses, like `(ooh)`, count as backing vocals. The timestamps are the authority for everything.
- **Song length** (for example `3:34`).
- **Thematic vision:** narrative arc, visual tone, mood, colour palette, film aesthetic. The arc or the tone is required.
- Optional: the **song audio** (stays in the browser tab), a **vocal stem** (the singing alone, for lip sync), a **Gemini audio brief** (sections, energy, instruments, who sings when, where the singing stops).
- Keys in Settings: **Anthropic** (required), **Gemini** (images, video, audio brief), **RunPod** (lip sync).
- Can read lyrics, length and title from the shared GP Song Tools **song spec** (`.songspec.md`, written by Framecut).
- **Lip syncing on/off** switch. Off plans a video where nobody is seen singing.

## Setup tab

- Lyrics parser (several timestamps per line, `[offset:]` tag, count of skipped lines).
- Local audio player: click a lyric line to hear it.
- Gemini audio brief: automatic (sends the song to Gemini) or by hand (copy a prompt into the Gemini app).
- "Ready for Blueprint?" checklist and a first-time "Getting started" checklist.

## Blueprint tab (Claude writes the plan)

- **Treatment:** the director's statement (story, symbols, pacing, camera language, colour progression).
- **Reference anchors:** recurring characters, environments and props, each with an image prompt for consistency.
- **Scene ledger:** the song cut into **4–15 s scenes** (Google Flow's limits), with an optional 3–4 s extension (up to 19 s). Each scene has:
  - section and times
  - anchors and lyrics
  - a Flow base prompt, an extension prompt and a keyframe prompt
  - a file tag (`02_Verse1A_12-28.mp4`)
  - a LIP-SYNC badge for singing scenes
- **Clip-length choice** before generating (fast cuts, balanced, long takes, or Claude chooses), with an estimate of the Flow credits.
- **Validation:** red errors (gaps, illegal lengths, wrong end) and amber warnings. **Ask Claude to fix** and **Snap boundaries** repair them.
- **Images with Gemini:**
  - anchor images
  - **character sheets** (four angles)
  - a **storyboard frame** per scene
  - **Change only this** edits part of a frame
  - frames can be uploaded
  - version history
  - Draft/Workhorse/Hero models
  - batch generate, retry and regenerate-outdated
- **Clay models** of environments (grey 3D sets, built with Claude) and **grey stills** that guide the frame's layout.
- Printable storyboard (PDF).

## Production tab (one scene at a time)

- Copy prompts into **Google Flow**, download anchors, a per-scene checklist, the file tag.
- **Send to Flow automatically** through the "Flow to Agent" Chrome extension and a local bridge, one scene or all of them, with a credit estimate.
- **Download helper** Chrome extension: saves each finished Flow clip to your computer.
- **Make the clip with the Gemini API** instead of Flow: frame plus character images plus prompt.
- **Blender reference video:** a grey clay shot that sets the camera move and figure paths exactly:
  - Claude suggests the set
  - a top-down map, numeric camera and arc controls, figures with timed actions
  - render it in Colab, in the browser or on GitHub
  - the prompt for Flow or Gemini
  - "record how it went" notes
- **Revise scene with Claude:** describe what went wrong, see a diff, accept or undo. Timing and file tag stay locked.
- **Clip files and Google Drive:** match downloaded clips to scenes by name, then **Save clips to Drive** (`GP Song Tools/<song>/clips`, images, project file).
- **Save the video sequence to the song spec** for Framecut.
- **Videos kept per scene** in the browser. **Add a video you made elsewhere.**

## Lip sync (Production and Post)

- **Scene audio slice:** each LIP-SYNC scene's stretch of the song or stem, **masked** to where the on-screen singer sings (silent on instrumental, narrator and backing parts), or raw. Download it as `.wav`.
- The clip plays muted against its slice, to check timing.
- **Singing stop tags** and two text files for whole-video lip-sync tools (`lyrics-for-lipsync.txt`).
- **Lip-sync on RunPod ($0.25 a scene)** *(new today)*:
  - InfiniteTalk at 720p, about 2 minutes a scene
  - sends the scene's frame (or its clip's first frame) and the masked slice
  - the result becomes the scene's clip, marked lip-synced
  - **Lip-sync all on RunPod** on the Post tab runs every scene at once
  - **Check RunPod** in Settings tests the key for free
- **Colab notebook pack** (Post tab): slices, clips and `lipsync-shots.ipynb` with:
  - LatentSync (lips only; weak for singing)
  - InfiniteTalk on an L4 (works; slow)
  - the RunPod service
  - a rented-GPU-pod cell
- **Add the lip-synced video** takes a result made anywhere.
- Gemini Omni lip-sync tests (Google doesn't support it yet).

## Post tab and exports

- The lip-sync pack (.zip), the export bundle (anchors, keyframes, `ledger.json`, `ledger.md`), and **Export whole project** (backup, importable as a new project).
- Assembly happens outside the app (a video editor, or Framecut's "Place clips from Drive").

## Projects, settings, safety

- New, rename, duplicate, import, export and delete projects. A project switcher.
- Storage meter, persistent storage, free space (deletes old image versions).
- Keyboard and screen-reader accessible. Light and dark themes.
- Keys stay in the browser's localStorage. **Forget keys** removes them.
- A built-in **Help** page (the full user guide).

---

## For converting an old music video: what to ask Gemini for

Give Gemini the old video and ask for:

1. **The song's timed lyrics as `.lrc`** (`[mm:ss.xx] line`), one sung line per line, backing vocals in parentheses, plus the exact length of the song.
2. **A shot list:** each cut's start and end time, what is on screen, the camera (angle, lens feel, move), the location, who is in it, and whether someone is singing to camera.
3. **The recurring elements:** each character (age, face, hair, clothes, colours), each location and each important prop, described well enough to draw.
4. **The look:** colour palette, lighting, film stock or grade, era, mood, and the story arc from start to end.
5. **Sections:** intro, verse, chorus, bridge, instrumental and outro, with times, and where any spoken or narrator parts and instrumental breaks are.

Paste that here and I'll turn it into a Setup (lyrics, runtime, vision) and say what to keep, change or redo.
