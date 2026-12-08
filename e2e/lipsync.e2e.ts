import JSZip from 'jszip';
import { expect, test } from './base';
import { blueprint } from './fixtures';
import { expectAccessible, go, watch } from './helpers';

/** A WAV of a steady tone, `seconds` long, mono 16-bit at 8 kHz. */
function toneWav(seconds: number): Buffer {
  const rate = 8000;
  const n = seconds * rate;
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n * 2, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 440 * i) / rate) * 12000), 44 + i * 2);
  return b;
}

async function lipArchive(): Promise<Buffer> {
  const zip = new JSZip();
  const lrcRaw = '[00:15.00] hold the light\n[00:19.00] (ooh)\n[00:21.00] over the sea\n';
  zip.file('project.json', JSON.stringify({ format: 'gp-producer-project', version: 1, exportedAt: 1, project: { name: 'Keeper', runtimeSec: 40, lrcRaw, vision: {}, audioBrief: '', treatment: blueprint.treatment }, anchors: blueprint.anchors, scenes: blueprint.scenes, images: [], runs: [] }));
  return zip.generateAsync({ type: 'nodebuffer' });
}

test('lip sync: each LIP-SYNC scene\'s slice of the song, silent where the singer must not sing, and the pack for the notebook', async ({ page }) => {
  const w = watch(page);
  await go(page, '/');
  await page.locator('input[aria-label="Import project file"]').setInputFiles({ name: 'keeper.zip', mimeType: 'application/zip', buffer: await lipArchive() });
  await expect(page).toHaveURL(/\/p\/[0-9a-f-]{36}\/blueprint/);
  const base = page.url().replace(/\/blueprint.*$/, '');

  // Without the song, the scene asks for it.
  await page.goto(`${base}/production/2`);
  const strip = page.getByLabel('Scene audio slice');
  await expect(strip).toContainText('Add your song (or vocal stem) on Setup');
  // Singing from 14 to 19 and from 21 to 24 (the backing line at 19 is silent): seconds from the scene's start at 12.
  await expect(strip.locator('[data-windows]')).toHaveText('2.00–7.00 s, 9.00–12.00 s');

  // The song and a vocal stem on Setup.
  await page.goto(`${base}/setup`);
  await page.locator('input[type=file][accept*="audio"]').first().setInputFiles({ name: 'song.wav', mimeType: 'audio/wav', buffer: toneWav(40) });
  await page.getByLabel('Vocal stem file').setInputFiles({ name: 'vocals.wav', mimeType: 'audio/wav', buffer: toneWav(40) });
  await expect(page.locator('[data-stem]')).toHaveText('vocals.wav');
  // Both are kept with the project: a reload brings them back.
  await page.reload();
  await expect(page.locator('[data-stem]')).toHaveText('vocals.wav');
  await expect(page.getByText('song.wav')).toBeVisible();

  await page.goto(`${base}/production/2`);
  await expect(strip).toContainText("This scene's 16.00 s of the vocal stem");
  await expect(page.getByRole('button', { name: 'Masked to the singing' })).toHaveAttribute('aria-pressed', 'true');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download audio slice (.wav)' }).click()]);
  expect(dl.suggestedFilename()).toBe('02_Verse1_12-28_audio.wav');
  const wav = await (await import('node:fs/promises')).readFile((await dl.path())!);
  expect(wav.length).toBe(44 + 16 * 44_100 * 2);
  // Silent at 1 s (before the singing), sound at 3 s.
  expect(wav.readInt16LE(44 + 44_100 * 2)).toBe(0);
  const loud = Math.max(...Array.from({ length: 200 }, (_, i) => Math.abs(wav.readInt16LE(44 + (3 * 44_100 + i) * 2))));
  expect(loud).toBeGreaterThan(5000);
  await page.getByRole('button', { name: 'Raw slice' }).click();
  const [raw] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download audio slice (.wav)' }).click()]);
  expect(raw.suggestedFilename()).toBe('02_Verse1_12-28_audio_full.wav');
  // The Gemini tests need a key and a frame first.
  await page.getByText('Test whether Gemini Omni can lip-sync to the song').click();
  await expect(page.getByRole('button', { name: 'Test A: send the slice as audio' })).toBeDisabled();
  await expectAccessible(page, 'Production with the audio slice');
  // Lip-sync on RunPod asks for the key first.
  const rp = page.getByLabel('Lip-sync on RunPod');
  await expect(rp).toContainText('Add your RunPod API key in Settings first');
  await expect(rp.getByRole('button', { name: 'Lip-sync on RunPod ($0.25)' })).toBeDisabled();

  // A lip-synced video made elsewhere becomes the scene's clip.
  await page.getByLabel('Add the lip-synced video for scene 2').setInputFiles({ name: 'synced.mp4', mimeType: 'video/mp4', buffer: Buffer.from('not really a video') });
  await expect(strip).toContainText('Added synced.mp4');
  await expect(page.getByLabel('Scene 2 clip with the song')).toHaveCount(1);

  // The pack on the Post tab.
  await page.goto(`${base}/post`);
  await expect(page.getByLabel('Lip-sync all on RunPod')).toContainText('Add your RunPod API key in Settings to use this.');
  const [pk] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download lip-sync audio slices (.zip)' }).click()]);
  expect(pk.suggestedFilename()).toBe('Keeper-imported-lipsync.zip');
  const zip = await JSZip.loadAsync(await (await import('node:fs/promises')).readFile((await pk.path())!));
  const m = JSON.parse(await zip.file('Keeper-imported-lipsync/slices.json')!.async('string'));
  expect(m.cut_from).toBe('stem');
  expect(m.scenes).toEqual([{ scene: 2, clip: '02_Verse1_12-28.mp4', audio: '02_Verse1_12-28_audio.wav', start_sec: 12, end_sec: 28, singing: [{ start: 2, end: 7 }, { start: 9, end: 12 }], has_clip: true }]);
  expect(zip.file('Keeper-imported-lipsync/lipsync-shots.ipynb')).not.toBeNull();
  expect(zip.file('Keeper-imported-lipsync/scenes/02_Verse1_12-28.mp4')).not.toBeNull();
  w.expectNone();
});

test('the RunPod key in Settings, checked for free', async ({ page }) => {
  const w = watch(page);
  let auth = '';
  await page.route('https://api.runpod.ai/**', async (r) => {
    auth = r.request().headers()['authorization'] ?? '';
    await r.fulfill(auth === 'Bearer good' ? { json: { workers: { idle: 0 } } } : { status: 401, json: { error: 'Unauthorized' } });
  });
  await go(page, '/');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const field = page.getByLabel(/RunPod API key/);
  await field.fill('bad');
  await field.blur();
  await page.getByRole('button', { name: 'Check RunPod' }).click();
  await expect(page.getByText("RunPod answered: this browser can reach it. RunPod's shared service won't test a key for free")).toBeVisible();
  w.clear(); // the 401 is logged by the browser on purpose
  await field.fill('good');
  await field.blur();
  await page.getByRole('button', { name: 'Check RunPod' }).click();
  await expect(page.getByText('RunPod answered: this browser can use Lip-sync on RunPod. Nothing was charged.')).toBeVisible();
  expect(auth).toBe('Bearer good');
  expect(await page.evaluate(() => localStorage.getItem('gpp.runpodKey'))).toBe('good');

  // The download relay: the user's Cloudflare Worker.
  await page.route('https://gp-runpod-relay.me.workers.dev/**', (r) => r.fulfill({ json: { relay: 'gp-producer-runpod', ok: true }, headers: { 'Access-Control-Allow-Origin': '*' } }));
  const relay = page.getByLabel(/RunPod download relay/);
  await relay.fill('https://example.com');
  await page.getByRole('button', { name: 'Check relay' }).click();
  await expect(page.getByText("Use the Worker's workers.dev address")).toBeVisible();
  await relay.fill('https://gp-runpod-relay.me.workers.dev/');
  await relay.blur();
  await page.getByRole('button', { name: 'Check relay' }).click();
  await expect(page.getByText('Your relay answered: finished RunPod videos will now come into the app by themselves.')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('gpp.runpodRelay'))).toBe('https://gp-runpod-relay.me.workers.dev');
  w.expectNone();
});
