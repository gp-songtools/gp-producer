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
  const scenes = blueprint.scenes.map((s, i) => ({ ...s, ...(i === 0 ? { staging: s1 } : i === 1 ? { staging: s2, anchor_ids: ['character', 'environment'] } : {}) }));
  const zip = new JSZip();
  zip.file('project.json', JSON.stringify({ format: 'gp-producer-project', version: 1, exportedAt: 1, project: { name: 'Flat', runtimeSec: 40, lrcRaw: '[00:03.00] Hello', vision: {}, audioBrief: '', treatment: blueprint.treatment }, anchors: blueprint.anchors, scenes, images: [], runs: [] }));
  return zip.generateAsync({ type: 'nodebuffer' });
}

test('a clay model of the environment, used by every scene that calls for it, and a grey still from each scene camera', async ({ page }) => {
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
  await expect(page.getByRole('button', { name: 'Test: make a frame from this still' })).toHaveCount(0); // Generate frame sends it now

  // The environment card: make its clay model from scene 1's set; scenes 1 and 2 drop their own copies of the furniture.
  const clay = page.getByRole('region', { name: 'Environment clay model' });
  await expect(clay).toContainText('every scene that calls for Environment (scenes 1, 2, 3)');
  await expect(page.locator('article[data-anchor="character"]').getByRole('region', { name: /clay model/ })).toHaveCount(0);
  await clay.getByRole('button', { name: "Take scene 1's set" }).click();
  const model3d = clay.getByRole('application', { name: /^Environment clay model, in 3D\./ });
  await expect(model3d).toBeVisible();
  await expect(clay).toContainText('3 objects.');
  await expect(clay.locator('[data-clay-scenes]')).toHaveText('Saved. Used by scenes 1, 2, 3: on the Production tab, each shows "Clay model: Environment" in its Blender section.');
  // Move around inside it: walk in, step forward with the keyboard, and the eye position changes.
  const eye = clay.locator('[data-eye]');
  const before = await eye.textContent();
  await model3d.hover();
  await page.mouse.down();
  await page.mouse.move(700, 300, { steps: 4 });
  await page.mouse.up();
  await expect(eye).not.toHaveText(before!);
  await clay.getByRole('button', { name: 'Walk inside' }).click();
  await expect(eye).toContainText('Eye at (0.50, 0.45, 1.60)');
  await model3d.focus();
  await page.keyboard.press('w');
  await expect(eye).not.toContainText('Eye at (0.50, 0.45, 1.60)');
  await clay.getByRole('button', { name: 'Reset view' }).click();
  await expect(clay.getByRole('button', { name: 'Look around' })).toHaveAttribute('aria-pressed', 'true');
  // The same model as a map from above, with the names on the shapes.
  await clay.getByRole('button', { name: 'Map', exact: true }).click();
  await expect(clay.getByRole('button', { name: 'Map', exact: true })).toHaveAttribute('aria-pressed', 'true');
  const map = clay.getByRole('img', { name: /^Top-down map of the set: 3 objects, 0 figures\.$/ });
  await expect(map).toBeVisible();
  await expect(map.locator('text', { hasText: /^couch$/ })).toHaveCount(1);
  // Zoom with the button and the wheel, move it by dragging in any direction, and back to the whole map.
  const box = async () => (await map.getAttribute('viewBox'))!.split(' ').map(Number);
  const whole = await box();
  await clay.getByRole('button', { name: 'Zoom in' }).click();
  expect((await box())[2]).toBeCloseTo(whole[2] / 1.4, 1);
  await map.hover();
  await page.mouse.wheel(0, -300);
  await expect.poll(async () => (await box())[2]).toBeLessThan(whole[2] / 1.4 - 1);
  const zoomed = await box();
  const at = (await map.boundingBox())!;
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
  await page.mouse.down();
  await page.mouse.move(at.x + at.width / 2 + 60, at.y + at.height / 2 + 40, { steps: 3 });
  await page.mouse.up();
  const moved = await box();
  expect(moved[0]).toBeLessThan(zoomed[0]); // dragged right and down: the view moves left and up
  expect(moved[1]).toBeLessThan(zoomed[1]);
  await clay.getByRole('button', { name: 'Reset the map' }).click();
  expect(await box()).toEqual(whole);
  await expect(model3d).toHaveCount(0);
  await clay.getByRole('button', { name: '3D view' }).click();
  await expect(model3d).toBeVisible();
  await clay.getByRole('button', { name: 'Remove the bucket from the Environment model' }).click();
  await expect(clay).toContainText('2 objects.');

  // Scene 2 now stands in the model: no picking; its own oversized couch is gone.
  await page.goto(`${base}/production/2`);
  const model2 = page.getByLabel('Environment clay model').first();
  await expect(model2).toContainText('Uses the clay model of Environment (2 objects in fixed places), plus 0 objects of its own. Scenes 1, 2, 3 use it.');
  await expect(page.locator('[data-clay-model]')).toContainText('Clay model: Environment (2 objects).');

  // Scene 3 had no set: it gets the model with a still camera, with its Blender box still unticked.
  await page.goto(`${base}/production/3`);
  await expect(page.locator('[data-clay-model]')).toContainText('Clay model: Environment (2 objects). This scene calls for Environment, so its grey set and grey video stand in that model. Tick the box above');
  await page.getByLabel('This scene starts from a Blender reference video').check();
  await expect(page.getByLabel('Environment clay model').first()).toContainText('Uses the clay model of Environment (2 objects in fixed places)');
  await page.goto(`${base}/production/2`);

  // Moving the TV in scene 2 moves it in scene 1 too.
  await page.getByText('Position and size of the objects, and move several together').click();
  const tvX = page.getByLabel('Object 2 position x');
  await tvX.fill('2.5');
  await tvX.blur();
  await page.goto(`${base}/production/1`);
  await expect(page.getByText(/Object 2: the TV \(cube at 2\.5, -0\.5, 0\.5\)/)).toBeVisible();

  // The camera's lens and where it looks at the end, next to the other camera numbers; kept after a reload.
  await page.getByLabel('Camera lens in mm').fill('20');
  await page.getByLabel('Camera lens in mm').blur();
  await expect(page.getByLabel('Camera looking at (end) x')).toHaveAttribute('placeholder', '0');
  for (const [axis, v] of [['x', '0.2'], ['y', '2.5'], ['z', '1']]) await page.getByLabel(`Camera looking at (end) ${axis}`).fill(v);
  await page.getByLabel('Camera looking at (end) z').blur();
  // At the last second the camera looks at the new end point.
  for (let i = 0; i < 12; i++) await page.getByRole('button', { name: 'One second forward' }).click();
  await expect(page.locator('[data-time]')).toHaveText('12 s of 12 s');
  await expect(page.getByText('looking at (0.20, 2.50, 1.00)')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Camera lens in mm')).toHaveValue('20');
  await expect(page.getByLabel('Camera looking at (end) y')).toHaveValue('2.5');

  // Step through the shot a second at a time, on the map and on the clay render.
  const time = page.locator('[data-time]');
  await expect(time).toHaveText('0 s of 12 s');
  await page.getByRole('button', { name: 'One second forward' }).click();
  await expect(time).toHaveText('1 s of 12 s');
  const setMap = page.getByRole('img', { name: /^Top-down map of the set/ });
  await expect(setMap.locator('[data-now]')).toHaveCount(1);
  await setMap.focus();
  await page.keyboard.press('ArrowRight');
  await expect(time).toHaveText('2 s of 12 s');
  await page.getByRole('button', { name: 'Render', exact: true }).click();
  const frame = page.getByRole('img', { name: 'Scene 1 clay frame at 2 s' });
  await expect(frame).toHaveAttribute('data-frame', '49');
  await frame.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('img', { name: 'Scene 1 clay frame at 1 s' })).toHaveAttribute('data-frame', '25');
  await page.getByRole('button', { name: 'One second back' }).click();
  await expect(page.getByRole('button', { name: 'One second back' })).toBeDisabled();

  // Removing the model: the scenes keep the furniture as their own.
  await page.goto(`${base}/blueprint`);
  await page.getByRole('region', { name: 'Environment clay model' }).getByRole('button', { name: 'Remove the clay model' }).click();
  await page.goto(`${base}/production/1`);
  await expect(page.getByLabel('Environment clay model').first()).toContainText('which has no clay model yet');
  await expect(page.getByText(/Object 2: the TV \(cube at 2\.5/)).toBeVisible();
  w.expectNone();
});
