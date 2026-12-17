import { useState } from 'react';
import { Sheet } from './ui/Sheet.js';
import { CardView } from './CardView.js';

export interface Appearance {
  felt: 'classic' | 'midnight' | 'burgundy' | 'charcoal';
  back: 'classic' | 'lattice' | 'framed';
  fourColor: boolean;
  largerCards: boolean;
  reducedMotion: boolean;
}

export const defaultAppearance: Appearance = {
  felt: 'classic', back: 'classic', fourColor: false, largerCards: false, reducedMotion: false,
};

export function AppearanceSheet({ current, save, onClose }: {
  current: Appearance; save: (appearance: Appearance) => Promise<boolean>; onClose: () => void;
}) {
  const [draft, setDraft] = useState(current);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  return <Sheet title="Appearance" onClose={onClose}>
    <form className="club-form" onSubmit={async event => {
      event.preventDefault();
      setSaving(true);
      if (await save(draft)) onClose();
      else { setSaving(false); setError(true); }
    }}>
      <label htmlFor="appearance-felt">Table felt</label>
      <select id="appearance-felt" value={draft.felt} onChange={event => setDraft({ ...draft, felt: event.target.value as Appearance['felt'] })}>
        <option value="classic">Classic Club — deep green</option><option value="midnight">Midnight Club — midnight blue</option>
        <option value="burgundy">Heritage Club — burgundy</option><option value="charcoal">Obsidian Club — charcoal</option>
      </select>
      <label htmlFor="appearance-back">Card back</label>
      <select id="appearance-back" value={draft.back} onChange={event => setDraft({ ...draft, back: event.target.value as Appearance['back'] })}>
        <option value="classic">Classic spade</option><option value="lattice">Lattice</option><option value="framed">Framed spade</option>
      </select>
      <div className="appearance-preview" data-felt={draft.felt} data-card-back={draft.back} data-four-color={draft.fourColor}>
        <CardView/><CardView card={{ id: 'preview-c', suit: 'c', rank: 14 }}/><CardView card={{ id: 'preview-d', suit: 'd', rank: 13 }}/>
      </div>
      {([['fourColor', 'Four-color suits'], ['largerCards', 'Larger cards'], ['reducedMotion', 'Reduce motion']] as const).map(([key, label]) =>
        <label key={key} className="club-toggle">
          <input type="checkbox" checked={draft[key]} onChange={event => setDraft({ ...draft, [key]: event.target.checked })}/>{label}
        </label>
      )}
      {error && <p role="alert">Appearance could not be saved. Check your connection and try again.</p>}
      <button className="club-button club-primary" disabled={saving}>Save appearance</button>
    </form>
  </Sheet>;
}
