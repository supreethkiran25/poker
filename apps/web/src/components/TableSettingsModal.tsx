import { useState } from 'react';
import type { RoomConfig } from '@poker/shared';
import { soundManager } from '../audio/sound-manager.js';
import { Sheet } from './ui/Sheet.js';

interface Props {
  config: RoomConfig;
  isHost?: boolean;
  isVoiceActive?: boolean;
  isMuted?: boolean;
  onToggleMute?: () => void;
  onUpdateConfig?: (config: Partial<RoomConfig>) => void;
  onClose: () => void;
}

export function TableSettingsModal({ config, isHost, isVoiceActive, isMuted, onToggleMute, onUpdateConfig, onClose }: Props) {
  const [muted, setMuted] = useState(() => localStorage.getItem('poker_muted') === 'true');
  const [showFolded, setShowFolded] = useState(() => localStorage.getItem('poker_show_folded_cards') !== 'false');
  const [reduceMotion, setReduceMotion] = useState(() => localStorage.getItem('pokercircle_reduce_motion') === 'true');
  const [chat, setChat] = useState(config.chatEnabled);
  const [reactions, setReactions] = useState(config.reactionsEnabled);

  function save() {
    localStorage.setItem('poker_muted', String(muted));
    localStorage.setItem('poker_show_folded_cards', String(showFolded));
    localStorage.setItem('pokercircle_reduce_motion', String(reduceMotion));
    soundManager.setMuted(muted);
    document.documentElement.classList.toggle('reduce-motion', reduceMotion);
    if (isHost && (chat !== config.chatEnabled || reactions !== config.reactionsEnabled)) {
      onUpdateConfig?.({ chatEnabled: chat, reactionsEnabled: reactions });
    }
    onClose();
  }

  return <Sheet title="Table settings" onClose={onClose}>
    <fieldset className="club-settings-group">
      <legend>On this device</legend>
      <label className="club-setting-row">Mute game sounds<input type="checkbox" checked={muted} onChange={e => setMuted(e.target.checked)}/></label>
      <label className="club-setting-row">Show my folded cards<input type="checkbox" checked={showFolded} onChange={e => setShowFolded(e.target.checked)}/></label>
      <label className="club-setting-row">Reduce motion<input type="checkbox" checked={reduceMotion} onChange={e => setReduceMotion(e.target.checked)}/></label>
      {onToggleMute && <div className="club-setting-row"><span>Microphone</span><button className="club-button" onClick={onToggleMute}>{isVoiceActive && !isMuted ? 'Mute' : 'Enable'}</button></div>}
    </fieldset>
    {isHost && onUpdateConfig && <fieldset className="club-settings-group">
      <legend>For this table</legend>
      <label className="club-setting-row">Table chat<input type="checkbox" checked={chat} onChange={e => setChat(e.target.checked)}/></label>
      <label className="club-setting-row">Reactions<input type="checkbox" checked={reactions} onChange={e => setReactions(e.target.checked)}/></label>
    </fieldset>}
    <div className="club-dialog-actions"><button className="club-button club-primary" onClick={save}>Save settings</button></div>
  </Sheet>;
}
