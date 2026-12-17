import { randomUUID } from 'node:crypto';
import { DEFAULT_ROOM_CONFIG } from '@poker/shared';
import { expect, it } from 'vitest';
import { deleteTablePreset, saveTablePreset, tablePresets } from '../src/db/presets.js';

it('keeps presets local to the authenticated guest and permits replacement at capacity', () => {
  const owner = randomUUID();
  const outsider = randomUUID();
  for (let index = 0; index < 20; index++) {
    expect(saveTablePreset(owner, String(index), DEFAULT_ROOM_CONFIG)).toBe(true);
  }
  expect(saveTablePreset(owner, 'extra', DEFAULT_ROOM_CONFIG)).toBe(false);
  expect(saveTablePreset(owner, '0', { ...DEFAULT_ROOM_CONFIG, maxPlayers: 4 })).toBe(true);
  deleteTablePreset(outsider, '0');
  expect(tablePresets(outsider)).toEqual([]);
  expect(tablePresets(owner)[0].config.maxPlayers).toBe(4);
  deleteTablePreset(owner, '0');
  expect(tablePresets(owner)).toHaveLength(19);
});
