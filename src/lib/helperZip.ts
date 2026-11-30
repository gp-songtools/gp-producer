import JSZip from 'jszip';
import manifest from '../../extension/gp-download-helper/manifest.json?raw';
import background from '../../extension/gp-download-helper/background.js?raw';
import rules from '../../extension/gp-download-helper/rules.js?raw';
import content from '../../extension/gp-download-helper/content.js?raw';
import readme from '../../extension/gp-download-helper/README.txt?raw';

export const HELPER_FOLDER = 'gp-producer-download-helper';

/** The helper extension as a zip, built in the browser from the files in the repository. */
export async function buildHelperZip(): Promise<Blob> {
  const zip = new JSZip();
  const dir = zip.folder(HELPER_FOLDER)!;
  dir.file('manifest.json', manifest);
  dir.file('background.js', background);
  dir.file('rules.js', rules);
  dir.file('content.js', content);
  dir.file('README.txt', readme);
  return zip.generateAsync({ type: 'blob' });
}
