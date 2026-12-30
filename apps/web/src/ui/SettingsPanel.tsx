'use client';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ACTIONS, DEFAULTS, getSettings, keyLabel, onSettings, setSettings, type Action } from '@/lib/settings';
import { InkButton, Sheet } from './Ink';

export const useSettings = () => useSyncExternalStore(onSettings, getSettings, () => DEFAULTS);

/** Sound, comfort and controls on one torn page. */
export function SettingsPanel({ onClose }: { onClose: () => void }) {
  const s = useSettings();
  const [binding, setBinding] = useState<Action | null>(null);
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = box.current!;
    if (!d.open) d.showModal();
    return () => d.close();
  }, []);
  useEffect(() => {
    if (!binding) return;
    const take = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.code !== 'Escape') {
        const keys = { ...getSettings().keys };
        // Two actions never share a key: the old owner takes the freed one.
        const clash = (Object.keys(keys) as Action[]).find((k) => keys[k] === e.code);
        if (clash) keys[clash] = keys[binding];
        keys[binding] = e.code;
        setSettings({ keys });
      }
      setBinding(null);
    };
    window.addEventListener('keydown', take, true);
    return () => window.removeEventListener('keydown', take, true);
  }, [binding]);

  return (
    <dialog ref={box} className="settings" onCancel={(e) => { e.preventDefault(); if (!binding) onClose(); }} onClick={(e) => e.target === box.current && onClose()} aria-labelledby="set-title">
      <Sheet seed={12}>
        <h2 id="set-title">Settings</h2>
        <div className="set-grid">
          <section>
            <h3>Sound</h3>
            <label className="row">Music<input type="range" min={0} max={1} step={0.05} value={s.music} onChange={(e) => setSettings({ music: +e.target.value })} /></label>
            <label className="row">Effects<input type="range" min={0} max={1} step={0.05} value={s.effects} onChange={(e) => setSettings({ effects: +e.target.value })} /></label>
            <label className="tick"><input type="checkbox" checked={s.captions} onChange={(e) => setSettings({ captions: e.target.checked })} />Show sound captions</label>
            <h3>Comfort</h3>
            <label className="row">Motion
              <select value={s.motion} onChange={(e) => setSettings({ motion: e.target.value as typeof s.motion })}>
                <option value="auto">Follow my device</option><option value="reduced">Reduced</option><option value="full">Full</option>
              </select>
            </label>
            <label className="row">Scares
              <select value={s.scares} onChange={(e) => setSettings({ scares: e.target.value as typeof s.scares })}>
                <option value="full">Full</option><option value="gentle">Gentle, no sudden faces</option>
              </select>
            </label>
            <label className="row">Detail
              <select value={s.quality} onChange={(e) => setSettings({ quality: e.target.value as typeof s.quality })}>
                <option value="auto">Automatic</option><option value="low">Lighter</option><option value="high">Finest</option>
              </select>
            </label>
            <label className="tick"><input type="checkbox" checked={s.shake} onChange={(e) => setSettings({ shake: e.target.checked })} />Screen shake</label>
            <label className="tick"><input type="checkbox" checked={s.contrast} onChange={(e) => setSettings({ contrast: e.target.checked })} />Stronger outlines and names</label>
          </section>
          <section>
            <h3>Keys</h3>
            <ul className="keys">
              {ACTIONS.map((a) => (
                <li key={a.id}><span>{a.label}</span><button type="button" onClick={() => setBinding(a.id)} aria-label={`${a.label}: ${keyLabel(s.keys[a.id])}. Change key`} data-live={binding === a.id}>{binding === a.id ? 'Press a key' : keyLabel(s.keys[a.id])}</button></li>
              ))}
            </ul>
            <button type="button" className="plain" onClick={() => setSettings({ keys: DEFAULTS.keys })}>Put the keys back</button>
          </section>
        </div>
        <InkButton tone="teal" onClick={onClose}>Done</InkButton>
      </Sheet>
    </dialog>
  );
}
