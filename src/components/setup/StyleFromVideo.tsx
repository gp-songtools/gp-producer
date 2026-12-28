import { useEffect, useRef, useState } from 'react';
import { isAbort } from '../../lib/api/errors';
import { isYoutubeUrl, MAX_AUDIO_BYTES, readVideoStyle, type VideoStyle } from '../../lib/api/gemini';
import { blobToBase64 } from '../../lib/image';
import { useProjectStore } from '../../store/projectStore';
import { useSettingsStore } from '../../store/settingsStore';
import type { Vision } from '../../types/project';
import Card, { fieldInput, fieldLabel } from '../ui/Card';

const btn = 'rounded border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40';

const LABELS: Record<keyof VideoStyle, string> = { visualTone: 'Visual tone', mood: 'Mood', palette: 'Color palette', aesthetic: 'Film aesthetic' };
const KEYS = Object.keys(LABELS) as (keyof VideoStyle)[];

/**
 * Copies the style (not the shots or the story) of a video the user likes into the vision: Gemini watches a file or a YouTube
 * link and writes the visual tone, mood, palette and film aesthetic, which the user can edit and then put into the vision.
 */
export default function StyleFromVideo() {
  const vision = useProjectStore((s) => s.project!.vision);
  const patch = useProjectStore((s) => s.patch);
  const geminiKey = useSettingsStore((s) => s.geminiKey);
  const model = useSettingsStore((s) => s.settings.briefModel);
  const [file, setFile] = useState<File | null>(null);
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [style, setStyle] = useState<VideoStyle | null>(null);
  const [done, setDone] = useState('');
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const linkOk = isYoutubeUrl(link);
  const ready = !!geminiKey && (!!file || linkOk) && !busy;

  const read = async () => {
    if (!window.confirm(`This sends the ${file ? 'video file' : 'YouTube link'} to Google's Gemini API with your key, so Gemini can watch it. It costs a few cents on your Google account. Continue?`)) return;
    setBusy(true);
    setError('');
    setDone('');
    abort.current = new AbortController();
    try {
      const video = file ? { mimeType: file.type || 'video/mp4', data: await blobToBase64(file) } : { youtube: link };
      setStyle(await readVideoStyle({ apiKey: geminiKey, model, video, signal: abort.current.signal }));
    } catch (e) {
      if (!isAbort(e)) setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const put = (how: 'replace' | 'add') => {
    if (!style) return;
    const next: Vision = { ...vision };
    for (const k of KEYS) {
      const v = style[k].trim();
      if (!v) continue;
      next[k] = how === 'add' && vision[k].trim() ? `${vision[k].trim()} ${v}` : v;
    }
    patch({ vision: next });
    setDone(how === 'add' ? 'Added to the end of each vision field above.' : 'The four style fields of the vision above are replaced. The narrative arc is unchanged.');
  };

  return (
    <Card title="Copy the style of a video" optional>
      <div className="space-y-3 text-sm" data-testid="style-from-video">
        <p className="text-xs text-neutral-400">
          Give it a music video whose look you like. Gemini watches it and writes only its style (visual tone, mood, palette and film look), not its story or its shots, so your video keeps its own. You can edit the result before it goes into the vision above.
        </p>
        {!geminiKey && <p className="text-xs text-amber-300">Add your Gemini API key in Settings first.</p>}
        <div>
          <label htmlFor="style-link" className={fieldLabel}>A YouTube link (public videos only)</label>
          <input id="style-link" type="url" value={link} onChange={(e) => { setLink(e.target.value); if (e.target.value) setFile(null); }} placeholder="https://www.youtube.com/watch?v=…" className={fieldInput} />
          {link && !linkOk && <p className="mt-1 text-xs text-amber-300">That doesn&rsquo;t look like a YouTube video link.</p>}
        </div>
        <div>
          <label htmlFor="style-file" className={fieldLabel}>Or a video file (under {MAX_AUDIO_BYTES / 1048576} MB)</label>
          <input
            id="style-file"
            type="file"
            accept="video/*"
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              setError(f && f.size > MAX_AUDIO_BYTES ? `That file is ${(f.size / 1048576).toFixed(0)} MB; the limit is ${MAX_AUDIO_BYTES / 1048576} MB. Use a shorter clip or a YouTube link.` : '');
              setFile(f && f.size <= MAX_AUDIO_BYTES ? f : null);
              if (f) setLink('');
            }}
            className="w-full text-xs text-neutral-300"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={!ready} onClick={() => void read()} className={btn}>{busy ? 'Gemini is watching it…' : 'Read its style (a few cents)'}</button>
          {busy && <button type="button" onClick={() => abort.current?.abort()} className={btn}>Stop</button>}
        </div>
        {error && <p role="alert" className="text-xs text-amber-300">{error}</p>}
        {style && (
          <div className="space-y-2 rounded border border-neutral-800 p-2">
            {KEYS.map((k) => (
              <div key={k}>
                <label htmlFor={`style-${k}`} className={fieldLabel}>{LABELS[k]}</label>
                <textarea id={`style-${k}`} rows={2} value={style[k]} onChange={(e) => setStyle({ ...style, [k]: e.target.value })} className={fieldInput} />
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => put('replace')} className={btn}>Use it in the vision (replace those four)</button>
              <button type="button" onClick={() => put('add')} className={btn}>Add it to what the vision has</button>
            </div>
            {done && <p role="status" className="text-xs text-emerald-400">{done}</p>}
          </div>
        )}
      </div>
    </Card>
  );
}
