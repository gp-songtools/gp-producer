import JSZip from 'jszip';
import { expect, test } from './base';
import { blueprint } from './fixtures';
import { go, watch } from './helpers';

/** A project with two scenes in the same flat, each with its own set from Claude (the case of scenes 1, 2, 3 and 8). */
async function flatArchive(): Promise<Buffer> {
  const staging = (objects: unknown[], camera: unknown) => ({ enabled: true, camera: 'a slow push-in', angle: '', objects: [], characters: [{ who: 'the slate figure', becomes: 'Dev', motion: 'sits still' }], look: 'a cramped flat at night', layout: { camera, objects, figures: [{ x0: 0, y: 1, span: 0, face: [0, -1], bodyHeight: 0.95, color: 'slate' }] } });
  const cube = (name: string, loc: number[], scale: number[]) => ({ name, becomes: name.replace('the ', 'a '), shape: 'cube', loc, scale });
  const s1 = staging([cube('the couch', [0, 1.2, 0.4], [1, 0.4, 0.4]), cube('the TV', [1.8, -0.5, 0.5], [0.4, 0.2, 0.3]), cube('the bucket', [-1, 0.2, 0.2], [0.2, 0.2, 0.2])], { start: [0, -3, 1.4], end: [0, -2.4, 1.4], target: [0, 1, 0.9], ease: true });
  const s2 = staging([cube('the couch', [0, 4, 0.4], [2, 0.6, 0.4])], { start: [1, -2, 1.6], end: [1, -2, 1.6], target: [0, 1, 0.9] });
  const scenes = blueprint.scenes.map((s, i) => ({ ...s, ...(i === 0 ? { staging: s1 } : i === 1 ? { staging: s2 } : {}) }));
  const zip = new JSZip();
  zip.file('project.json', JSON.stringify({ format: 'gp-producer-project', version: 1, exportedAt: 1, project: { name: 'Flat', runtimeSec: 40, lrcRaw: '[00:03.00] Hello', vision: {}, audioBrief: '', treatment: blueprint.treatment }, anchors: blueprint.anchors, scenes, images: [], runs: [] }));
  return zip.generateAsync({ type: 'nodebuffer' });
}

test('one shared set for the flat, and a grey still from each scene camera', async ({ page }) => {
  const w = watch(page);
  await go(page, '/');
  await page.locator('input[aria-label="Import project file"]').setInputFiles({ name: 'flat.zip', mimeType: 'application/zip', buffer: await flatArchive() });
  await expect(page).toHaveURL(/\/p\/[0-9a-f-]{36}\/blueprint/);
  const base = page.url().replace(/\/blueprint.*$/, '');

  // The grey still is drawn from the first frame of the camera, under the scene's frame, and can be downloaded.
  const still = page.getByRole('img', { name: 'Scene 1 grey still' });
  await expect(still).toBeVisible();
  expect(await still.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1280);
  await expect(page.getByRole('img', { name: 'Scene 3 grey still' })).toHaveCount(0); // no set, no still
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download grey still' }).first().click()]);
  expect(dl.suggestedFilename()).toBe('scene01_grey_still.png');
  await expect(page.getByRole('button', { name: 'Test: make a frame from this still' }).first()).toBeDisabled(); // no Gemini key

  // Scene 1: make the shared set from its furniture; the bucket stays its own.
  await page.goto(`${base}/production/1`);
  const shared = page.getByLabel('Shared set').first();
  await shared.getByText("Make a shared set from this scene's objects").click();
  await shared.getByRole('checkbox', { name: 'the bucket' }).uncheck();
  await shared.getByLabel('Name of the shared set').fill('Apartment');
  await shared.getByRole('button', { name: 'Make the shared set' }).click();
  await expect(shared).toContainText('Stands in the shared set "Apartment" (2 objects in fixed places), plus 1 object of its own. Used by scene 1.');

  // Scene 2: stand in it; its own oversized couch is flagged, and removed.
  await page.goto(`${base}/production/2`);
  const shared2 = page.getByLabel('Shared set').first();
  await shared2.getByLabel('Shared set for scene 2').selectOption({ label: 'Apartment (2 objects)' });
  await expect(shared2).toContainText('Used by scenes 1, 2.');
  await expect(shared2).toContainText('This scene still has 1 object of its own (the couch)');
  await shared2.getByRole('button', { name: "Remove all of this scene's own objects" }).click();
  await expect(shared2).toContainText('plus 0 objects of its own');

  // Moving the shared TV in scene 2 moves it in scene 1 too.
  await page.getByText('Position and size of the objects, and move several together').click();
  const tvX = page.getByLabel('Object 2 position x');
  await tvX.fill('2.5');
  await tvX.blur();
  await page.goto(`${base}/production/1`);
  await expect(page.getByText(/Object 2: the TV \(cube at 2\.5, -0\.5, 0\.5\)/)).toBeVisible();
  w.expectNone();
});
