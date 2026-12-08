import { useEffect, useState } from 'react';
import type { RenderShot } from '../lib/export/shotsBlock';
import { useBlobUrl } from './useBlobUrl';
import { drawStill } from '../lib/greyStill';

/** A grey still of a shot (its first frame), drawn in this browser, as a blob and a URL. Drawn again only when the shot changes. */
export function useGreyStill(shot: RenderShot | null): { blob: Blob | null; url: string | null; error: string } {
  const key = shot ? JSON.stringify(shot) : '';
  const [blob, setBlob] = useState<Blob | null>(null);
  const [error, setError] = useState('');
  const url = useBlobUrl(blob ?? undefined, blob ? key : undefined);
  useEffect(() => {
    if (!shot) return;
    let live = true;
    setError('');
    setBlob(null); // so the picture's URL is made again for the new drawing
    drawStill(shot).then(
      (b) => live && setBlob(b),
      (e) => live && (setBlob(null), setError(e instanceof Error ? e.message : String(e))),
    );
    return () => {
      live = false;
    };
    // The key is the whole shot: a new set or camera draws again.
  }, [key]);
  return { blob, url, error };
}
