import { useSettingsStore } from '../../store/settingsStore';

/** The Lip syncing switch, on the Setup page and in Settings (the same setting). */
export function LipSyncToggle() {
  const on = useSettingsStore((s) => s.settings.lipSync);
  const update = useSettingsStore((s) => s.updateSettings);
  return (
    <div className="space-y-2" data-testid="lip-sync-setting">
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={on} onChange={(e) => update({ lipSync: e.target.checked })} />
        <span>Characters sing on screen, and their singing shots are lip-synced to the song afterwards.</span>
      </label>
      <p className="text-xs text-neutral-500">
        Turn it off for a video with no lip sync: no one is shown singing or mouthing words, and the song plays over the pictures. New blueprints,
        scene revisions and sets from Claude then plan silent actions instead, the lip-sync notes are hidden, and a scene whose prompt still has
        someone singing or talking is flagged so you can revise it. The same switch is in Settings.
      </p>
    </div>
  );
}
