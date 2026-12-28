# GP Producer

A browser app that helps you plan and produce an AI-generated music video for a song. You give it timed lyrics, the song's length and your idea of the look; Claude writes a director's treatment, a set of reference images to draw and a scene-by-scene ledger with prompts for Google Flow; Gemini can draw the reference images and storyboard frames; and the app walks you through the clips one scene at a time and prepares the files for a lip-sync step.

**It does not generate the video itself.** You make the clips in Google Flow, then assemble them in a video editor.

Everything runs in your browser: there is no server and no account. Your projects are stored on your own computer. The page loads the GP Song Tools suite's cookie-free Cloudflare Web Analytics beacon (page visits only, never your projects, lyrics, audio or keys); privacy details are on the suite's [Privacy & credits](https://gp-songtools.github.io/toolsmenu/privacy.html) page.

## Using it

**Start with the guide:** [docs/USER_GUIDE.md](docs/USER_GUIDE.md). It is also built into the app: click **Help** in the top bar (or **? Help for this tab**), where it has a contents list and search.

The short version:

1. Add your API keys in **Settings** (read [Keys and safety](#keys-and-safety) first).
2. **Setup:** your `.lrc` lyrics (or the Timed lyrics from a GP Song Tools song spec, via the **From the song spec** box), the song's runtime, your vision, and optionally a Gemini audio brief.
3. **Blueprint:** Claude writes the plan. Optionally draw the anchor images and storyboard frames.
4. **Production:** one scene at a time, copy each prompt into Google Flow, download and name each clip, tick the checklist.
5. **Post:** lip-sync files and exports.

**Optional: Blender reference videos.** For a scene whose camera move or character path must be exact, the Production tab can describe a rough Blender render to use as a reference video in Flow (camera, objects and what each becomes, stand-in figures, look) and writes the reference-video prompt for it. While a scene uses one, that prompt replaces the text prompt (the send buttons skip the scene). A **Blender reference shots** card exports a folder of `shotN.txt` prompt files to pair with `shotN.mp4` renders. The same card copies a `SHOTS` block for a Google Colab notebook template (`docs/templates/render-shots.ipynb`, also downloadable from the card) that renders every shot in one run. The app doesn't run the render. See `docs/RENDER_PACK.md`.

A **Song spec** panel above the tabs shows the song spec (`.songspec.md`, shared by the GP Song Tools) and lets you open, download or copy it. The **Production** tab can save the scene list to it as its Video sequence (**Save video sequence to song spec**). The Song Spec library is vendored in `src/vendor/songspec.js`; do not edit it, copy it from `gp-songtools/toolsmenu/songspec/`.

You need:

- Timed lyrics as an `.lrc` file (or a Song Spec with a Timed lyrics section), and the song's total length.
- An **Anthropic API key** (required).
- A **Gemini API key** (optional: images and the audio brief).
- Access to Google Flow, and a video editor.
- Optional, to send prompts to Flow automatically: the Chrome extension [Flow to Agent — AI Bridge for Google Flow](https://chromewebstore.google.com/detail/flow-to-agent-%E2%80%94-ai-bridge/jialboajnlakejplgommfghiafoniaib), (it also needs its small local bridge, which an AI agent sets up from the extension's own prompt), and optionally this repo's small download helper (`extension/gp-download-helper`) to save the finished clips. See the guide's *Producing a scene in Google Flow*.

## Keys and safety

The app calls Anthropic and Google **directly from your browser** with your own API keys. That is simple and private (no middleman), but it means you should know the following:

- **Keys are kept in your browser's `localStorage`, in plain text.** They are sent only to `api.anthropic.com` and `generativelanguage.googleapis.com`. The built site's Content-Security-Policy blocks connections to any other address, except Google sign-in and the Google Drive API, which the optional Drive buttons use (your API keys are never sent there).
- **On GitHub Pages, `localStorage` is shared by every site on the same `github.io` origin.** Another page there could read it. If that matters to you, serve the app from your own domain, or run it locally.
- **Use keys made just for this app,** set a **spending limit** with each provider, and for Google restrict the key to the Generative Language API (and to your site's address, if you can).
- **Never commit a key**, paste one into a project field, an issue or a screenshot. The repo, the build and the workflow contain no secrets; `.env*` files are ignored.
- **Exports and backups never contain keys,** and never contain the audio file.
- **On a shared computer,** don't enter keys, or use **Settings → Forget keys** afterwards.
- **If a key may have leaked,** delete it at the provider and make a new one.

What leaves your computer, and when:

| What | Goes to | When |
| --- | --- | --- |
| Lyrics, vision text, audio brief, scene prompts | Anthropic | Generating or fixing a blueprint, revising a scene |
| Image prompts and reference images | Google (Gemini) | Generating anchors and frames |
| The song's audio file | Google (Gemini) | Only when you click **Generate with Gemini** in the audio brief |
| Clip videos, latest anchor and keyframe images, the project .zip | Your Google Drive (`GP Song Tools` folder) | Only when you click **Save clips to Drive** and sign in |

Claude and Gemini charge for use. The app asks before batches of images and counts images made per session, but it cannot show prices; check your provider's pages.

## Accessibility

Keyboard-operable with a visible focus ring and a skip link, focus kept inside dialogs, labelled controls and announced status messages, AA text contrast, reduced-motion support, and reflow on zoom. The full list is in the guide under *Keyboard and accessibility*. The screens were checked with the [axe](https://github.com/dequelabs/axe-core) engine (no violations) plus keyboard testing; automated checks catch only part of what matters, so reports from real assistive-technology users are welcome.

## Your data

Projects (text, scenes, images, checklists, revisions) live in your browser's IndexedDB. The app warns you when storage is getting full and when a save fails (your edits then stay on screen so you can back up and free space; **Settings → Storage** can delete older image versions). Clearing site data, a private window or a different browser means no projects. **Back up with Export** (project list, or the Post tab); **Import project…** restores a backup as a new project.

**Google Drive is optional.** Only when you click **Save clips to Drive** (Production tab) or a Drive button in the Song spec panel does the app load Google's sign-in and talk to Google Drive. It asks for the `drive.file` permission only, so it sees just the files and folders the GP Song Tools made. Clip videos stay in memory until you save them there; they are never written to the browser's storage, only their names are.

## Deploying to GitHub Pages

The workflow in `.github/workflows/deploy.yml` tests, builds and publishes on every push to `main`.

**One-time setting:** in the repository, *Settings → Pages → Build and deployment → Source*, choose **GitHub Actions**. If this is left on "Deploy from a branch", GitHub serves the raw source and the site shows a blank page with a 404 for `main.tsx`.

The workflow sets `VITE_BASE` to `/<repository-name>/`, so renames and forks work. For a custom domain, build with `VITE_BASE=/` (the default).

## Developing

Requires Node 22.

```bash
npm ci          # install
npm run dev     # local dev server
npm test        # unit tests (vitest)
npm run build   # typecheck and production build into dist/
npm run preview # serve the production build locally
npm run e2e:build # build, then run the end-to-end tests (see below)
```

### End-to-end tests

`e2e/` holds Playwright tests that drive the **production build** in a real browser, with Anthropic and Gemini replaced by mocks (no keys, no network, no cost). They cover the full path (Setup, Blueprint, anchors and a character sheet, storyboard frames, Production, a revision, the Post exports, and restoring a backup), the failure paths (a rejected key, a refused image, a full disk, a bad import) and keyboard use. Every main screen is also checked with axe, and everything runs in both the dark and the light theme. The run fails on any uncaught error or Content-Security-Policy violation.

```bash
npx playwright install chromium   # once, to download the browser
npm run e2e:build                 # build and test (about 30 seconds)
npx playwright test --ui          # or step through the tests interactively
```

The GitHub workflow runs them on every pull request and before every deploy, so a change that breaks the main path never reaches Pages. The fixtures they use are checked against the app's own validators by a unit test, so they can't drift out of date quietly.

The production build adds a Content-Security-Policy `<meta>` tag (the dev server skips it so hot reload works).

### Where things are

```
docs/USER_GUIDE.md      the user guide (also rendered in the app's Help)
PLAN.md                 the design: data model, prompts, milestones
SKILL.md                the director rules the prompts are built from
gemini-audio-brief.md   the audio-brief prompt shown in Setup
src/
  pages/                one page per tab, plus Help and the project list
  components/           setup/, blueprint/, production/, post/, help/, layout/, ui/
  lib/                  ledger rules and validation, API clients (api/), export/, import, db
  prompts/              what is sent to Claude
  schemas/              tool and archive schemas (zod)
  store/                zustand stores (project, images, settings, audio)
```

Two guards keep the guide honest: tests fail if a section the app links to is missing, if an in-guide link is broken, or if a button the guide names no longer exists in the code. When you rename a control, update the guide.

## Credits

The story method in **Check the story** and the blueprint's story rules (`src/prompts/storyChain.ts`) is adapted from [and-then-but](https://github.com/noahmorriz/and-then-but) by Noah Morriz, MIT License.

## Known limitations

- Lyrics must be `.lrc`. SRT, VTT and JSON transcripts need converting first.
- Gemini model names in Settings are suggestions. Use **Test key & list models** to see what your key can use.
- The in-app audio brief sends the song inline, so files over about 14 MB need a smaller export or the manual route.
- The layout is built for a desktop-sized window; there is no dedicated phone layout.
- One person per project: there is no sync between browsers (use export and import).
