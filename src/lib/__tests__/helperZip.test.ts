import { createHash } from 'node:crypto';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { HELPER_ID, MIN_HELPER_VERSION } from '../helperExt';
import { buildHelperZip, HELPER_FOLDER } from '../helperZip';

describe('download helper zip', () => {
  it('holds every file the extension needs, in one folder', async () => {
    const zip = await JSZip.loadAsync(await (await buildHelperZip()).arrayBuffer());
    expect(Object.keys(zip.files).filter((n) => !zip.files[n].dir).sort()).toEqual(['README.txt', 'background.js', 'content.js', 'manifest.json', 'rules.js'].map((f) => `${HELPER_FOLDER}/${f}`));
  });

  it("has a manifest whose key gives the extension id the app messages", async () => {
    const zip = await JSZip.loadAsync(await (await buildHelperZip()).arrayBuffer());
    const manifest = JSON.parse(await zip.file(`${HELPER_FOLDER}/manifest.json`)!.async('string'));
    const id = createHash('sha256').update(Buffer.from(manifest.key, 'base64')).digest('hex').slice(0, 32).replace(/./g, (c) => String.fromCharCode(97 + parseInt(c, 16)));
    expect(id).toBe(HELPER_ID);
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.externally_connectable.matches).toContain('https://gp-songtools.github.io/*');
    expect(manifest.permissions).toEqual(['downloads', 'webRequest', 'storage']);
    expect(manifest.host_permissions).toEqual(['https://*.googlevideo.com/*', 'https://flow.google.com/*']);
    expect(manifest.version).toBe(MIN_HELPER_VERSION);
    expect(manifest.content_scripts).toEqual([expect.objectContaining({ matches: ['https://flow.google.com/*', 'https://labs.google/*'], js: ['content.js'] })]);
  });
});
