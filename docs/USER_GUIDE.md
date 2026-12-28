# GP Producer: user guide

GP Producer helps you plan and produce an AI-generated music video for a song. It writes the creative plan, the image prompts and the video prompts, and keeps every scene's timing correct. **It does not make the video.** You make the clips yourself in Google Flow, using the prompts and images this app prepares, and then assemble them in a video editor.

Everything runs in your browser. Your projects are stored on your own computer. The only things that leave it are the requests you start: to Anthropic (Claude, for the plan) and to Google (Gemini, for images and the optional audio brief).

## The big picture

The app has four tabs. You work through them in order.

1. **Setup** — give it the song: timed lyrics, the song's length and your idea for the look and feel.
2. **Blueprint** — Claude writes a *treatment*, a set of *reference anchors* (the recurring character, places and props) and a *scene ledger*: the song cut into scenes of 4 to 15 seconds (you choose how long before generating), each with prompts. Gemini can draw the anchors and a storyboard frame for every scene.
3. **Production** — one scene at a time, copy each prompt into Google Flow, attach the reference images, download the clip and tick it off.
4. **Post** — prepare the files for a lip-sync step (optional) and export everything.

**What you do outside the app:** generate the clips in Google Flow, assemble them over your song in a video editor (Clipchamp, CapCut or similar) and, if you want singing faces to match the words, run a lip-sync tool.

**What you need:**

- The song's lyrics with timestamps, as an `.lrc` file.
- The song's total length.
- An **Anthropic API key** (required; this is how Claude writes the plan).
- A **Gemini API key** (optional; for images and for the audio brief).
- Access to Google Flow, and the song's audio file.

## Quick start

Short on time? The app shows a **Getting started** checklist on the project list and at the top of the Setup tab. It has the same steps as below and ticks each one off by itself as you do it (it looks at what you've really done, so it can't get out of step), with an **Open** button and a **How?** link for each. It is for your first time: once you have set up a song, generated a blueprint and ticked off a first clip, it retires itself and doesn't come back, and **Hide checklist** puts it away sooner. If you want it again, **Show the getting-started checklist again** in Settings brings it back and starts it **from the beginning**, so you add your key if needed, make a new project, and work through the steps with it.

1. Open **Settings** (top right) and paste your Anthropic key. Add your Gemini key too if you have one. Read [Keys, privacy and safety](#keys-privacy-and-safety) first.
2. On the project list, click **New project**.
3. **Setup:** paste or upload your `.lrc` lyrics, enter the song's runtime (for example `3:34`), and fill in at least the *Narrative arc* or *Visual tone*.
4. Optional but recommended: add your song under **Local audio**, then use **Generate with Gemini** in the audio brief card. See [Gemini audio brief](#gemini-audio-brief).
5. When **Ready for Blueprint?** shows the required items ticked, click **Continue to Blueprint**.
6. **Blueprint:** click **Generate blueprint** and wait. Stay on the tab until it finishes.
7. Read the treatment and the scene cards. Fix any red errors (see [Validation](#validation-red-and-amber-messages)).
8. Optional: generate the anchor images, then the storyboard frames. Look at them, and regenerate any you dislike.
9. **Production:** for each scene, work through the steps in [Producing a scene in Google Flow](#producing-a-scene-in-google-flow).
10. **Post:** export what you need. See [Post: lip-sync files and exports](#post-lip-sync-files-and-exports).

## Setup tab

### Lyrics (.lrc)

The app needs lyrics with timestamps in `.lrc` format, one line per sung line:

```
[00:14.20] I don't belong here
[00:18.90] It's not safe
```

Paste the text or click **Upload .lrc**. It understands lines with several timestamps, centisecond or millisecond variants and an `[offset:]` tag. It shows how many lines it read and how many it skipped.

- **Your lyric timestamps are the authority.** Everything else (including the Gemini brief) is checked against them.
- Lines wholly in parentheses, like `(ooh)`, are treated as **backing vocals**.
- The app reads `.lrc` only. If your transcription tool gives you SRT, VTT or JSON, convert it to `.lrc` first.

**From the song spec.** The GP Song Tools share a *song spec*, a `.songspec.md` file with a section per tool, kept in this browser. The **Song spec** panel above the tabs (closed until you open it) shows what it holds and lets you **Open file…**, **Download**, **Copy** or start a **New song**. When the song spec has something this project can use, a **From the song spec** box appears at the top of Setup. Using any of it is optional:

- **Use as lyrics** puts the song spec's Timed lyrics (written by Framecut, already `.lrc`) in the lyrics box. If the project already has different lyrics, the app asks before replacing them. If the song spec has lyrics but no timed lyrics, the box says so; time them in Framecut and press **Save Timed Lyrics to Song Spec**.
- **Use as runtime** sets the total runtime from the song spec's Duration.
- **Use as project name** renames the project to the song spec's Title.

Each row shows **In use** once the project matches it, and a line at the bottom lists what the project uses from the song spec. The song spec is only read here; nothing is written back from the Setup tab.

### Runtime

Enter the song's total length as `3:34` or `214`. The app shows how many scenes that allows. It must be at least 10 seconds and longer than your last lyric's timestamp.

### Local audio

Optional. Drop your song here to scrub through it, jump to a time, and click any lyric line to hear it. This is for checking timestamps by ear.

The audio is **kept in this browser with the project**, so a reload or coming back later brings it back (each project keeps its own song). **Remove** takes it out again, and deleting the project deletes it. It is not in project exports (add it again after importing on another computer), and it is **never sent anywhere** except where you choose: the **Generate with Gemini** button in the audio brief, a Gemini lip-sync test, and Lip-sync on RunPod (that scene's slice only). If the browser's storage is full or blocked, an amber note says the file is only kept until the tab closes.

**Vocal stem (optional, for lip sync).** With lip syncing on, **Add a vocal stem** takes the singing alone, without the music (from any stem splitter). Lip-sync audio slices are then cut from it instead of the full song, which a lip-sync tool follows better. It must start at the same moment as the song and be as long. Like the song, it is kept in this browser with the project. **Remove the vocal stem** goes back to the song.

### Lip syncing

The **Lip syncing** card, above the thematic vision, says whether characters are seen singing. It is on by default: singing scenes are planned as close-ups to lip-sync to the song afterwards. Turn it off for a video with **no lip sync**: no one is shown singing, talking or mouthing words, and the song plays over the pictures. New blueprints, **Revise scene with Claude** and Claude's clay sets then plan silent actions (a stare, a sneer, a shrug) in place of singing, Flow prompts get no sung-line timing, the LIP-SYNC badges and notes are hidden, and a scene whose prompt still has someone singing or talking gets an amber note so you can revise it. The same switch is the first thing in **Settings**; it applies to every project in this browser.

### Thematic vision

Five boxes describe the look and feel: *Narrative arc*, *Visual tone*, *Mood*, *Color palette* and *Film aesthetic*. Fill in at least the arc or the tone; the more you give Claude, the more the video will feel like yours. Short, concrete phrases work better than long ones.

**Check the story (but / therefore).** Under the narrative arc, this button asks Claude whether your story holds together as a chain: each part should happen *because of* the one before (**but** something goes in the way, **therefore** the character acts), not just *and then* one thing after another. Claude reads your arc with the lyrics, the runtime and the audio brief, and shows:

- **Spine:** the story in one sentence: someone wants something, but something gets in the way, therefore they act, but it costs them, therefore it ends.
- **Your arc, beat by beat:** its 4 to 12 big moments, placed in the song, with the joint after each marked BUT, THEREFORE, MEANWHILE or AND THEN. The amber AND THEN ones are the weak spots: two beats that could swap places, or a beat that could be cut without anything breaking.
- **Weakest joints:** what is wrong with each and how the story (not the wording) could change to fix it.
- **In one breath:** the improved story in two or three sentences.
- **Tighter arc:** a rewrite in your voice, keeping your characters, places, images and ending. **Use this arc** puts it in the box; **Undo: put my arc back** restores yours.

Nothing changes until you click Use this arc. It is one short Claude call on your Anthropic key. The blueprint follows the same method by itself: Claude builds the treatment and the scene order as a but / therefore chain, puts the worst moment about three quarters in (usually the bridge), and lets each chorus show what has changed, always within the song's timing. The method is adapted from Noah Morriz's [and-then-but](https://github.com/noahmorriz/and-then-but) skill (MIT License), after Trey Parker and Matt Stone's rule.

### Copy the style of a video

Under the vision, **Copy the style of a video** takes a music video whose look you like: paste a public YouTube link, or pick a video file under 14 MB. **Read its style** asks you to confirm (it costs a few cents on your Google account), then Gemini watches it, with the brief model from Settings, and writes only its style: visual tone (lighting, camera habits, editing pace), mood, palette and film aesthetic. It leaves out the story, the people and the shots, so your video keeps its own. Edit the four fields if you like, then **Use it in the vision** replaces those four fields of the vision (the narrative arc stays), or **Add it to what the vision has** adds each to the end of what you wrote. Nothing is kept: the video goes to Google only for that one reading.

### Gemini audio brief

Claude can't hear the song. A *brief* from Gemini describes it: sections, energy, instruments, who is singing when, and where the singing stops. Claude uses it to pace scenes and to avoid putting a close-up singing shot over a stretch with no singing. It is optional, but worth doing for songs with spoken parts, echoes or long instrumental sections.

There are two ways to get it:

- **Automatic:** add your song under **Local audio** and click **Generate with Gemini**. The first time, you are asked to confirm that your audio goes to Google. It takes a minute or two, and the result fills the box below. You need a Gemini key.
- **By hand:** click **Copy prompt (with my lyrics)**, open the Gemini app, attach your song, paste the prompt, and paste Gemini's whole answer into **Paste Gemini's answer**.

Gemini can be a few seconds off on timestamps, so read the brief over. The **singing stop tags** in it are drafts until you check them by ear on the Post tab.

### Ready for Blueprint?

The checklist on the right shows what is still needed: lyrics, runtime, a vision, and your Anthropic key are required; the brief and the audio are optional. You can go to Blueprint early, but Claude can't write the plan until the required items are done. If the key is the missing item, **Open Settings** takes you straight there.

## Blueprint tab

### Generating the blueprint

Click **Generate blueprint**. Claude writes the whole plan in one go, which can take a few minutes for a long song. A progress line counts scenes as they arrive.

- **Stay on this tab until it finishes.** Leaving cancels the request. **Cancel** stops it yourself.
- The **effort** setting trades cost and speed against care. Lower is cheaper and faster but may slip on timestamp arithmetic. See [Settings reference](#settings-reference).
- If the first draft has errors, the app asks Claude to correct it once, automatically.
- Generating again **replaces** the blueprint: prompt edits are lost; anchor images are kept where the anchor id matches; storyboard frames are kept but marked *prompt changed* where the prompt differs, and frames beyond the new scene count are deleted. The app asks you to confirm first. Checklists and revisions on scenes are reset.

### What you get

- **Treatment:** a short director's statement with the story, symbols, pacing, camera language and colour progression.
- **Visual reference anchors:** standalone image prompts for the things that recur, such as the *character*, an *environment* and a *prop*. Their job is to keep the video consistent: the same face, the same place.
- **Scene ledger:** the song cut into scenes. Each card shows the section name, start and end time, length, attached anchors, the lyrics in that scene, the Google Flow **base prompt**, an **extension prompt** if the scene has one, a **keyframe prompt** (a single still for the storyboard), the **file tag** and, for singing scenes, a **LIP-SYNC** badge.
- **Timeline bar:** the whole song as proportional blocks, one per scene. Amber marks an extension; red outlines a scene with errors. Click a block to jump to it.

### Scene lengths

This is the most important rule, because Google Flow only allows certain lengths.

- A scene is **one base clip of 4 to 15 seconds**. Google Flow's shortest clip is 4 seconds and its longest is 15.
- Only for a special requirement (a move that must finish, a held beat) a scene may add an **extension of 3 or 4 seconds**, for up to 19 seconds in total. Claude must give a reason, shown on the card as *Why extended*.
- A 10-second clip with a 2-second extension is **not possible** in Flow, so the app rejects it. So are scenes longer than 19 seconds.

#### Choosing how long the clips should be

Before you generate, the Blueprint tab asks **How long should the clips be?** Each choice shows about how many clips your song needs, an estimate of the Google Flow credits for one pass, and what a redo of the longest clip costs:

- **Fast cuts (4–6 s):** the most clips and cuts. Cheap to redo, but more seams and the most clips to name and assemble. Too short for most sung lines, so singing scenes will run longer.
- **Balanced (7–10 s):** the default. The cheapest rate Flow charges, with room for one move or beat of action.
- **Long takes (12–15 s):** the fewest clips and smoothest continuity, but costing more per second and more to redo.
- **Let Claude choose (4–15 s):** cuts follow the lyrics and sections; the cost lands anywhere between the others.

Under Flow's 720p pricing every clip of 10 seconds or less costs the same per second of video, so shorter clips don't cost more in total. Cost only rises when clips run past 10 seconds. The choice is a preference Claude follows where the lyrics allow: a scene that has to hold a whole sung line may run longer. It is saved with the project and its backup.

### Validation: red and amber messages

The banner at the top and the notes on each card check the ledger against your lyrics and runtime:

- **Red errors** must be fixed: gaps or overlaps between scenes, a scene length that isn't allowed, the last scene not ending exactly at the song's runtime, an unknown anchor, an empty prompt.
- **Amber warnings** are worth a look but don't block you: for example a lyric that begins just before a cut, a LIP-SYNC scene with no lyrics in its vocal window, a treatment of the wrong length, or two anchors with the same name.

To fix errors, click **Ask Claude to fix**; it sends the list of problems back and replaces the blueprint with a corrected one. If the problem is only that scene boundaries don't add up, **Snap boundaries** repairs them deterministically without Claude. Scenes whose length it changes are flagged **Needs review**, because their prompts were written for the old length; **Ask Claude to fix** can rewrite those.

### Anchor images

Anchors can have images. On each anchor card:

- **Generate** / **Regenerate** draws it with Gemini. A menu picks the model role (Workhorse, Hero or Draft).
- **Upload** lets you use your own picture instead.
- **Upgrade to Hero** re-renders with the best model; the earlier version is kept.
- **Earlier versions** shows previous images; click one to make it current. The last three versions are kept.
- **Download** saves the image, for example to attach in Flow.
- **Make character sheet** (character anchors only) is described under [Character sheets](#character-sheets).
- **Generate missing** renders every anchor that has no image yet, after asking you to confirm (each image is a real charge on your Gemini account).

Generate the anchors **before** the storyboard frames, so the frames can use them as references.

### Character sheets

A single picture of a character shows one angle, and a video model has to invent the rest. A **character sheet** is one extra image of the same character from four angles (three-quarter front, side, back and a face close-up) so Flow and the storyboard frames have every view to work from.

On a **character** anchor that has an image, click **Make character sheet**. It is built from the anchor's image, costs one image, and sits **beside** the anchor image: the anchor is never replaced. Both are shown side by side, and each has its own download button (**Download anchor**, **Download sheet**) so you can attach whichever you want in Flow.

- **Add name and colour swatches** adds a title and a colour strip to the sheet. It is **off** by default, because text on a reference image can end up in your clips.
- **Regenerate character sheet** makes a new one; the last three are kept under *Earlier versions*. **Remove sheet** deletes the current one.
- Tick **Use the character sheet as this character's reference in storyboard frames** to send the sheet to Gemini instead of the single anchor image whenever a frame includes this character. It is off by default. Frames made before you change it will show *references changed*, so **Regenerate outdated** can redo them.
- If you replace the anchor image later, the sheet shows **anchor changed**; regenerate it so it matches.

Check the sheet carefully. The model has to invent everything the anchor image doesn't show (shoes, trousers, the back of a jacket), and those inventions become the character. Watch for colours drifting (black turning brown), the face looking older, and small details such as pins going missing. If something is wrong, regenerate, or fix the anchor image first.

### Storyboard frames

Each scene card has a frame drawn from its keyframe prompt. The anchors attached to the scene are sent along as labelled references, so the frame tracks the look you chose. Controls:

- **Generate frame** / **Regenerate frame** on a card; the model menu works as for anchors.
- **Generate missing frames**, **Retry failed** and **Regenerate outdated** work on many scenes at once (two at a time) and ask for confirmation first.
- A frame shows **prompt changed** if the keyframe prompt was edited after it was made, and **references changed** if an anchor image was replaced. Neither is an error.
- A frame that isn't 16:9 is flagged **not 16:9**.
- Click a frame to enlarge it; the arrow keys move between frames.

**Draft mode** (checkbox above the anchors) makes ordinary renders use the cheap Draft model, which is handy while you are still deciding. Hero renders stay Hero. A counter shows how many images you have made this session.

If Gemini refuses an image ("wouldn't make this image"), try again, reword the prompt, or try the Hero model.

**Fixing a frame without starting over.** Under each frame, type what to change in **Change only this** (for example *close his mouth, lips pressed together; one TV, not two*) and click **Change this frame**. The frame goes to the image model chosen beside Regenerate, with the scene's reference anchors, and only that part changes. **Upload a frame…** uses your own picture instead (made in the Gemini app or edited anywhere). Either way the old frame stays in the history below, so you can go back to it.

**Grey still (scenes with a grey set).** Under the frame, a scene with a grey set (its environment's clay model, or a set of its own) shows a **grey still**: the set seen from the first frame of its camera move, drawn in your browser. **Download grey still** saves it as a PNG. **Generate frame** (and **Generate missing frames**, and the frame made after a revision) sends this still first, with the scene's description and its anchor images, and asks the image model to keep the still's layout and camera angle in the finished look. The new frame says **from the grey still** under it; earlier frames stay under Earlier versions (only the last three versions are kept, so download a frame you want to keep first). A scene with no grey set, or a browser that cannot draw 3D, gets a frame without the still.

### Printing the storyboard

**Print storyboard** (or your browser's print command) prints an overview page with the treatment, anchors and timeline, then one scene per page. Choose "Save as PDF" to make a file.

## Production tab

The Production tab shows **one scene at a time**, so you can work through Google Flow without losing your place. Use **← Previous**, **Next →**, the dropdown, or the **← →** arrow keys. The dropdown marks finished scenes with ✓ and shows how many are complete overall.

### Save the video sequence to the song spec

The **Video sequence** line at the top of the Production tab says whether the song spec has your video sequence: one line per scene, its start time and its clip name, for example `[00:26.00] 03_Verse1A_26-39.mp4`. It reads "Up to date", "Out of date: your scenes changed", or "Not in the song spec yet".

- **Save video sequence to song spec** writes the lines to the **Video sequence** section of the shared song spec and changes nothing else. If the section was edited by hand or written by another tool, the app asks first. It works even when there is no song spec yet; it creates one.
- **Preview the lines** shows exactly what will be written.
- To keep a file, use **Download** in the **Song spec** panel above the tabs.

The button is off until the project has scenes.

### Clip files and Google Drive

The **Clip files** card at the top of the Production tab keeps track of the clips you downloaded and can save them to your Google Drive. A video made or added on a scene in this app (with the Gemini API, or with **Add a video you made elsewhere**) is used here by itself, with nothing to download or pick: the newest one of each scene, unless you choose another with **Use as this scene's clip** in its kept list.

- **Add clip files…** lets you choose the downloaded videos (several at once). Each file is matched to a scene by its name: the exact file tag first (capital letters don't matter), then the scene number at the start of the name (`3_take.mp4` goes to scene 3). A matched scene gets *Downloaded* ticked, and *File tag applied* too when the name was the exact tag. The card says how many matched, lists files it couldn't match ("Not matched: …") and files matched by scene number only (Save clips to Drive renames those to the file tag). Adding a clip for a scene that already has one replaces it.
- The list under the buttons shows each scene's file tag and its state: *No clip yet*, *Clip added (this session)*, *On Drive*, or *Clip added earlier — add it again to upload*. The same line shows under **File tag** on each scene. Videos can be hundreds of MB, so they are kept only in this tab, never in the browser's storage: after a reload only the name is remembered, and you add the file again to upload it.
- **Save clips to Drive** signs in to Google (only access to files this app made, nothing else in your Drive) and saves to `My Drive / GP Song Tools / <song title> /`: the clips go to `clips/` named by file tag, the newest anchor and keyframe images to `images/` (`anchor_<name>.png`, `keyframe_<NN>_<Section>.png`), and the project file (the same `.zip` as Export project) to `projects/`. If the song spec has no title, the app asks for one, because the folder is named after it; it also fills in the spec's Drive folder. If a folder with that name already exists, it asks whether to use it.
- Files already on Drive with the same name and size are skipped, so you can save again after adding more clips. A clip with the same name but a different size asks first ("Replace N clips already on Drive?"). Images and the project file are updated without asking. You see progress as it goes, can **Cancel**, and get a summary of what was uploaded, skipped or failed. If Google sign-in expires, click the button again.
- The **Song spec** panel above the tabs also has **Save to Drive** and **Open from Drive…** for the song spec file itself.

### Producing a scene in Google Flow

For each scene, in this order:

1. **Download the reference anchors** shown under *Reference anchors*, and attach them to your prompt in Flow as reference images. A character with a character sheet has two buttons, **Download anchor** and **Download sheet**: use whichever works better for that shot.
2. Click **Copy prompt** on the *Google Flow base prompt* and paste it into Flow. Generate the clip.
3. If the scene has an extension, click **Copy prompt** on the *Extension prompt*, paste it, and extend the clip. **Copy timeline mark** copies a note such as `Extend +4s: 00:24 to 00:28`, the point on the song's timeline the extension must reach.
4. Download the finished clip.
5. Rename it to the **file tag** shown at the bottom (click **Copy file tag**), for example `02_Verse1A_12-28.mp4`. The tag is the scene number, the section, and the start and end seconds, and it is how every later step finds the clip.
6. Tick the boxes in the **Checklist** as you go: *Anchors attached*, *Base clip generated*, *Extension generated* (only for extended scenes), *Downloaded*, *File tag applied*. Ticks are saved with the project.

Google Flow's own screens change, so this guide doesn't describe them; the app only prepares what you paste in.

#### Optional: make the clip with the Gemini API instead of Flow

Every scene without a Blender reference video has a **Make it with the Gemini API instead of Flow** panel under its base prompt. It sends the scene's newest **frame** as the first frame, the **character images** of the scene (a tick box for each) and the **prompt**, which you can edit in the panel first (the scene card keeps its own; **Back to the scene's prompt** restores it), to Google's video model with your Gemini key. Choose a resolution (each shows its price; 360p is about 2 cents a second), then **Make the clip**, which asks you to confirm the cost. Words Google's filter tends to refuse are flagged with a one-click swap, and with lip syncing off any singing or talking left in the prompt is flagged too. The video plays in the panel, is kept in this browser (a refresh doesn't lose it), and becomes the scene's clip for **Save clips to Drive**; the kept list lets you show another take, choose it as the clip, or delete it. To make two scenes join up, tick **Start from the last frame of scene N instead**: the panel takes the last frame of the previous scene's newest kept video (it shows it) and sends that as the first frame in place of this scene's frame. If the previous scene has no kept video in this browser, pick its last frame as an image under the tick box. In test 35 (scene 6) the character held his look from the frame and the character image on the first try.

**Send to Flow sends only the words.** Flow does not get the frame or any character image, so it makes up the person and the place. For a scene with a recurring character, use this panel, or Flow's *Frames to Video* with the frame as the first frame.

#### Optional: make the clip with Muse Video 2, HappyWan or H3 lip sync (fal)

Every scene has a **Make it with Muse Video 2, HappyWan or H3 lip sync (fal)** panel under its base prompt. It uses your **fal API key** (Settings; buy prepaid credits at fal.ai) and sends everything straight from your browser to fal. Pick the model:

- **Muse Video 2 (Meta)**, the **Draft**: the fastest (about 30 seconds) and the cheapest at 720p. About $0.04 a second until January 1, 2027, then $0.08. 720p only.
- **HappyWan (Alibaba)**, the **Hero**: 480p, 720p or 1080p (about $0.025, $0.05 and $0.10 a second), and it can follow the grey video. It took about 3 minutes in the test.
- **H3 Max Lip Sync (MiniMax)**, for **lip sync**: no prompt. It takes the scene frame and the scene's stretch of the song (at least 5 seconds) and makes the person in the frame sing it, holding the framing; the video is as long as the audio. 480p, 768p, 1080p or 2K (fal's list prices $0.05, $0.08, $0.16 and $0.32 a second; not yet checked against a bill). Use a clear, front-facing frame of the singer.

Gemini Omni (the panels above) stays the **Workhorse**: it is the route tested most, and in a Blender scene it keeps the camera move of the grey video.

The panel sends the scene's newest frame as the first frame, the scene's character images (a tick box each) and the prompt, which you can edit (**Back to the scene's prompt** restores it). **Send this scene's seconds of the song** (on by default for a lip-sync scene, once the song is added on Setup) attaches the scene's slice of the song, silent where the singer must not sing, and puts the lyrics with their times into the prompt so the singer lip-syncs; how well this works is not tested yet. With HappyWan, **Send the grey video** attaches the scene's grey video from step 2. **What is sent** shows the exact prompt. Prices are what fal charged in the 2026-12-22 tests (half fal's list prices); check fal's dashboard. The video plays in the panel, is kept in this browser and becomes the scene's clip. If the browser cannot download it, the message gives fal's link to save it from.

#### Optional: send prompts to Flow automatically

**Where to get the Flow extension.** The app talks to a free Chrome extension called [Flow to Agent — AI Bridge for Google Flow](https://chromewebstore.google.com/detail/flow-to-agent-%E2%80%94-ai-bridge/jialboajnlakejplgommfghiafoniaib) (install it from the Chrome Web Store, in Chrome on the computer you use for Flow; it is not made by this app). It connects Flow to an agent such as this app and lets prompts be sent to Flow automatically, with no API keys. The app calls it "the Flow extension" in its messages, and its local bridge is what answers the app's **Check connection**. The helper described below is a separate, small extension from this app; you can use either, both or neither.

**Setting up the bridge (once).** The extension doesn't talk to this app by itself. It needs a small program, the *bridge*, running on your own computer at `127.0.0.1:8791`, and the app talks to that. You don't write it: the extension's own side panel shows a setup prompt. Copy that prompt and paste it into an AI agent that can work on your computer (Claude Code, for example). The agent creates the bridge, a short Node.js script (by default in `~/.flow-connector-bridge/bridge.mjs`), and starts it. You need Node.js installed. The bridge stops when you restart or shut down your computer, so start it again the same way (ask the agent to start it, or run `node ~/.flow-connector-bridge/bridge.mjs` if that is where it was put). **Check connection** in the app tells you whether the bridge is reachable and the extension is connected to an open Flow tab.

**A safety note about the bridge.** While it runs, it is an unlocked door on your computer: by default it answers requests from any web page open in your browser, and those requests can start generations that spend your Flow credits. Run it only while you are using it, and stop it afterwards. For extra safety you can add this to the setup prompt before giving it to the agent: *"Only accept requests whose Origin header is `https://gp-songtools.github.io` (reject any other Origin with HTTP 403), set Access-Control-Allow-Origin to that origin only, and keep answering the browser's OPTIONS preflight requests the way you do now."* This hasn't been tested with the extension, and if you use the app from another address (for example a local copy), use that address instead.

If you use the **Flow to Agent — AI Bridge for Google Flow** extension, the app can send the base prompts to Flow for you. Open Chrome with the extension active and a Google Flow project tab open (and keep it visible), then:

- **Send to Flow** on a scene's *Google Flow base prompt* sends that one prompt and waits for Flow to finish.
- **Send N scenes to Flow** at the top of the Production tab sends every scene's base prompt one at a time, 15 seconds apart. Scenes with *Base clip generated* ticked are skipped. **Stop** ends it after the current scene.
- **Check connection** tells you whether the extension can be reached. The first time, Chrome may ask to allow access to devices on your local network: allow it.

Flow makes the shortest clip it can unless the prompt says how long it should be, so the app always states the clip's length when it sends, and asks Flow to name the video with the scene's file tag (for example `02_Verse1_20-32`) (and, for a singing scene, where the sung line falls within the clip) unless your prompt already says it. New blueprints ask Claude to write the length and a beat list in seconds into every prompt. When you copy a prompt by hand, set the length in Flow yourself, or check that the prompt names it.

The base prompt's heading and the send-all card show an **estimated credit cost**. It is based on Flow's 720p prices for the Omni 1.2 Flash model (3 credits per second up to 10 seconds, 6 per second after that), so a 10 s clip is about 30 credits and a 15 s clip about 60. Lengths in between are worked out from that rule, extensions aren't counted, and Flow can change its prices, so treat it as a guide and check Flow's own confirmation. The app can't see your Flow account, so on the send-all card you can type the credits you have (read it in Flow) and it will say whether the estimate fits and how much would be left, or how far short you are. The number is remembered in this browser only.

#### Optional: save each clip to your computer automatically (the download helper)

Flow's extension keeps finished clips in its own gallery, and the link it gives the app is only a preview picture. A small companion extension, the **GP Producer download helper**, watches your open Flow tab for each new clip's video and saves it to your computer as soon as it's ready, named after the scene (for example `02_Verse1_20-32.mp4`), inside `Downloads/GP Producer/`. It doesn't upscale, so it never uses credits. To install it once:

1. On the **Production** tab, in the **Send to Google Flow** card, click **Download the helper (.zip)**.
2. Unzip it and put the folder `gp-producer-download-helper` somewhere permanent. Chrome reads the extension from that folder every time it starts, so don't move or delete it afterwards.
3. In Chrome, open `chrome://extensions` and turn on **Developer mode** (top right).
4. Click **Load unpacked** and choose the unzipped `gp-producer-download-helper` folder (the one containing `manifest.json`).
5. Go back to GP Producer, reload the page, open the **Production** tab and click **Check connection**. The card should now say the download helper is installed and show a tick box, on by default, to save each clip.

If Chrome shows a "Disable developer mode extensions" message when it starts, choose Cancel: it appears for every extension loaded from a folder. To update the helper (the app tells you when yours is out of date), replace the files in the folder and click the circular arrow on its card in `chrome://extensions`. To remove it, click **Remove** there and delete the folder.

**Automatic saving:** when a scene finishes, the helper finds that clip's thumbnail on your Flow tab and hovers over it for you (and, if that isn't enough, presses the play button on that tile), so Flow loads the video, and then saves the clip. The Flow tab must be open and visible, because Chrome doesn't load previews in a hidden tab. If the helper can't find the thumbnail or the preview doesn't start, it says so and you can hover over the clip yourself and click **Save clip from Flow**. It works from the single-scene button and from send-all. The helper only moves the pointer over the tile and presses a button labelled "play"; it never presses anything else.

How it picks the clip: when the helper can tell which preview picture a video belongs to, it saves exactly that clip. Otherwise it takes the newest video that appeared in your Flow tab since that scene was sent and is the right length (to within half a second, so a 13-second clip never passes for a 12-second scene). The exact match is remembered only while the page stays open; for a scene sent in an earlier visit, the helper falls back to the length rule. So keep the Flow tab open and visible while clips generate, and check the first few saved files to make sure each holds the scene it is named after. If the helper doesn't find it, the message under the scene says what it did see, and nothing is saved. If the automatic preview doesn't work, Flow doesn't load a clip's video until you preview it, so hover over the clip's thumbnail in Flow's gallery until the preview plays, then click **Save clip from Flow** under the scene. If a thumbnail doesn't preview on hover (this can happen right after you refresh the page), click the small play arrow on it instead, or make the window a little narrower so the arrow shows. You don't need to open the clip. If you have several clips of the same length, preview only the one you want to save, because the helper tells same-length clips apart by when they loaded. That saves the clip without generating anything again, so it costs no credits.

The helper only answers this app. It notes only the addresses of the videos Flow's page loads (not the page, not the video data), learning them from the browser's network events and from a tiny script that runs only on Flow pages and reports the addresses and lengths of the page's video elements. It saves one file when asked and never upscales. After installing or updating it, reload your Flow tab once so that script starts.

**Downloading the finished clips.** The extension can download every clip in the Flow project for you, but its batch download always picks the highest resolution (1080p for video). That is an **upscale**, and Flow may charge credits for it, so the app's **Download all clips from Flow (upscaled)** button stays off until you tick the box that says you understand. It starts unticked every time the page opens. The files go to your browser's download folder, which the app can't see or change. If you'd rather not upscale, download the clips yourself from the extension's panel or from Flow. Because each prompt asks Flow to name the video with the scene's file tag, the downloaded file is usually named right already.

The app doesn't tick your checklist for you: look at each clip in Flow first. Extension prompts and reference anchors are still done by hand. If Flow rejects a prompt for its safety rules, or your quota runs out, the message says which. Without the extension nothing changes: copy the prompts as before.

### Optional: start a scene from a Blender reference video

For a scene where the **camera move or a character's path has to be exact**, you can start from a rough render instead of from text alone. You make a plain grey version of the scene in Blender (boxes for objects, a cylinder and a ball for a person, a camera that does the move), add that video in Flow as a **reference video**, and give Flow a prompt that says what to keep from it and what to change. Flow then keeps the camera path, layout and timing, and restyles everything else. This is optional and advanced, and it only works with Flow's Omni models, which accept a reference video. The app doesn't make the render: Blender, and somewhere to run it (your own computer, or a cloud notebook such as Google Colab), are yours to set up.

On a scene, tick **This scene starts from a Blender reference video** (under the anchors). A framed panel opens with three numbered steps, each labelled with where it happens: **Step 1 in this app** (describe the scene), **Step 2 in Google Colab** (render the grey video) and **Step 3 in Google Flow** (generate the scene). Each step has its own buttons beside it, so you don't have to scroll to the top of the tab. The **Blender reference shots** card at the top lists every such scene with a **Go to scene** button that jumps straight to that scene's panel. Its **Optional: render all scenes in one go** section is closed until you open it, so it stays out of the way when you work one scene at a time.

**Step 1: fill in:**

- **Camera move to keep** (required): for example *a locked-off camera*, or *a slow, smooth 90-degree arc around the set at a constant height*.
- **Camera height and angle to hold** (optional): for example *elevated, looking down about 30 degrees, no horizon visible*. Flow tends to drift toward eye level late in a clip unless told.
- **Objects**: the grey set has four objects (a large central box, a low box in front of it, a tall box behind it and a sphere to the right), and the panel lists all four, so there is nothing to count. For each, say **what it becomes** (*a rooftop air-conditioning unit with fan grilles*). Say what each one is. An object you leave blank is still in the video, and Flow decides what it becomes.
- **Build the set from this scene** (any scene that is not a rooftop): click **Suggest the set from this scene** at the top of step 1. It needs your Anthropic key. Claude reads the scene's description and proposes the objects and where they stand, the camera path, and the figures (walking, standing, rising out of the ground, tipping a hat), plus the camera, look and figure wording for the prompt. You see the proposal first, with warnings (a walk that is too slow, a lane too close to an object); If there are warnings, **Ask Claude to fix these warnings** sends them back once, with the proposed set, and shows the corrected set instead (you can press it again). **Use this set** applies it, **Discard** throws it away. After that the objects list shows this scene's own objects and you say what each becomes, and the SHOTS block and the prompt use them. **Use the grey rooftop set instead** goes back. **Its name in Flow** (a box on each figure): type the name Flow gave the character's image (for example `Ghoul`). The prompt then calls the character `@Ghoul`, which kept the character from appearing behind the gate in one test. **Spread the greys automatically** (under the objects list, on for a new suggestion) gives things that overlap on the picture different greys, so Flow does not read a figure and the gate behind him, or a cart and the ground, as one shape; a number you type in an object's or figure's shade box always wins. A suggested set has not been checked in Blender: look at the middle frame in Colab before the full render.
- **A figure that walks in:** Claude now gives a figure who comes into the scene a walk-in (a path from outside the picture to where it stops, when it walks, and a turn to face the camera) instead of rising out of the ground. In the tests every rise disturbed the whole picture where the figure came into view, and walk-ins from the edge did not. The SHOTS block writes it as `path=[...]`, `t=(start, end)` and `face_end=(dx, dy)`, and the panel shows "walks in from (x, y) to (x, y) between a and b s". An amber warning appears for a walk that is too slow, a walk that runs outside the clip, a stopping place that is out of the picture, two figures that end up less than 1.5 m apart, a path that nearly touches an object, and a rise.
- **Colours are chosen for you:** Claude gives each figure its own muted colour (slate for the first, ochre for the second, olive for the third, beige for the fourth), so Flow keeps several characters apart; you can change a figure's colour in its Colour list. A warning appears when two figures share a colour or one is a strong colour (red, blue, green, orange, yellow, purple): a red stand-in once turned into red clothes.
- **Names for the other images in Flow:** besides each figure's name, a **Scene image name in Flow** box (above the look) and a **name in Flow** box on each object of a suggested set. Type a name only for an image you attached and named in Flow: the scene image (the first frame, a picture of the place), or a distinctive prop that comes back (a lantern, a car). The prompt then says "The attached scene @Room shows the look of the place and anything on a screen in it" and calls the prop @Lantern; everything else stays plain words. Claude never writes an @ name itself, so the prompt never has a tag with no image behind it. Flow takes at most 6 reference images in one prompt: a note appears when a scene names more.
- **Pictures cut by the edge:** an amber warning names an object that the camera move leaves partly outside the picture at the start or end (a TV cropped at the end of a push). It can also name scenery that is meant to run off the edge, so read it as a prompt to look, not an error.
- **Where the camera stops:** when a scene has its own straight camera move, the prompt adds a sentence after your camera text with the size of the move (about N metres), whether it eases, and that the camera never gets closer than at the end of the reference video and does not keep moving after it ends. Without it Flow can keep pushing in until the TV fills the frame (tests 20, 21 and 22). If your own camera text says "slow at first and faster through the middle" but the render eases in and out, change your text to match.
- **The prompt is four plain paragraphs** (camera and the character images, the objects, the characters, then audio, look, footer and length). **Look footer for every reference prompt** (in the Blender reference shots card, once for the whole project) is text added to the end of every scene's prompt, so the look stays the same from scene to scene: describe the finish in positive words and keep lens words out of it. **How the prompts point at your images** (the two choices under the style box, once for the project) decides how a prompt refers to the images you attach in Flow. **By attach order** (the default) writes "the second attached image is Dev", with no @, and the scene panel lists the order to attach them in: the scene image first, then the characters, then the props. **By @Name chips** writes @Name on the first mention of each image only and the plain name after, because a pasted @Name is only text in Flow: you retype the @ on each first mention and pick the image to make it a chip. The attach-order way has not been tested in Flow yet; chips (with every mention a chip) worked in tests 17 to 22. **Target style for every reference prompt** (the box under it, also once for the project, optional) names the finish, for example "stylised dark-fantasy live action": each prompt's first paragraph then says the grey video is only a guide to the blocking, shapes and camera, to be rebuilt in that style. Claude also reads the style and the footer when it suggests a set, so each scene's look stays inside them and does not repeat the footer. This wording is untested in Flow, so leave the box empty to get exactly the prompts that worked in tests 19 to 22. The prompt also says "no music" so Flow does not add generated music under a clip that gets your song later. **Colour** on a figure (muted slate, ochre, olive in the Colour list) makes it a flat colour in the render so each character is its own colour; the prompt then says "Replace the solid slate placeholder figure with @Name..." and that there is no colour cast. In tests 17 to 19 a slate and an ochre stand-in did not tint the result.
- **Stand-in figures**: the panel starts with two, a tall slim one in the far lane (walking left to right) and a short stocky one in the near lane (walking right to left). For each, say what it becomes (*a man in a long dark trench coat*). Its walk is filled in as a straight left-to-right or right-to-left walk, so you only type a motion to change it. Use **Add figure** or **Remove** to match the scene: the number of rows is the number of figures in the render. Keep a figure's motion to walking; asking one to wave or look at the other made Flow stop them.
- **The finished look** (required): setting, materials and light.
- **Render numbers** (optional): the camera's **arc** in degrees (0 is locked off), **distance** and **height**, and for each figure its **lane**, which way it **walks**, its **walk length** and **body height**. A blank box uses the value shown in it, which is what held up in testing: a camera 16 m back and 8 m up, lanes 1.8 m apart, and a walk of about 1.2 m a second. These numbers go into the render notebook (below), not into the Flow prompt.

The app writes one plain paragraph from these, with the exact clip length and the file name at the end, and shows it in Step 3 under **Reference-video prompt**. **Copy prompt** copies it.

The panel shows amber notes under Step 1 when something is likely to go wrong: an object not yet described, or a figure asked to do more than walk, such as waving at the other figure. In testing, a prompt that had one figure wave at the other made Flow stop them and turn them towards each other. When two figures walk in opposite directions, the prompt also says they cross paths, pass without touching and stay separate people, as in the tests that worked.

**Step 2: render the grey video and add it.** Everything to do with the grey video is in this step: the Colab render, the box to add the finished file, the list of grey videos kept for the scene, and the buttons that make one without Colab. The first time, click **Download render notebook**, open it in Colab (File, Upload notebook) and run its setup cell once. The notebook has three cells: setup, then **settings and SHOTS** (the options and your shots: you edit this one), then **render** (the script: you never edit it, and when the app gets an update that changes it you paste the new version over it, leaving your settings alone). Every time: click **Copy SHOTS block**, paste it over the `SHOTS` list in the settings and SHOTS cell, choose a GPU runtime (Cycles only) and run that cell, then the render cell. It shows the scene's middle frame first; if heads are cut off or figures overlap, press Stop and change the numbers. Otherwise let it finish: `shotN.mp4` is saved in your Drive under `BlenderRenders/shots`. Download it. For a faster, flatter render, set `ENGINE = 'WORKBENCH'` in the notebook's settings (about a minute for a 9 s shot; the first run installs a virtual screen, and Flow followed it as well as the Cycles render in test 21). To look at another moment, for example the end of a camera move, set `CHECK_FRAMES = ['end']` in the notebook's settings (or `['start', 9.5, 'end']`; a number is seconds into the clip). Each extra frame is shown and saved next to the middle frame as `shotN_end.png` and so on, and they cost only a few seconds each.

**Step 3: generate it in Google Flow.** Add `shotN.mp4` as a reference video (Omni models), and a character's anchor image too if you want their look (crop one view, such as the front view, out of the character sheet: a sheet with several views of the character can make Flow draw several copies of them). Click **Copy prompt**, paste it into Flow's prompt box, press Generate yourself, check the clip and tick the checklist.

**This prompt replaces the scene's text prompt.** Flow generates from the reference video, so while the box is ticked, *Send to Flow* is not offered for that scene and the send-all card skips it. Sending both would pay for the scene twice. Untick the box to go back to the text prompt. Your entries are kept.

The **Blender reference shots** card at the top of the Production tab lists every scene that uses a reference video, each as a pair named by scene number: scene 3 is `shot3.mp4` (your render) and `shot3.txt` (the prompt). **Download shot prompts (.zip)** gives a folder holding only the `shotN.txt` files, each containing just the prompt. Save each render beside its prompt as `shotN.mp4`, then add the folder to a tool that takes prompt and video pairs, such as a Flow extension that accepts a batch. A scene that still lacks its camera move or look is listed as not ready and left out of the zip.

**Rendering all the shots at once.** The same card has **Copy SHOTS block** and **Download render notebook**. The notebook is a Google Colab template that renders every scene's clay video in one run and saves each as `shotN.mp4`. Open it in Colab, run its one-time setup cell (it saves Blender into your own Drive), then paste the SHOTS block over the list in the settings and SHOTS cell and run it. Then run the render cell: it first renders the middle frame of every shot, shows each under the cell and saves it as `shotN_anchor.png`, so you can check that every head is in frame and the figures are clearly apart. If a framing is wrong, press Stop before any video is rendered; otherwise it carries on and renders every `shotN.mp4` in the same run. `PREVIEW = True` renders the middle-frame images only. Each shot's length comes from the scene's clip length, so the video, the walking speed and the prompt agree. The notebook is a starting point and runs in your own Colab account; the app never runs it for you.

Things this has not settled: how long a reference video Flow accepts (4, 10 and 15 seconds worked; longer wasn't tried), what a reference-video generation costs in credits (a 10-second clip cost 30 and a 15-second clip with an image reference cost 60; the estimates in this app are for text prompts), and how well more than two characters hold together (two figures crossing worked once their lanes were 1.8 m apart; at 1 m Flow lost one of them). A grey stand-in has no face, so this suits wide and moving shots better than close-ups of the singer; the app says so on a singing scene. See `docs/RENDER_PACK.md` in the repository for what was tried.


**Optional: generate here with the Gemini API.** Under the scene's reference-video panel, a collapsed section "Optional: generate here with the Gemini API instead of Flow" lets you skip Flow. It sends the grey video chosen in step 2 (3 to 15 seconds); the panel names it. The images in the order listed fill themselves from the project's own anchors when the slot's name matches an anchor's name (Dev with an anchor called Dev, Lantern with Prop: Lantern); otherwise choose one from the list under the slot (places and this scene's storyboard frame for the scene image, characters and their sheets, props), or pick a file by hand. A choice you make is saved with the scene, choose a quality, and click Generate. It uses the Gemini key from Settings and sends the files straight from your browser to Google. The default is 360p, a cheap draft (about $0.18 for 8 seconds; the cost is on the button). **Run the same at 720p** repeats it at higher quality (about $0.56). A generation is paid and is never retried automatically; use **Stop waiting** if you give up. **Apply the change** sends a follow-up edit to the last result; the camera framing may shift, so check it. **Save the last frame (PNG)** keeps the final frame for continuity. After you watch it, one click on Worked, Partly or Failed adds a short line to the results log (e.g. "API 360p 8s, $0.18."), with an optional one-line note. Videos carry a SynthID watermark, and the model is not available in the EEA, Switzerland or the UK. The request names the task as an edit (Google's docs list `edit` and `extend`; without it the model sometimes continued the clip after its end). If the answer still comes back as your grey clip followed by the new clip, the app notices (the file is longer than the grey clip), cuts the new part out as an MP4 in a few seconds, and shows and keeps only that part, so the preview, the downloads and the last frame are all the generation. The prompt also says how many people appear (so a close portrait is not added as a second copy), what each attached character image is for (the look only; place and action come from the grey video), and, when the camera moves, that the objects do not drift on their own. These came from tests 24 to 26 and are untested on other shots: use **Start from the last frame of the previous scene (experiment).** When the scene before this one has a result made in this panel (or a frame you pick), tick the box to attach that frame as one more image, after the others, and add one sentence to the prompt saying it shows how the shot should begin. The frame is kept only for this session, and the box is off by default. It has not been tested yet: the grey video still sets the camera and the layout, so if the frame fights the clay, leave it off. **Edit the prompt before sending** to remove one for a try. **Edit the prompt before sending** opens the exact text that will be sent, so you can add a line for one try; the scene's own prompt is not changed. Files above about 10 MB are refused with a message.

**The camera path as numbers.** When a scene has its own set, the camera's start, end and the point it looks at are boxes, in metres, under the camera text. Change the end to pull the camera back (the camera starts at negative y and looks toward +y, so a more negative y on the end is farther back) or shorten the move. The prompt's "about N metres" (to the nearest half metre) and the SHOTS block both follow these numbers, so after a change copy the SHOTS entry into Colab cell A again. A box that holds something that is not a number goes back to the old value.

**An arc around the subject.** The **Arc (degrees)** box under the camera numbers turns a straight move into an arc: the camera starts at the start point and travels that many degrees around the point it looks at, keeping it in the middle of the picture. A positive number moves the camera to its own right, a negative one to its left. Its distance from the look point and its height go from the start's to the end's, so an arc can also push in or rise; the end's direction does not matter, and the app moves the end point onto the arc, where the camera really stops. 0 or blank is a straight move again. Claude's suggested set uses an arc when the scene asks for one (an arc, an orbit, circling), puts the look point on the subject and centres the set on it. The map draws the arc as a curve, and the prompt says "one smooth arc of about N degrees around the subject, moving to its right (or left)". An arc sees the set from new sides, so two warnings watch for it: **the camera goes through** an object (a wall in its way) and an object **stands between the camera and what it looks at** at some moment. For a room, keep walls only on the far sides of the arc. A set with no camera path (the clay then uses a high camera 16 m away) has **Give it a camera path**, which adds a locked camera to edit. The first arc (scene 3, test 33) worked first try through the Gemini API. If you use Colab, paste the new render cell B into the notebook.

**Image names from the scene's anchors.** When you use a suggested set, the app fills in the empty image names from the anchors attached to the scene: the scene image from the one place anchor, each figure from the character anchor its words name (or the only character left), and a prop from an anchor its name mentions. "Character: Dev" becomes `Dev`. A name you typed is never changed. For a scene set up before this, a line above **Scene image name in Flow** offers **Fill the names from this scene's anchors** and lists what it would fill. The Gemini panel shows one image slot per name, so without names it shows none.

**Generated videos are kept.** Every video made in the Gemini panel is kept in this browser, so a refresh no longer loses it, and the newest comes back when you open the scene. **Videos kept for this scene** (under the result) lists them all with Show, Download and Delete. They are not in the project backup file, so download the ones you want for good. Videos made before this change were lost on refresh, but their ids were saved on the scene: **Get them back from Google** asks Google for them again, which is free and generates nothing. Google keeps them only for a limited time, so do it soon.

**Add a video you made elsewhere.** In the Gemini panel, **Add a video you made elsewhere** takes a video from Flow, the Gemini app, or one you downloaded before, and keeps it with the scene's videos in this browser: it is shown as the scene's result, its last frame can start the next scene, and Worked, Partly or Failed logs it as made elsewhere. Nothing is sent anywhere. Google's follow-up edit and Get it again do not apply to it.

**Words Google refuses.** Google's video filter refuses news, politics and government framing even with an invented character (test 34): a politician at a podium with flags in a news studio was refused as "a real person's likeness", and the same shot went through as a showman at a presenter's stand with banners on a variety show stage. The Gemini panel lists such words above the Generate button, and **Swap them for show-business words** puts a swapped prompt in "Edit the prompt before sending" for you to check. Claude's set suggestions use show-business words from the start. When Google refuses anyway, the error explains what to try; a refusal costs nothing.

**A figure's body height.** Each figure in a scene's own set has a **Body height (m)** box beside its facing. It is the height of the shoulders; the head sits on top and is drawn about twice life size, so a standing adult at 1.5 is about 1.95 m to the top of the head and looks stubby, which is fine (Omni draws a normal person from the character image). Use about 0.95 for a seated adult (with a chair under it) and about 1.0 for a child. Blank uses the default.

**A crowd behind the main person.** For a scene with one or two figures, the prompt normally says exactly how many people appear and that no one else does (this stopped a doubled Dev). When the set's objects or the look name a crowd, an audience, a camera crew, reporters or the like, the prompt says instead that they are the main people in the foreground and that the crowd stays in the background, with no one coming forward and no copy of the main person among them. Claude's set builds such a crowd as one or two low boxes named for what they are, never as figures.

**Numbers you give Claude are kept.** Numbers typed in **Anything to add** (a position, a height, an arc and its direction, a body height, a time) are now used exactly, even where they break one of Claude's rules (it then says so in its notes). Two more warnings come from test 33: a figure that **faces away from the camera at the end** (the last frame shows the back of its head; for a profile, end the camera at right angles to where it looks), and a figure that **sits but is standing height** (give it a body height of about 0.95 and a chair under it, unless a desk hides its legs).

**Make the grey video in the browser or on GitHub instead of in Colab.** In step 2, a closed section has two buttons. Each video they make is kept for the scene (one from the browser, one from GitHub, and any file you add in step 2) and stays in this browser until you delete it, so a reload does not lose it. The newest one is used for Gemini at once; **Use this one for Gemini** under each kept video, or the "Kept grey video" list in step 2, switches between them. Kept videos are not part of the project backup file. **Render in this browser** draws the scene in the tab itself (the same objects, camera path, figures, head turns, leans and rises as the notebook, with the grey shading fitted to Blender's Workbench) and saves an MP4. It needs no account or key, takes seconds to about a minute, and needs a recent Chrome or Edge (the browser must be able to make H.264 video and 3D graphics). In a test the shapes, camera move and timings matched the Blender render frame for frame and the grey levels were within a few percent, but the edges are a little cleaner and the shading is an approximation, so compare it with Colab before you spend a generation on it. **Render on GitHub** is the second route: It sends this scene's SHOTS numbers (what is shown now) to a GitHub Actions job that runs the same Blender Workbench render as the notebook, then brings the `shotN.mp4` back and fills in the grey video of the Gemini panel below. It takes about 3 to 5 minutes and is free on a public repository. One-time setup: in GitHub, make a fine-grained token for this repository only, with **Actions: read and write** and **Contents: read**, and paste it in Settings ("GitHub token", kept in this browser only). The render workflow must be on the main branch. The token is sent only to GitHub. **Stop waiting** stops the page waiting; the job itself keeps running on GitHub. This is an experiment to compare with Colab: Colab stays the tried route.

**A figure's facing and timed actions as numbers.** When a scene has its own set, each figure has a **Facing (x, y)** pair and a list of timed actions: from second to second it turns its head, turns its body, leans, nods or shakes its head. Use **Add a timed action**; each lasts at least 0.8 s and must fit inside the clip. The camera is at negative y, so a facing of (0, -1) looks at it. These numbers go into the SHOTS block, so nothing is added by hand in Colab. The sentence about the action in the prompt is still the figure's own "how it moves" text. Only the head turn has been seen working in Flow and the Gemini API.

#### Camera numbers and stepping through a scene

Under the scene's camera path, **Looking at (end)** sets where the camera looks when the move ends (empty: it keeps looking at the same point), and **Lens (mm)** sets the lens (empty is 35; smaller is wider, about 20 to 24 for a small room). Both go into the grey still, the browser render and the SHOTS block.

**See the set** has two tabs. **Map** shows the set from above; **Render** shows the clay frame as the grey video draws it. The **◀** and **▶** buttons, or the left and right arrow keys once you have clicked the map or the picture, step through the scene one second at a time. The map marks in pink where the camera is at that second, what it sees and where the figures stand; the Render tab shows that second's frame. The line below gives the camera's position and look point at that second.

#### Clay models of environments

Each **Environment** anchor (the apartment) can have one grey **clay model**: its walls, doors and furniture in fixed places. Make it on the Blueprint tab, on the environment's card, under **Clay model**: **Build the clay model with Claude** (Claude reads the environment's description, its anchor image and the scenes set there, and proposes a model at real size, marked **Not saved yet** until you click **Use this model**; no scene uses it before that, and it is lost if you leave the page); once saved, the card says **Saved. Used by scenes ...**, or that no scene calls for the environment yet (a scene uses the model when the environment is one of its anchors), or **Take scene N's set** to turn a scene's existing grey set into the model. The card shows the model as a **3D view** you can move around in (**Look around**: drag to circle it, scroll to come closer; **Walk inside**: you stand in the middle at eye height, drag to look, W A S D or the arrow keys to walk and turn; **Reset view** goes back; under it, the eye position as camera numbers for a scene) or, with the **Map** button, as a map from above with each object's name on it (scroll the mouse wheel or pinch to zoom on the point under the pointer, drag to move it in any direction, **+** and **−** to zoom, **Reset the map** to see it all again; the scenes' maps zoom the same way); below are what each object becomes and its numbers to edit.

**How to see that a scene uses the model.** On the Production tab, a scene that calls for an environment with a clay model shows **Clay model: (the environment)** at the top of its Blender section, even with the box unticked. Tick **This scene starts from a Blender reference video** to see the model in the scene's map and render, set the camera and make the grey video. A scene with no grey set of its own gets the model with a still camera at eye height just inside the near wall, looking at the middle, with a 24 mm lens: a start to change. Its figures are kept.

Every scene that calls for that environment (it is in the scene's anchors) then uses the model automatically. The scene keeps its own camera, figures and any props of its own. With the box ticked, scenes drop their old copies of the furniture when a model is taken or accepted. In a scene's Blender section, objects that belong to the model are ticked **model**; moving one there moves it in the model and so in every scene of that environment. **Suggest a new set** for such a scene asks Claude only for the camera, the figures and extra props, inside the model as it is. **Remove the clay model** leaves each scene its furniture as its own. The SHOTS block and the Blender notebook see one plain list of objects, as before.

### Reading the clay numbers

The grey clay is described by plain numbers: the camera, each object and each figure. They are all in **metres**, as `(x, y, z)`.

- **x** is across: bigger is further right in the picture, smaller or negative is further left.
- **y** is distance away from you: the camera starts at a negative y and the room is at positive y, so bigger is deeper into the room.
- **z** is height above the floor (`0` is the floor; a camera at `1` is about hip height).

Picture a map from above, with you at the bottom looking up the page: across the page is x, up the page is y. **See the set from above** in the scene's panel draws exactly that map from your numbers, so you can see a change before you render.

**The camera** has `start`, `end` and `target`, and optionally `arc`. Without `arc` it moves in a straight line from start to end and keeps looking at the target; with `arc` (degrees) it travels around the target instead, as described above. A push-in is an end that is nearer the room (a bigger y than the start); a pull-back is a smaller y. The prompt's "about N metres" is the length of that line, to the nearest half metre. To pull the camera back, make the end's y smaller (for example -2.2 in place of -1.7). To slide the whole view sideways, change x on both start and end.

**An object** has `loc` (the middle of it) and `scale`. **`scale` is half the size**: `scale=(0.7, 0.05, 0.4)` is 1.4 m wide, 0.1 m thick and 0.8 m tall. Its edges across are `loc x - scale x` and `loc x + scale x`. `rot` turns it in degrees; `shade` is its grey from 0 (black) to 1 (white).

**A figure** stands at `x0` (across) and `y` (depth); `face=(x, y)` is the direction it looks, and the camera is at negative y, so `(0, -1)` looks at the camera. `acts` are its timed moves.

Common fixes:
- The camera ends too close: make the end's y smaller.
- Something is cut off at the left or right: move it toward the middle (x), or move the camera's x the other way.
- Two things should be further apart: change one's x, and move everything that goes with it (a desk top, its legs, the lamp and the person at it) by the same amount.
- Something is too big: make its `scale` smaller (halve it to halve the object).

**Changing them in the app.** Under the map, **Position and size of the objects, and move several together** has boxes for each object's position (x, y, z), half-size and turn; the map redraws when you click out of a box. To move things as one, tick the objects (and figures, and the camera if you want) and type how far to move them, for example 0.4 in x to push the desk, its legs, its lamp and the person at it away from the TV, then click **Move the ticked things**. A figure moves across and away, never up. A number outside the set (60 m) or a blank is refused and the old number returns.

After any change, copy the SHOTS entry into Colab cell A again, render the clay and look at it before you spend a generation.

**Step 4: record how it went.** After you have seen the clip, open the scene's **Step 4: record how it went**, choose **Worked**, **Partly** or **Failed**, say which renderer made the grey video (Cycles or Workbench) and write what you saw: what held, what drifted, flicker, colour tint, cost. **Save this result** keeps your note together with the setup and the prompt as they were at that moment, so you can compare tries on the same scene. The notes go to Claude the next time you ask it to suggest a set, for this scene or any other scene of the project (the most recent 12), as evidence: it repeats what worked, avoids what failed, and says so when a scene needs something none of your results cover. A note can be deleted at any time. Results are saved in the project and in its backup file.

### When a clip disappoints: revise the scene

Click **Revise scene with Claude**. A panel opens.

- The **Locked** box shows what can never change: the section, the song time, the length and the file tag. This is deliberate, so the ledger stays valid and your clip names stay correct.
- Under **What went wrong?**, describe the problem in plain words ("the singer turned away from camera", "the dolly move is too fast for 12 seconds") and click **Ask Claude to revise**.
- Claude proposes new prompts. You see a **diff**: green is added, red struck through is removed. Nothing is applied yet.
- **Accept revision** applies it; **Discard** throws it away. The scene then shows **Revised ×N**.
- **Undo last revision** puts the previous prompts back, one step at a time.
- Tick **Re-render the storyboard frame after accepting** if you want a new frame from the new keyframe prompt (it needs a Gemini key and costs an image).

Revisions change prompt text only. If Claude hands back the same prompts, the panel says so; try describing the problem more specifically.

## Post: lip-sync files and exports

### Which scenes are lip-sync scenes

Claude marks scenes with a close-up of someone singing as **LIP-SYNC**, with the exact start and end of the sung line. A lip-sync tool redraws the mouth so it matches the words. The Post tab lists those scenes only, each with its file tag, lyrics and framing reminders (keep the singer's face large and unobstructed, no dissolves or whip pans in the shot).

It also warns you when a lip-sync scene overlaps a stretch the Gemini brief marks as *no vocals*, *echo or delay tail* or *backing only*, because the lead may not be singing there.

### Singing stop tags

A lip-sync tool needs to know when singing has **stopped** while the music carries on. A *stop tag* is a bracketed label at a time, written like `[02:41.00] [INSTRUMENTAL]`. The app understands these:

- **INSTRUMENTAL** — the singing has stopped.
- **ECHO** — there's an echo or tail, so the face shouldn't emote.
- **NARRATOR** — an offscreen narrator is speaking, so the on-screen face must not be lip-synced to them.

Where the tags come from:

- **From the Gemini brief** (its *singing stop tags* section). They are drafts. They stay out of every exported file until you listen and tick **I've checked these by ear**. If you change the brief, the tick resets.
- **Your own.** Type a time and a tag and click **Add tag**. Your own tags count as checked.

For a **NARRATOR** tag, a second box, **Until**, appears. A narrator's words are usually lines in your `.lrc`, so the app needs to know where the narration ends; those lines are removed from the lip-sync lyrics file. If the Gemini vocal map marks stretches as *spoken*, the app offers each one as a one-click **Add … as NARRATOR** button. Check these: spoken lines can also be on-screen characters talking.

### The two text files

- **lipsync-handoff.txt** — for you. Each lip-sync scene with its file tag, times, vocal window, lyric block and framing reminders.
- **lyrics-for-lipsync.txt** — for the lip-sync tool. The whole song in `.lrc` style: a timed line counts as singing, a bracketed tag counts as no singing.

Two settings above the lyrics file control how it is written:

- **Backing vocals.** A lip-sync tool redraws one face per shot, so it can't give a second singer their own mouth; leaving backing lines in would make the lead mouth them. The default replaces a run of backing lines with one no-singing tag. You can instead leave them out, or keep them as sung lines.
- **Narrator and backing tag spelling.** The tags the app makes itself are written as `[INSTRUMENTAL]` by default, because that is the tag a typical lip-sync tool already understands. You can write them as `[INSTRUMENTAL NARRATOR]` or as `[NARRATOR]` / `[BACKING]` if your tool knows those names. Tags you type yourself (such as ECHO) are always written as typed.

Whatever your lip-sync tool is, check one run: confirm it really stops lip-syncing at the tags and skips the narrator's stretch.

### Lip-sync scene by scene: audio slices

Instead of lip-syncing the assembled video, each LIP-SYNC scene can be lip-synced on its own, to exactly its stretch of the song.

**On the scene (Production tab).** Under the LIP-SYNC reminders, **Scene audio slice** cuts the scene's stretch of the song (or of the vocal stem) in your browser, from the scene's start to its end, to the sample. Nothing is sent anywhere. It lists where the singer on screen sings, in seconds from the start of the clip. **Masked to the singing** (the default) is silent everywhere else: outside the scene's vocal window, from an INSTRUMENTAL or ECHO tag (or any tag you typed) until the next sung line, in a NARRATOR stretch, and on backing-vocal lines unless the Post tab keeps them as sung lines. It fades in and out over 20 milliseconds around each sung stretch, so a word is never clipped. **Raw slice** is the same stretch unchanged. **Download audio slice (.wav)** saves the one shown, named `<file tag>_audio.wav` (masked) or `<file tag>_audio_full.wav` (raw). The stop tags are the ones the lyrics file uses: those you typed, plus the brief's once you have ticked them as checked by ear. If the project has no song yet, the scene says to add it on Setup.

When the scene has a clip in this tab, the clip plays **muted with the slice of the song** under it, so you can judge the timing against the real song.

**Add the lip-synced video** takes a video a lip-sync tool made (the Colab notebook below, or any other): it is kept with the scene's videos, marked lip-synced, and becomes the scene's clip for **Save clips to Drive**.

**Test whether Gemini Omni can lip-sync to the song.** Google's documentation says Omni does not take audio yet and ignores the sound of a video it edits, so these two tests will probably be refused or come back with singing Omni made up. Each makes one 360p clip (3 to 15 seconds, the scene's length) from the scene's frame, about 2 cents a second, after you confirm. **Test A: send the slice as audio** sends the masked slice as an audio file next to the frame. **Test B: send it inside a video** makes a video of the frame with the slice as its sound (Chrome or Edge) and asks Omni to edit it and keep the sound. Test B's words are in a box you can change; nothing from the scene is added to them. **Use plain words** swaps in wording that does not mention lips, mouths or syncing a person to audio, and **Back to the lip-sync words** restores the original. If Google's filter refuses a test, the message says which three things it could have objected to: the words in the box, the frame or the singing. **Send silence instead of the song** sends the same test with a silent soundtrack, to tell those apart: if it goes through with silence and is refused with the song, the filter is listening to the singing. Play the result with its sound: it only counts if the lips follow your song. The result is kept with the scene's videos; **Use as the scene's clip** makes it the clip.

**On the Post tab.** **Download lip-sync audio slices (.zip)** makes a pack: for each LIP-SYNC scene its masked slice and the scene's clip (the one loaded in this tab, or else its newest video kept in this browser, such as one made with the Gemini panel or a lip-sync test; both in `scenes/`, named by file tag), `slices.json` (which clip goes with which slice and where the singing is), both text files, and `lipsync-shots.ipynb`, a Google Colab notebook. Unzip the pack and upload the folder to `MyDrive/LipSync/` in Google Drive, open the notebook in Colab with a GPU, set `PACK` to the folder's name in the settings cell, and run the settings cell and then the lip-sync cell. It lip-syncs each clip to its slice with LatentSync (free, open source; version 1.5 fits the free T4 GPU, 1.6 is sharper and needs an L4 or A100), writes the results to `scenes_synced/` with the same names, and prints what worked. It keeps the model and the one package it has to build in `MyDrive/LipSync/_cache` (a few GB), so a new Colab session skips downloading and building them; delete that folder to free the space, or set `CACHE = False` in the settings cell. LatentSync needs the face visible in every frame of a clip (one frame without a face fails that scene), and its result is as long as the audio slice, with the slice as its sound. LatentSync only redraws the lips, sized for speech, so singing comes out small. The notebook's third cell, **Singing (InfiniteTalk)**, animates the whole face from the scene's picture and slice (jaw, lips, head and expression) instead. It needs an L4 or A100, takes about 15 to 40 minutes for a 10-second scene on an L4, downloads about 32 GB of model each Colab session, and writes 480p results to `scenes_sung/`. Add them the same way (**Add the lip-synced video**). The fifth cell, **Singing on RunPod**, runs the same model on RunPod's service for a flat $0.25 a scene at 720p (480p barely moved the mouth), about 2 minutes a 10-second scene, all scenes at once, on any Colab runtime: put your RunPod API key in Colab's Secrets as `RUNPOD_API_KEY`. RunPod fetches the scene's first frame and slice from temporary links in your Drive, which the cell deletes afterwards. The last cell, **Singing on a rented GPU**, runs the recipe that worked on the L4 on a rented RunPod GPU with 48 GB (an L40S or RTX 6000 Ada, under $1 an hour): rent a pod with a PyTorch template, open its JupyterLab, upload the pack zip into `/workspace`, paste the cell into a new notebook and run it; download the zipped results, then stop or terminate the pod.

### Lip-sync on RunPod

The quickest way to lip-sync a singing scene: the app sends the scene to RunPod's InfiniteTalk service and the result comes back as the scene's clip. It animates the whole face (jaw, lips, head and expression) at 720p, takes about 2 minutes a scene and costs a flat $0.25 a scene from your RunPod credit.

**Get a RunPod API key (once).** Sign in at runpod.io and add credit (Billing). Then go to **Settings, API Keys**, click **Create API Key**, give it a name and leave the permissions on **All**. Make an *API key*, not an S3 key. Copy it once: RunPod doesn't show it again.

**Put it in the app.** Open **Settings** (the gear), paste it into **RunPod API key**, click outside the box, then click **Check RunPod**. That check is free. "RunPod answered" means this browser can use it. RunPod's shared service won't test a key for free, so a mistyped key only shows on the first run, as "RunPod did not accept the API key" (nothing is charged then). If it says the browser was not allowed, use the Colab notebook (the RunPod cell) from the pack instead. The key stays in this browser, like your other keys, and is sent only to RunPod. Never paste it into a chat or a shared file; **Forget keys** removes it.

**One scene (Production tab).** On a LIP-SYNC scene, under **Scene audio slice**, click **Lip-sync on RunPod ($0.25)**. It needs the song (or the vocal stem) added on Setup, someone singing in the scene's slice, and the scene's frame or its clip (then the clip's first frame is used). The first time, Google asks you to sign in to Drive: RunPod fetches the picture and the masked slice from temporary links in your Drive's GP Song Tools folder, which the app deletes when the run is done. The line under the button says what is happening (waiting for a GPU, making the video). The result is kept with the scene's videos, marked lip-synced, and becomes the scene's clip.

**Every scene at once (Post tab).** **Lip-sync all on RunPod** shows how many scenes can go and what it will cost, asks you to confirm, and runs them all at the same time, each with its own status line.

**Without the download relay.** RunPod's video server only lets RunPod's own website download its files, so the app can't take the result in by itself. When the run is done, the video plays under the button: save it from the player (the ⋮ menu, then **Download**, or right-click, **Save video as…**), then add the saved file with **Add the lip-synced video**. It becomes the scene's clip, marked lip-synced. RunPod keeps each result for 7 days, and **Open the video** opens it in a new tab. If the Drive files can't be deleted, the message says so; delete the files named `gp-producer-temp-…` from your GP Song Tools folder.

**The download relay (makes it fully automatic).** RunPod's video server only lets RunPod's own website download its files, so a web page like this one can't take the finished video in by itself (Colab can, because it isn't a browser). A *relay* is a tiny Cloudflare Worker of your own that fetches the video and hands it to the app. It is free on Cloudflare's free plan, only fetches links on runpod.ai or runpod.io, only answers GP Producer, and keeps nothing. Set it up once:

1. In GP Producer, open **Settings** and click **Copy the relay script** (it is also below).
2. In the Cloudflare dashboard, go to **Workers & Pages**, click **Create**, start from the **Hello World** Worker, name it `gp-runpod-relay`, and click **Deploy**.
3. Click **Edit code**, select all the code, paste the relay script over it, and click **Deploy**.
4. Copy the Worker's address. It looks like `https://gp-runpod-relay.yourname.workers.dev`. It must be the `workers.dev` address: the app only talks to those.
5. In GP Producer's **Settings**, paste it into **RunPod download relay** and click **Check relay**. "Your relay answered" means it works.

From then on, a finished RunPod video comes straight into the scene. If you already saved a link from an earlier run, paste it into **Already made it? Paste its RunPod link** on the scene and click **Add it as the clip (free)**: nothing runs again, it is only downloaded. If the relay fails during a run, the app falls back to the player, so nothing is lost.

The relay script:

```js
// GP Producer: RunPod download relay (a Cloudflare Worker).
// RunPod's video server only lets RunPod's own website download its files, so GP Producer cannot fetch a finished lip-sync video by itself.
// This Worker fetches it for the app and hands it back. It only fetches https links on runpod.ai or runpod.io, and only answers the
// GP Producer site. Deploy it once (Cloudflare dashboard: Workers & Pages, Create, Hello World, Edit code, paste this, Deploy), then
// paste its workers.dev address into GP Producer's Settings.

const ALLOWED_ORIGINS = ['https://gp-songtools.github.io', 'http://localhost:5173', 'http://localhost:4173'];

const isRunpodLink = (u) => u.protocol === 'https:' && /(^|\.)runpod\.(ai|io)$/.test(u.hostname);

export default {
  async fetch(request) {
    const origin = request.headers.get('Origin') || '';
    const allowed = ALLOWED_ORIGINS.includes(origin);
    const cors = {
      'Access-Control-Allow-Origin': allowed ? origin : ALLOWED_ORIGINS[0],
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Expose-Headers': 'Content-Length, Content-Type',
      Vary: 'Origin',
    };
    const say = (status, body) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'GET') return say(405, { error: 'GET only' });
    if (!allowed) return say(403, { error: 'This relay only answers GP Producer.' });

    const params = new URL(request.url).searchParams;
    if (params.has('check')) return say(200, { relay: 'gp-producer-runpod', ok: true });
    let target;
    try {
      target = new URL(params.get('url') || '');
    } catch {
      return say(400, { error: 'Give the RunPod video link as ?url=' });
    }
    if (!isRunpodLink(target)) return say(400, { error: 'Only RunPod links (runpod.ai, runpod.io) are relayed.' });

    const r = await fetch(target.toString(), { redirect: 'follow' });
    if (!r.ok) return say(r.status, { error: `RunPod answered ${r.status}` });
    return new Response(r.body, {
      status: 200,
      headers: { ...cors, 'Content-Type': r.headers.get('Content-Type') || 'video/mp4', ...(r.headers.get('Content-Length') ? { 'Content-Length': r.headers.get('Content-Length') } : {}) },
    });
  },
};
```

### Exports and backups

- **Download export bundle (.zip)** — for handing files over: `anchors/`, `keyframes/` (named by file tag), `ledger.json`, `ledger.md` (a readable ledger) and both text files.
- **Export whole project (.zip)** — for backup or moving to another browser: everything, including every image version, checklists and revisions. On the project list, **Import project…** restores one as a **new** project (it never overwrites anything). It does not include your audio or your API keys.

## Assembling your video

Outside the app: save your finished, correctly named clips to Google Drive or a folder, and put them in a video editor in order, over your song's audio. Framecut (another GP Song Tools app) can place them for you: after **Save clips to Drive** and saving the video sequence to the song spec, use **Place clips from Drive…** in Framecut (or **Place clips…** with the files). The file tags sort alphabetically into scene order. If you use a lip-sync tool, run it on the assembled video with `lyrics-for-lipsync.txt`.

## Your projects

The project list (click the app's name, top left) lets you **New project**, **Rename**, **Duplicate**, **Export** and **Delete**, and **Import project…**. Open a project by clicking its name; the dropdown at the top of a project switches between projects and keeps you on the same tab.

**Where your data lives.** Projects (text, scenes, images) are stored in this browser's IndexedDB, on this computer. There is no account and no server, so:

- **Clearing site data, using a private window or switching browsers loses your projects.** Use **Export whole project** regularly.
- Settings shows how much storage you are using and offers **Request persistent storage**, which asks the browser not to delete your projects when disk space runs low.
- **Running out of room.** Images are the big part. When your browser's storage is more than 80% full, a yellow bar says so. If a save fails because it is full, a red bar says your latest changes were **not saved**. They are still on screen, but only in memory, so don't close the tab: click **Export a backup**, free some space with **Free space…** (Settings, Storage), and then **Try saving again**.
- **Free space** in Settings shows how many *older image versions* you have across all your projects and offers **Delete older versions**. That removes the "Earlier versions" history only; the current image of every anchor, character sheet and storyboard frame is kept. Deleting a project you no longer need frees more.
- Two browsers or two computers don't share projects. Move one with export and import.

## Keyboard and accessibility

The app can be used without a mouse, with a screen reader, and with zoom.

- **Move around** with **Tab** and **Shift+Tab**. A yellow outline shows where you are. The first Tab stop on every page is **Skip to main content**.
- **Activate** a button or link with **Enter** (and a checkbox or button with **Space**).
- **Production deck:** **←** and **→** go to the previous and next scene. They don't act while you are typing in a box or have a dialog open.
- **Image viewer:** **←** and **→** move between images, and **Esc** closes it.
- **Dialogs** (Settings, Revise scene, the image viewer): focus moves into the dialog and stays inside it while it is open. **Esc** closes it and puts you back where you were.
- **Screen readers:** each page has a heading and a title that names the tab and the project, buttons that repeat on a page (such as several **Copy** buttons) have distinct names, and progress, errors and confirmations such as "Copied" or "Scene 2 of 14" are announced.
- **Colours and contrast:** text meets WCAG AA contrast on the dark background. Meaning is never given by colour alone: errors, warnings and flags also say so in words.
- **Motion:** if your system is set to reduce motion, the app doesn't scroll smoothly or animate.
- **Zoom:** the layout keeps working when you zoom the page, including to 400%. It is designed for a desktop-sized window; a dedicated phone layout is not planned yet.

Known limits: the pictures Gemini makes are described only as "storyboard frame" or "character sheet" with their scene or name, because the app can't see what is in them. If something doesn't work with your assistive technology, please report it with the browser and tool you use.

## Settings reference

Open **Settings** from the top right.

- **Lip syncing:** whether characters are seen singing (see *Lip syncing* under the Setup tab). The same switch is on the Setup page.
- **API keys:** your Anthropic and Gemini keys, with **Forget keys** to remove both. See the safety section below.
- **Claude model and reasoning effort:** the model that writes the plan, and how much it thinks. Higher effort costs more and takes longer; "Model default" sends nothing and uses the model's own default.
- **Gemini image models:** three roles. *Workhorse* is the everyday model for anchors and frames, *Hero* is for the best quality and strict continuity, *Draft* is quick and cheap. Workhorse defaults to Nano Banana 3 (`gemini-nano-banana-3`, paid tier only, same price as Nano Banana 2.1); a Workhorse still set to Nano Banana 2.1 moves to it by itself. The names are just suggestions: use **Test key & list models** to see which models your key can use, assign one to each role, and click **Test** next to a role to render a real test image on your account.
- **Audio brief model:** the Gemini model that listens to your song. It must accept audio and reply with text. The default is `gemini-4-hydrogen`. Buttons under the box suggest four: `gemini-4-hydrogen` and `gemini-3.8-flash` (fast and cost-efficient, good with long audio), and `gemini-4-argon` and `gemini-4-carbon` (heavier reasoning, for a more careful analysis). Names change over time, so **Test key & list models** shows what your own key can use. An older saved setting of `gemini-2.5-pro`, which can't take audio, is switched to the default automatically.
- **Max reference anchors per scene keyframe:** how many anchor images are sent with each storyboard frame (1 to 6, default 3).
- **Storage:** usage, a list of older image versions you can delete to free space, and a request for persistent storage.
- **Getting started:** shows the checklist again and starts it from the beginning (or **Start the checklist over**, while it is showing).

## Keys, privacy and safety

### What is sent where

| What | Goes to | When |
| --- | --- | --- |
| Your lyrics, vision text, the audio brief, scene prompts | Anthropic (Claude) | Generating or fixing a blueprint, revising a scene |
| Image prompts and the anchor images used as references | Google (Gemini) | Generating anchors and frames |
| Your song's audio file | Google (Gemini) | Only if you click **Generate with Gemini** |
| A scene's audio slice and frame (only the Gemini lip-sync tests) | Google (Gemini API), with your Gemini key | When you click **Test A** or **Test B** on a scene and confirm. Cutting slices and making the pack happens in your browser and sends nothing |
| Page visits only | Cloudflare Web Analytics (cookie-free, shared by all GP Song Tools) | When the page loads. It never sees your projects, lyrics, audio or keys. See the suite's [Privacy & credits](https://gp-songtools.github.io/toolsmenu/privacy.html) page |
| A scene's base prompt and its file name | The Flow to Agent extension ([Chrome Web Store](https://chromewebstore.google.com/detail/flow-to-agent-%E2%80%94-ai-bridge/jialboajnlakejplgommfghiafoniaib)) on your own computer (`127.0.0.1`, never the internet) | Only if you click a **Send to Flow** button (one scene, or all scenes at once). The extension then passes the prompt to Google Flow |
| A scene's file name, length and send time | The download helper extension on your own computer, only if you installed it (see *Optional: save each clip to your computer*) | When a scene finishes sending to Flow. The helper then saves that clip from Google's video host to your Downloads folder |
| Nothing else | Anywhere else | The app has no server and no account |

The app's security policy blocks connections to any other address.

### Your API keys

- Keys are stored in this browser's `localStorage` **in plain text**, and sent only to Anthropic and Google, directly from your browser.
- On GitHub Pages, `localStorage` is shared by every page on the same `github.io` address. Another page on that address could read it. If that worries you, host the app on its own domain, or run it locally.
- **Never** paste a key into a project field, an issue, a chat or a screenshot, and never commit one to a repository. Exports and backups never contain keys.
- On a shared or public computer, don't enter keys, or use **Forget keys** when you finish.

### Limit the damage if a key leaks

- Give the app **its own** keys, not the ones you use for anything else.
- Set a **spending limit** with each provider, and check usage now and then.
- For Google, restrict the key in the Google Cloud console to the Generative Language API and, if you can, to your site's address.
- If you suspect a key has leaked, **delete it at the provider and make a new one**, then use **Forget keys** here.

### Cost

Claude and Gemini charge for what you use: generating a blueprint, every image, and the audio brief. The app asks you to confirm before batches of images, and shows a count of images made this session. Use **Draft mode** and lower effort while you experiment. The app can't tell you prices; check your providers' pages.

## Troubleshooting

### Blueprint and Claude

- **"Anthropic rejected the API key" (401):** the key is wrong, expired or not pasted completely. Re-enter it in Settings.
- **Rate limited (429) or overloaded (529):** the app retries a few times by itself. If it still fails, wait a minute and try again.
- **"ran out of output space":** the plan didn't fit. Try again, or lower the effort.
- **Claude replied with text instead of a blueprint:** the app retries once automatically. If it still happens, click **Generate blueprint** again.
- **Red errors after generating:** see [Validation](#validation-red-and-amber-messages).
- **The page reloaded during a generation:** start it again; the request can't be resumed.

### Images (Gemini)

- **"Gemini doesn't know the model …":** the model name isn't one your key can use. Open Settings, click **Test key & list models** and pick a listed one.
- **"wouldn't make this image":** a safety filter. Try again, reword the prompt, or try the Hero model.
- **"not 16:9":** the model returned another shape. Regenerate, or crop it yourself and upload it.
- **Rate limit or quota:** wait, or check your Google AI quota.

### Audio brief

- **Button disabled:** it needs a Gemini key and a song loaded under **Local audio**.
- **"too large":** the limit for sending directly is about 14 MB. Export a smaller file, such as a 128 kbps MP3, or use the manual route.
- **Model not found, or it won't take audio:** change the **Audio brief model** in Settings to one of the suggested models, or one from **Test key & list models**.

### Projects and storage

- **A red bar says my changes were not saved:** the browser's storage is full, or it is refusing to save (a private window, or site data turned off). Your edits are still on screen. Click **Export a backup**, then **Free space…**, then **Try saving again**. See [Your projects](#your-projects).
- **"Gemini made the image, but your browser has no room to keep it":** the image was generated and charged but couldn't be stored. Free space, then generate it again.
- **"Something went wrong on this page":** a page crashed while drawing. Your saved work is not affected. Click **Try again**, go to another tab, or reload. If it keeps happening, export a backup and report the message shown.
- **"Couldn't open this project":** the browser wouldn't let the app read its saved data. Try **Try again**, a normal (non-private) window, or restore a backup with **Import project…**.
- **My projects are gone:** the browser's site data was cleared, or you are in a different browser or a private window. Restore from an export.
- **My keys disappeared:** browser storage is blocked or you used a private window. Settings shows a warning when storage is blocked.
- **Import says "damaged or from a newer version":** the file isn't a project export from this app, or it was edited. Re-export from the original.
- **Import says "export bundle can't be imported":** that file is the handover bundle. Use **Export whole project** for backups.

### The site itself

- **A blank page, or the browser console shows a 404 for `main.tsx`:** GitHub Pages is serving the source instead of the built site. In the repository's *Settings → Pages*, set **Source** to **GitHub Actions**.
- **Deep links or reloads show "not found":** open the app from its main address; it uses `#` addresses so reloads work.

## Glossary

- **Anchor:** a reference image that keeps something consistent across the video (the character, a place, a prop).
- **Base clip:** the main Google Flow clip of a scene, 4 to 15 seconds.
- **Extension:** an optional extra 3 or 4 seconds added to a base clip, only for a special requirement.
- **Ledger:** the list of scenes with their times, lengths and prompts. "Valid" means no gaps or overlaps and legal lengths.
- **Keyframe / storyboard frame:** one still picture that represents a scene, made from the keyframe prompt.
- **File tag:** the name every clip must have, like `02_Verse1A_12-28.mp4` (scene, section, start and end seconds). It never changes.
- **LIP-SYNC scene:** a scene with a close-up of someone singing, which gets a lip-sync pass afterwards.
- **Stop tag:** a bracketed label at a time that marks where singing stops (INSTRUMENTAL), an echo (ECHO) or an offscreen narrator (NARRATOR).
- **Backing vocal:** a lyric line wholly in parentheses; the lead singer shouldn't mouth it.
- **Workhorse / Hero / Draft:** the three image-model roles: everyday, best quality, and quick and cheap.
- **Effort:** how much thinking Claude does. Higher is slower and costs more.
- **Needs review:** a scene whose length changed after its prompts were written.

## Frequently asked questions

**Do I need the Gemini key?** No. Without it you can still write the whole plan and make the clips; you just won't get the in-app images or the automatic audio brief. You can use the copy-paste route for the brief, and generate images elsewhere and upload them.

**Can I edit the prompts myself?** Revise with Claude changes prompts for you. The prompts are plain text you copy into Flow, so you can also change them there; the app doesn't need to know.

**Why can't I change a scene's length or timing?** Timing is locked so the ledger stays valid and your clip names stay correct. To change the cut, regenerate the blueprint, or use **Snap boundaries** to repair small mismatches.

**Does the app upload my song?** Only if you click **Generate with Gemini**. Otherwise the audio stays in your browser tab.

**Can two people work on one project?** No. Each browser has its own copy. Move a project with export and import.

**What if I close the tab mid-way?** Everything you have done is saved except a request that was still running and the loaded audio file.
