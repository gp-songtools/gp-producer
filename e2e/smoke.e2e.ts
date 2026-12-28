import type { Page } from '@playwright/test';
import { expect, test } from './base';
import JSZip from 'jszip';
import { readFileSync } from 'node:fs';
import { FAKE_MP3, LRC, RUNTIME } from './fixtures';
import { expectAccessible, go, projectId, setKeys, watch } from './helpers';
import { mockApis } from './mocks';

/** Keys, a new project, and the Setup tab filled in: everything Claude needs. Returns the project id. */
async function readyProject(page: Page): Promise<string> {
  await go(page, '/');
  await setKeys(page);
  await page.getByRole('button', { name: 'New project', exact: true }).first().click();
  await expect(page).toHaveURL(/\/p\/[0-9a-f-]{36}\/setup/);
  await page.getByLabel('Timestamped lyrics').fill(LRC);
  await page.getByLabel('Total song runtime').fill(RUNTIME);
  await page.getByLabel('Narrative arc').fill('A lighthouse keeper signals a ship that never arrives.');
  await page.getByLabel('Visual tone').fill('Austere, wet stone, long takes.');
  return projectId(page);
}

async function generateBlueprint(page: Page) {
  await page.getByRole('link', { name: 'Continue to Blueprint' }).click();
  const plans = page.getByRole('radiogroup', { name: 'Scene length plan' });
  await expect(plans).toBeVisible();
  await expect(plans.getByRole('radio', { name: /Balanced/ })).toBeChecked();
  await expect(plans.locator('[data-plan-cost="long"]')).toContainText('credits');
  await plans.getByText('Long takes').click();
  await expect(plans.getByRole('radio', { name: /Long takes/ })).toBeChecked();
  await plans.getByText('Balanced').click();
  await page.getByRole('button', { name: 'Generate blueprint' }).click();
  await expect(page.locator('article[data-scene]')).toHaveCount(3);
}

test.describe('first visit', () => {
  test('a new browser sees a healthy, accessible app and a clear starting point', async ({ page }) => {
    const w = watch(page);
    await go(page, '/');
    const panel = page.getByRole('region', { name: 'Getting started' });
    await expect(panel).toContainText('0 of 7 steps done');
    await expect(page.getByText('No projects yet')).toBeVisible();
    await expectAccessible(page, 'the project list');

    await page.getByRole('link', { name: 'Help' }).click();
    await expect(page.getByRole('heading', { level: 1, name: /user guide/i })).toBeVisible();
    await page.getByLabel('Search the guide').fill('narrator');
    await expect(page.getByRole('region', { name: 'Search results' }).getByRole('link').first()).toBeVisible();
    await expectAccessible(page, 'Help');

    await go(page, '/p/not-a-project/setup');
    await expect(page.getByRole('heading', { name: 'Project not found' })).toBeVisible();
    w.expectNone();
  });
});

test.describe('the full path', () => {
  test('from lyrics to exported files and back again', async ({ page }) => {
    const w = watch(page);
    const calls = await mockApis(page);
    page.on('dialog', (d) => void d.accept());

    // ---- Setup ----
    const id = await readyProject(page);
    await expect(page.getByRole('region', { name: 'Getting started' })).toContainText('3 of 7 steps done'); // key, project, setup: ticked live

    await page.locator('input[type=file][accept*="audio"]').first().setInputFiles({ name: 'song.mp3', mimeType: 'audio/mpeg', buffer: FAKE_MP3 });
    await page.getByRole('button', { name: 'Generate with Gemini' }).click();
    await expect(page.locator('#brief')).toHaveValue(/SINGING STOP TAGS/);
    const briefCall = calls.gemini.find((c) => c.kind === 'text')!;
    const parts = briefCall.body.contents[0].parts as { text?: string; inlineData?: { mimeType: string } }[];
    expect(parts.some((p) => p.inlineData?.mimeType === 'audio/mpeg'), 'the song goes to Gemini').toBe(true);
    expect(parts.find((p) => p.text)?.text, 'with the lyrics filled in').toContain('[00:03.00] Hello there');
    await expectAccessible(page, 'Setup');

    // ---- Blueprint ----
    await generateBlueprint(page);
    await expect(page.getByText('Timestamps check out')).toBeVisible();
    const sent = calls.anthropic[0];
    expect(sent.tool).toBe('submit_blueprint');
    expect(sent.body.tool_choice).toEqual({ type: 'auto' });
    expect(sent.body.messages[0].content).toContain('"text": "I sing this line"');
    expect(sent.body.messages[0].content, 'the audio brief reaches Claude').toContain('NO VOCALS');
    await expectAccessible(page, 'Blueprint');

    // anchors, then a character sheet beside the character
    await page.getByRole('button', { name: /^Generate missing \(\d+\)$/ }).click();
    const card = page.locator('article[data-anchor="character"]');
    await expect(card.getByRole('img', { name: 'Character reference' })).toBeVisible();
    await expect(page.locator('article[data-anchor="environment"]').getByRole('img', { name: 'Environment reference' })).toBeVisible();
    await card.getByRole('button', { name: 'Make character sheet' }).click();
    await expect(card.getByRole('img', { name: 'Character character sheet' })).toBeVisible();
    await expect(card.locator('[data-compare]')).toBeVisible();
    await expect(card.getByRole('link', { name: 'Download anchor' })).toBeVisible();
    await expect(card.getByRole('link', { name: 'Download sheet' })).toBeVisible();
    const sheetCall = calls.gemini.filter((c) => c.kind === 'image').at(-1)!;
    const sheetParts = sheetCall.body.contents[0].parts as { text?: string; inlineData?: unknown }[];
    expect(sheetParts.some((p) => p.inlineData), 'the anchor image is the reference').toBe(true);
    expect(sheetParts.at(-1)?.text, 'labels are off by default').toContain('NO TEXT');
    await expect(card.getByLabel(/Use the character sheet as this character/)).not.toBeChecked();
    await card.getByLabel(/Use the character sheet as this character/).check();

    // storyboard frames use the sheet
    await page.getByRole('button', { name: /Generate missing frames/ }).click();
    await expect(page.getByRole('img', { name: /storyboard frame/ })).toHaveCount(3);
    const frameCalls = calls.gemini.filter((c) => c.kind === 'image').slice(-3);
    const labels = frameCalls.flatMap((c) => (c.body.contents[0].parts as { text?: string }[]).map((p) => p.text ?? '').filter((t) => t.startsWith('Reference ')));
    expect(labels.some((t) => t.includes('character sheet: front, side, back and face views')), 'frames send the sheet').toBe(true);
    await expect(page.locator('article[data-scene="1"] [data-sheet-chip]')).toBeVisible();

    // ---- Production ----
    await page.getByRole('link', { name: /Production/ }).first().click();
    // (the Blueprint tab's scene cards have headings with the same words, so wait for the deck itself: level 2 and its address)
    await expect(page).toHaveURL(/\/production\/1$/);
    await expect(page.getByRole('heading', { level: 2, name: 'Scene 01: Intro' })).toBeVisible();
    // The deck's key handler attaches just after the heading is drawn, so a key pressed in that instant (a slow machine) is ignored: press again until the scene changes.
    await expect(async () => {
      await page.keyboard.press('ArrowRight');
      await expect(page).toHaveURL(/\/production\/2$/, { timeout: 1500 });
    }).toPass({ timeout: 10_000 });
    await expect(page.getByRole('heading', { level: 2, name: 'Scene 02: Verse 1' })).toBeVisible();
    const fileTag = page.getByRole('region', { name: 'File tag' }); // (the Clip files card lists tags too)
    await expect(fileTag.getByText('02_Verse1_12-28.mp4')).toBeVisible();
    await page.getByRole('button', { name: 'Copy prompt: Google Flow base prompt' }).click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText()), 'the prompt is on the clipboard').toContain('Close-up of the keeper singing');
    await expect(page.getByRole('button', { name: 'Copy timeline mark' })).toBeVisible();

    // ---- Optional: the Flow Connector bridge (mocked; it is a local extension) ----
    const flowSent: { prompt: string; mode: string; filename: string }[] = [];
    await page.route('http://127.0.0.1:8791/**', async (route) => {
      const req = route.request();
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      if (req.url().endsWith('/status')) return route.fulfill({ status: 200, headers, contentType: 'application/json', body: '{"connected":true}' });
      flowSent.push(JSON.parse(req.postData() ?? '{}'));
      return route.fulfill({ status: 200, headers, contentType: 'application/json', body: '{"status":"completed","message":"Clip added to the Flow gallery."}' });
    });
    // the download helper isn't installed in a test browser: the card says so and offers the zip
    await expect(page.getByTestId('helper-panel')).toContainText("isn't installed");
    const [zipDownload] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download the helper (.zip)' }).click()]);
    expect(zipDownload.suggestedFilename()).toBe('gp-producer-download-helper.zip');
    await page.getByLabel('Credits you have in Flow').fill('1');
    await expect(page.getByTestId('flow-balance')).toContainText('short');
    await page.getByLabel('Credits you have in Flow').fill('100000');
    await expect(page.getByTestId('flow-balance')).toContainText('leaves about');
    const upscale = page.getByRole('button', { name: /Download all clips from Flow/ });
    await expect(page.getByRole('checkbox', { name: /upscales every clip/ })).not.toBeChecked();
    await expect(upscale, 'the upscaling download is off until the user agrees').toBeDisabled();
    await page.getByRole('button', { name: 'Check connection' }).click();
    await expect(page.getByText('Connected to Flow.')).toBeVisible();
    await page.getByRole('button', { name: 'Send to Flow: base prompt' }).click();
    await expect(page.getByText(/Clip added to the Flow gallery\./)).toBeVisible();
    expect(flowSent).toHaveLength(1);
    expect(flowSent[0]).toMatchObject({ mode: 'video', filename: '02_Verse1_12-28' });
    expect(flowSent[0].prompt).toContain('Close-up of the keeper singing');
    expect(flowSent[0].prompt, 'the clip length is stated, since Flow otherwise makes the shortest clip').toMatch(/exactly \d+ seconds|\d+-second/);
    for (const l of [/Anchors attached/, /Base clip generated/, /Extension generated/, /Downloaded/, /File tag applied/]) await page.getByLabel(l).check();
    await expect(page.getByText('Scene complete ✓')).toBeVisible();
    await expectAccessible(page, 'Production');

    // ---- Optional: a Blender reference video for this scene (the render itself is made outside the app) ----
    const staging = page.getByRole('region', { name: 'Blender reference video', exact: true });
    await staging.getByLabel(/starts from a Blender reference video/).check();
    await staging.getByLabel('Camera move to keep').fill('a locked-off camera');
    await staging.getByLabel('The finished look').fill('a rainy rooftop at night');
    // The grey set's four objects and the two default figures are already listed: nothing has to be counted or added.
    await expect(staging.getByLabel(/^Object \d: what .* becomes$/)).toHaveCount(4);
    await expect(staging.getByLabel(/^Figure \d: how to tell it apart$/)).toHaveCount(2);
    await staging.getByLabel('Object 1: what the large central box becomes').fill('a steel crate');
    // The prompt also appears in the editable box inside the optional Gemini API section, so take the first match.
    await expect(staging.getByText(/Restyle this reference video\. Keep the camera movement.*All 4 objects.*the large central box is a steel crate.*exactly \d+ seconds\. Name the video: 02_Verse1_12-28/s).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Send to Flow: base prompt' }), 'the text prompt is not sent for a reference-video scene').toHaveCount(0);
    await expect(page.getByTestId('shots-card')).toContainText('shot2.mp4');
    // Numbers for the render: a figure's lane and walk length reach the SHOTS block and the notebook is offered as a template.
    await staging.getByLabel('Figure 1: how to tell it apart').fill('the tall figure');
    await staging.getByLabel('Figure 1: lane in metres').fill('-4');
    await staging.getByLabel('Figure 1: walk length in metres').fill('9');
    await staging.getByLabel('Figure 1: lane in metres').blur();
    // The scene's own panel walks through the three places in order, with the buttons for each step beside it.
    await expect(staging.getByRole('heading', { name: /Step 1: describe the scene/ })).toBeVisible();
    await expect(staging.getByRole('heading', { name: /Step 2: render the grey video/ })).toBeVisible();
    await expect(staging.getByRole('heading', { name: /Step 3: generate the scene/ })).toBeVisible();
    await expect(staging.getByRole('button', { name: 'Copy SHOTS block for scene 2' })).toBeVisible();
    const [notebook] = await Promise.all([page.waitForEvent('download'), staging.getByRole('button', { name: 'Download render notebook, scene 2' }).click()]);
    expect(notebook.suggestedFilename()).toBe('render-shots.ipynb');
    // The card at the top is for doing every scene at once, and jumps back to the scene's panel.
    const shotsCard = page.getByTestId('shots-card');
    await expect(shotsCard.getByRole('button', { name: /Copy SHOTS block for all \d+ scenes?/ }), 'the all-scenes buttons are tucked away until asked for').toBeHidden();
    await shotsCard.getByText(/render all \d+ scenes? in one go/).click();
    await expect(shotsCard.getByRole('button', { name: /Copy SHOTS block for all \d+ scenes?/ })).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 0));
    await shotsCard.getByRole('button', { name: 'Go to scene 2' }).click();
    await expect(staging).toBeInViewport();
    const [shotsZip] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download shot prompts (.zip)' }).click()]);
    expect(shotsZip.suggestedFilename()).toMatch(/-shots\.zip$/);
    await expectAccessible(page, 'Production with a reference video');
    await staging.getByLabel(/starts from a Blender reference video/).uncheck();
    await expect(page.getByRole('button', { name: 'Send to Flow: base prompt' })).toBeVisible();
    await expect(page.getByTestId('shots-card')).toHaveCount(0);

    // revise: the prompts change, the timing and the file tag do not
    await page.getByRole('button', { name: 'Revise scene with Claude' }).click();
    await page.getByLabel('What went wrong?').fill('The dolly is too fast.');
    await page.getByRole('button', { name: 'Ask Claude to revise' }).click();
    await expect(page.getByText('Proposed changes')).toBeVisible();
    expect(calls.anthropic.at(-1)!.tool).toBe('submit_revision');
    // the lock is structural: the tool has fields for prompts and a note, and none for timing, length or the file tag
    expect(Object.keys(calls.anthropic.at(-1)!.body.tools[0].input_schema.properties).sort()).toEqual(['base_prompt', 'extension_prompt', 'keyframe_prompt', 'notes']);
    await expectAccessible(page, 'the revise drawer');
    await page.getByRole('button', { name: 'Accept revision' }).click();
    await page.getByRole('button', { name: 'Close revise drawer' }).click();
    await expect(page.getByText('Revised ×1')).toBeVisible();
    await expect(page.getByText('Slowed the camera move.', { exact: false })).toHaveCount(0); // notes live in the drawer
    await expect(fileTag.getByText('02_Verse1_12-28.mp4')).toBeVisible();
    await expect(page.getByText('00:12 – 00:28')).toBeVisible();
    await page.getByRole('button', { name: 'Revise scene with Claude' }).click();
    await page.getByRole('button', { name: 'Undo last revision' }).click();
    await page.getByRole('button', { name: 'Close revise drawer' }).click();
    await expect(page.getByRole('paragraph').filter({ hasText: 'Close-up of the keeper singing, face large and front-facing, microphone below the chin.' })).toBeVisible();

    // ---- Post ----
    await page.getByRole('link', { name: /Post/ }).first().click();
    await expect(page.getByRole('heading', { name: 'Lip-sync handoff' })).toBeVisible();
    await page.getByLabel("I've checked these by ear").check();
    await page.getByLabel('Tag time').fill('00:03');
    await page.getByLabel('Tag label').fill('narrator');
    await page.getByLabel('Tag end time').fill('00:10');
    await page.getByRole('button', { name: 'Add tag' }).click();
    await page.locator('section[aria-label="Exports"] details summary').click();
    await expect(page.locator('[data-lyrics-preview]')).toHaveText(['[00:03.00] [INSTRUMENTAL]', '[00:14.00] I sing this line', '[00:20.00] [INSTRUMENTAL]', '[00:28.00] [INSTRUMENTAL]', '[00:30.00] And this is the end'].join('\n'));
    await expectAccessible(page, 'Post');

    const bundleDownload = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download export bundle (.zip)' }).click();
    const bundle = await JSZip.loadAsync(readFileSync(await (await bundleDownload).path()));
    const names = Object.keys(bundle.files).filter((n) => !n.endsWith('/')).map((n) => n.split('/').slice(1).join('/')).sort();
    expect(names).toEqual(['anchors/character.png', 'anchors/character_sheet.png', 'anchors/environment.png', 'keyframes/01_Intro_00-12.png', 'keyframes/02_Verse1_12-28.png', 'keyframes/03_Outro_28-40.png', 'ledger.json', 'ledger.md', 'lipsync-handoff.txt', 'lyrics-for-lipsync.txt']);

    const projectDownload = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export whole project (.zip)' }).click();
    const archivePath = await (await projectDownload).path();

    // ---- Persistence, then a backup restored as a new project ----
    await page.reload();
    await page.getByRole('link', { name: /Production/ }).first().click();
    await expect(page.getByRole('heading', { level: 2, name: 'Scene 01: Intro' })).toBeVisible(); // the deck is drawn once the project has loaded
    await expect(async () => {
      await page.keyboard.press('ArrowRight');
      await expect(page).toHaveURL(/\/production\/2$/, { timeout: 1500 });
    }).toPass({ timeout: 10_000 });
    await expect(page.getByLabel(/File tag applied/)).toBeChecked();

    await go(page, '/');
    await page.locator('input[aria-label="Import project file"]').setInputFiles(archivePath);
    await expect(page).toHaveURL(/\/p\/[0-9a-f-]{36}\/blueprint/);
    expect(projectId(page)).not.toBe(id);
    await expect(page.getByLabel('Project name')).toHaveValue(/\(imported\)$/);
    await expect(page.locator('article[data-scene]')).toHaveCount(3);
    await expect(page.getByRole('img', { name: /storyboard frame/ })).toHaveCount(3);
    await expect(page.locator('article[data-anchor="character"]').getByRole('img', { name: 'Character character sheet' })).toBeVisible();

    // The checklist is a first-time guide: with the main steps done it has retired itself.
    await go(page, '/');
    await expect(page.getByRole('heading', { name: 'Projects' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Getting started' })).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Projects' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Getting started' })).toHaveCount(0); // and stays retired

    // Asking for it again starts from the beginning: the earlier projects don't count, a new one does.
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Show the getting-started checklist again' }).click();
    await page.keyboard.press('Escape');
    const again = page.getByRole('region', { name: 'Getting started' });
    await expect(again).toContainText('1 of 7 steps done'); // just the key
    await expect(again.locator('[data-step="project"]')).toHaveAttribute('data-done', 'false');
    await page.getByRole('button', { name: 'New project', exact: true }).first().click();
    await expect(page).toHaveURL(/\/p\/[0-9a-f-]{36}\/setup/);
    await expect(page.getByRole('region', { name: 'Getting started' })).toContainText('2 of 7 steps done');
    w.expectNone();
  });
});

test.describe('check the story', () => {
  test('Claude labels the joints of the arc and offers a tighter one; nothing changes until Use this arc, and Undo puts it back', async ({ page }) => {
    const w = watch(page);
    const calls = await mockApis(page);
    await readyProject(page);
    const panel = page.getByLabel('Check the story');
    await panel.getByRole('button', { name: 'Check the story (but / therefore)' }).click();
    await expect(panel).toContainText('Spine: The keeper wants the ship home');
    await expect(panel).toContainText('1 "and then" joint');
    await expect(panel).toContainText('Fix: His signalling draws him out into the storm.');
    expect(calls.anthropic.at(-1)!.tool).toBe('submit_story_check');
    const arc = page.getByLabel('Narrative arc');
    await expect(arc).toHaveValue('A lighthouse keeper signals a ship that never arrives.');
    await expectAccessible(page, 'Setup with a story check');
    await panel.getByRole('button', { name: 'Use this arc' }).click();
    await expect(arc).toHaveValue(/when a storm drowns his light/);
    await panel.getByRole('button', { name: 'Undo: put my arc back' }).click();
    await expect(arc).toHaveValue('A lighthouse keeper signals a ship that never arrives.');
    w.expectNone();
  });
});

test.describe('when things go wrong', () => {
  test('a rejected Anthropic key gives a clear message and the app stays usable', async ({ page }) => {
    const w = watch(page);
    await mockApis(page, { anthropicFails: () => true });
    await readyProject(page);
    await page.getByRole('link', { name: 'Continue to Blueprint' }).click();
    await page.getByRole('button', { name: 'Generate blueprint' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Anthropic rejected the API key' })).toBeVisible();
    await expect(page.locator('article[data-scene]')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Generate blueprint' })).toBeEnabled();
    w.clear(); // the failed request is logged by the browser on purpose
  });

  test('an image Gemini refuses shows on its card and can be retried', async ({ page }) => {
    const w = watch(page);
    let blocked = true;
    await mockApis(page, { imageBlocked: () => blocked });
    await readyProject(page);
    await generateBlueprint(page);
    const card = page.locator('article[data-anchor="character"]');
    await card.getByRole('button', { name: 'Generate', exact: true }).click();
    await expect(card.getByRole('alert')).toContainText("wouldn't make this image");
    blocked = false;
    await card.getByRole('button', { name: 'Try again' }).click();
    await expect(card.getByRole('img', { name: 'Character reference' })).toBeVisible();
    w.clear();
  });

  test('a full disk is reported, nothing is lost, and saving works again afterwards', async ({ page }) => {
    const w = watch(page);
    await page.addInitScript(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args: Parameters<typeof put>) {
        if ((window as unknown as { __full?: boolean }).__full) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
        return put.apply(this, args);
      };
    });
    await mockApis(page);
    await readyProject(page);
    await page.waitForTimeout(600); // let the normal debounced save land first
    await page.evaluate(() => ((window as unknown as { __full: boolean }).__full = true));
    await page.getByLabel('Project name').fill('Saved while full');
    const banner = page.getByRole('alert').filter({ hasText: "storage is full" });
    await expect(banner).toBeVisible();
    await expect(page.getByLabel('Project name')).toHaveValue('Saved while full'); // still on screen
    await banner.getByRole('button', { name: 'Try saving again' }).click();
    await expect(banner.getByText('Still not saved')).toBeVisible();
    await page.evaluate(() => ((window as unknown as { __full: boolean }).__full = false));
    await banner.getByRole('button', { name: 'Try saving again' }).click();
    await expect(banner).toHaveCount(0);
    await page.reload();
    await expect(page.getByLabel('Project name')).toHaveValue('Saved while full');
    w.clear();
  });

  test('a file that is not a project backup is refused without touching anything', async ({ page }) => {
    const w = watch(page);
    await go(page, '/');
    await page.locator('input[aria-label="Import project file"]').setInputFiles({ name: 'x.zip', mimeType: 'application/zip', buffer: Buffer.from('not a zip') });
    await expect(page.getByRole('alert')).toContainText("isn't a zip archive");
    await expect(page.getByText('No projects yet')).toBeVisible();
    w.expectNone();
  });
});

test.describe('keyboard use', () => {
  test('the skip link comes first, and dialogs keep focus inside and give it back', async ({ page }) => {
    const w = watch(page);
    await go(page, '/');
    await expect(page.getByRole('heading', { name: 'Projects' })).toBeVisible(); // wait for the app to draw before using the keyboard
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Skip to main content' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('main#main')).toBeFocused();

    const settings = page.getByRole('button', { name: 'Settings', exact: true });
    await settings.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => !!document.activeElement?.closest('[role=dialog]')), `Tab ${i + 1} stayed in the dialog`).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(settings).toBeFocused();
    w.expectNone();
  });
});

