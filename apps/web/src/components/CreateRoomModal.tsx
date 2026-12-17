import type { Socket } from 'socket.io-client';
import { useMobileDraft, createDraftKeys } from '../hooks/useMobileDraft.js';
import { useEffect, useState, type FormEvent } from 'react';
import { DEFAULT_ROOM_CONFIG, RoomConfigSchema, type RoomConfig } from '@poker/shared';
import { Coins, Plus } from 'lucide-react';
import { useAccountWallet } from '../utils/accountWallet.js';
import { Sheet } from './ui/Sheet.js';

interface Props {
  initialName: string;
  presetsSocket?: Socket;
  showPresets?: boolean;
  connected: boolean;
  pending?: boolean;
  voiceAvailable?: boolean;
  error?: string | null;
  onClose: () => void;
  onCreate: (name: string, config: RoomConfig, buyIn?: number) => void;
}

export function CreateRoomModal({ initialName, presetsSocket, showPresets, connected, pending, voiceAvailable, error, onClose, onCreate }: Props) {
  const { coins } = useAccountWallet();
  const [displayName, setDisplayName] = useState(initialName);
  const [config, setConfig] = useMobileDraft<RoomConfig>(createDraftKeys[0], () => ({ ...DEFAULT_ROOM_CONFIG, maxPlayers: 6, startingChips: Math.min(10000, coins) }));
  const [buyIn, setBuyIn] = useMobileDraft(createDraftKeys[2], () => '');
  const [startingStack, setStartingStack] = useMobileDraft(createDraftKeys[1], () => String(config.startingChips));
  const [smallBlind, setSmallBlind] = useMobileDraft(createDraftKeys[3], () => String(config.smallBlind || DEFAULT_ROOM_CONFIG.smallBlind));
  const [bigBlind, setBigBlind] = useMobileDraft(createDraftKeys[4], () => String(config.bigBlind || DEFAULT_ROOM_CONFIG.bigBlind));
  const [message, setMessage] = useState('');
  const [presets, setPresets] = useState<{ name: string; config: RoomConfig }[]>([]);
  const [presetName, setPresetName] = useState('');
  const [presetBusy, setPresetBusy] = useState(false);
  async function updatePresets(action: 'list' | 'save' | 'delete', data?: RoomConfig) {
    if (!presetsSocket) return;
    setPresetBusy(true);
    setMessage('');
    try {
      const reply = await presetsSocket.timeout(4000).emitWithAck('presets:command', { action, name: presetName, config: data });
      if (reply.error) setMessage(reply.error);
      else setPresets(reply.presets);
    } catch {
      setMessage('Could not load or update presets.');
    } finally {
      setPresetBusy(false);
    }
  }
  useEffect(() => { if (presetsSocket && connected) void updatePresets('list'); }, [presetsSocket, connected]);

  function update<K extends keyof RoomConfig>(key: K, value: RoomConfig[K]) {
    setConfig(current => ({ ...current, [key]: value }));
    setMessage('');
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !connected) return;
    if (smallBlind === '' || bigBlind === '') return setMessage('Enter both blinds in Advanced settings.');
    const result = RoomConfigSchema.safeParse({
      ...config, startingChips: Number(startingStack), smallBlind: Number(smallBlind), bigBlind: Number(bigBlind),
    });
    if (!result.success) return setMessage(result.error.issues[0].message);
    const amount = buyIn === '' ? result.data.startingChips : Number(buyIn);
    if (amount > coins) return setMessage('Your starting stack exceeds your available credits.');
    setMessage('');
    onCreate(displayName.trim(), result.data, amount);
  }

  return <Sheet title="Create a private table" onClose={onClose}>
    <form className="club-form" onSubmit={create}>
      <label htmlFor="table-name">Table name <small>(optional)</small></label>
      <input id="table-name" value={config.tableName ?? ''} maxLength={32} onChange={e => update('tableName', e.target.value)} placeholder="Friday night Hold’em"/>
      <label htmlFor="table-variant">Game variant</label>
      <select id="table-variant" value={config.variant ?? 'holdem'} onChange={e => update('variant', e.target.value as 'holdem' | 'omaha')}>
        <option value="holdem">Texas Hold’em</option>
        <option value="omaha">Omaha (4 hole cards)</option>
      </select>
      <label htmlFor="table-seats">Seats</label>
      <select id="table-seats" value={config.maxPlayers} onChange={e => update('maxPlayers', Number(e.target.value))}>
        {Array.from({length: 9}, (_, i) => <option key={i + 2}>{i + 2}</option>)}
      </select>
      <label htmlFor="starting-chips">Starting stack</label>
      <div className="club-chip-input"><Coins size={17} aria-hidden="true"/>
        <input id="starting-chips" type="number" inputMode="numeric" step={1} min={0} max={100000000} required value={startingStack} onChange={event => { setStartingStack(event.target.value); setMessage(''); }}/>
      </div>
      <details className="club-advanced"><summary>Advanced settings</summary><div className="club-form">
        <label htmlFor="host-name">Your display name</label><input id="host-name" value={displayName} maxLength={25} required onChange={e => setDisplayName(e.target.value)}/>
        <label htmlFor="host-buy-in">Your stack override</label><input id="host-buy-in" type="number" min={0} max={coins} step={1} value={buyIn} onChange={e => setBuyIn(e.target.value)} placeholder="Use starting stack"/>
        <div className="club-form-columns">
          <label htmlFor="small-blind">Small blind<input id="small-blind" type="number" min={1} max={500000} step={1} inputMode="numeric" value={smallBlind} onChange={event => { setSmallBlind(event.target.value.replace(/^0+(?=\d)/, '')); setMessage(''); }}/></label>
          <label htmlFor="big-blind">Big blind<input id="big-blind" type="number" min={2} max={1000000} step={1} inputMode="numeric" value={bigBlind} onChange={event => { setBigBlind(event.target.value.replace(/^0+(?=\d)/, '')); setMessage(''); }}/></label>
        </div>
        <label htmlFor="turn-time">Turn time</label>
        <select id="turn-time" value={config.turnTimerSeconds}
          onChange={e => update('turnTimerSeconds', Number(e.target.value) as RoomConfig['turnTimerSeconds'])}>
          {[15, 30, 45, 60].map(seconds => <option key={seconds} value={seconds}>{seconds} seconds</option>)}
        </select>
        {([
          ['voiceEnabled','Voice chat'], ['chatEnabled','Text chat'], ['reactionsEnabled','Reactions'],
        ] as const).filter(([key]) => key !== 'voiceEnabled' || voiceAvailable !== false).map(([key,label]) => <label className="club-toggle" key={key}><input type="checkbox" checked={Boolean(config[key])} onChange={e => update(key,e.target.checked)}/>{label}</label>)}
      </div></details>
      {presetsSocket && <details className="club-advanced" open={showPresets}><summary>Table presets</summary>
        <div className="club-form">
          <label htmlFor="table-preset">Saved preset</label>
          <select id="table-preset" value={presets.some(item => item.name === presetName) ? presetName : ''} onChange={event => {
            const preset = presets.find(item => item.name === event.target.value);
            setPresetName(preset?.name ?? '');
            if (!preset) return;
            setConfig(preset.config);
            setStartingStack(String(preset.config.startingChips));
            setSmallBlind(String(preset.config.smallBlind));
            setBigBlind(String(preset.config.bigBlind));
          }}>
            <option value="">Select a preset</option>
            {presets.map(item => <option key={item.name}>{item.name}</option>)}
          </select>
          <label htmlFor="preset-name">Preset name</label>
          <input id="preset-name" maxLength={32} value={presetName} onChange={event => setPresetName(event.target.value)}/>
          <button type="button" className="club-button" disabled={presetBusy || !presetName.trim()} onClick={() => {
            const result = RoomConfigSchema.safeParse({ ...config, startingChips: Number(startingStack), smallBlind: Number(smallBlind), bigBlind: Number(bigBlind) });
            if (!result.success) return setMessage(result.error.issues[0].message);
            void updatePresets('save', result.data);
          }}>Save preset</button>
          {presets.some(item => item.name === presetName) && <button type="button" className="club-button" disabled={presetBusy} onClick={() => void updatePresets('delete')}>Delete preset</button>}
        </div>
      </details>}
      {(message || error) && <p role="alert" className="club-error">{message || error}</p>}
      <button className="club-button club-primary" disabled={!connected || pending}><Plus size={18}/> {pending ? 'Creating…' : 'Create table'}</button>
    </form>
  </Sheet>;
}
