// Temporary links for RunPod: RunPod fetches the scene's picture and audio from a link, so each is uploaded into the user's
// "GP Song Tools" folder on Google Drive, shared with anyone who has the link, and deleted again once RunPod has made the video.
// Uses the shared GP Song Tools Drive sign-in (drive.file: the app sees only files it made).
import type { SongDriveApi } from '../vendor/songdrive';

export interface TempLink {
  id: string;
  url: string;
}

type Fetch = typeof fetch;

/** The shared sign-in's current access token. */
export function driveToken(drive: Pick<SongDriveApi, 'TOKEN_KEY'>, storage: Pick<Storage, 'getItem'> = localStorage): string {
  try {
    const t = JSON.parse(storage.getItem(drive.TOKEN_KEY) ?? 'null') as { value?: string } | null;
    if (t?.value) return t.value;
  } catch {
    /* fall through */
  }
  throw new Error('Not signed in to Google Drive. Click the button again to sign in.');
}

/** Uploads the file into GP Song Tools as gp-producer-temp-<name> and shares it with anyone who has the link. */
export async function shareTemp(
  drive: Pick<SongDriveApi, 'TOKEN_KEY' | 'rootFolder' | 'upload'>,
  blob: Blob,
  name: string,
  opts: { fetch?: Fetch; storage?: Pick<Storage, 'getItem'> } = {},
): Promise<TempLink> {
  const root = await drive.rootFolder();
  if (!root) throw new Error('Could not open the GP Song Tools folder on Google Drive.');
  const file = await drive.upload(root.id, `gp-producer-temp-${name}`, blob, { mimeType: blob.type || 'application/octet-stream' });
  const f = opts.fetch ?? fetch;
  const r = await f(`https://www.googleapis.com/drive/v3/files/${file.id}/permissions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${driveToken(drive, opts.storage)}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'anyone', role: 'reader' }),
  });
  if (!r.ok) {
    await deleteTemp(drive, [file.id], opts).catch(() => undefined);
    throw new Error(`Google Drive would not make a link for ${name} (${r.status}).`);
  }
  return { id: file.id, url: `https://drive.google.com/uc?export=download&id=${file.id}` };
}

/** Deletes the temporary files for good (not to the bin). Returns the ones that could not be deleted. */
export async function deleteTemp(drive: Pick<SongDriveApi, 'TOKEN_KEY'>, ids: string[], opts: { fetch?: Fetch; storage?: Pick<Storage, 'getItem'> } = {}): Promise<string[]> {
  const f = opts.fetch ?? fetch;
  const left: string[] = [];
  for (const id of ids) {
    try {
      const r = await f(`https://www.googleapis.com/drive/v3/files/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${driveToken(drive, opts.storage)}` } });
      if (!r.ok && r.status !== 404) left.push(id);
    } catch {
      left.push(id);
    }
  }
  return left;
}
