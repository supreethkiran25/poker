import { expect, test } from '@playwright/test';
import { io, type Socket } from 'socket.io-client';
import type { GamePublicState } from '@poker/shared';
import { onboard } from './helpers.js';

const origin = `http://127.0.0.1:${process.env.POKER_E2E_PORT ?? 4411}`;
const viewports = [
  { width: 320, height: 568 }, { width: 360, height: 640 }, { width: 375, height: 812 },
  { width: 390, height: 844 }, { width: 430, height: 932 },
];
const counts = [2, 3, 4, 5, 6, 7, 8, 9, 10];
const names = ['Long name Elizabeth', 'Mariana van der Berg', 'Charlotte Anderson'];

function event<T>(socket: Socket, name: string, payload: unknown, response: string) {
  return new Promise<T>((resolve, reject) => {
    const timeout = setTimeout(() => { socket.off(response, done); reject(new Error(`No ${response}`)); }, 5000);
    function done(value: T) { clearTimeout(timeout); resolve(value); }
    socket.once(response, done);
    socket.emit(name, payload);
  });
}

for (const count of counts) {
  test(`mobile table with ${count} authenticated players`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width:390, height:844 }, hasTouch: true, isMobile: true });
    const peers = new Map<string, Socket>();
    let current: GamePublicState | undefined;
    let reconnecting: {socket: Socket; token: string; playerId: string} | undefined;
    try {
      const page = await context.newPage();
      await page.goto(origin);
      await onboard(page, 'Avery', 'Create table');
      const form = page.getByRole('dialog', { name: 'Create a private table' });
      await form.getByLabel('Seats', {exact:true}).selectOption(String(count));
      await form.getByLabel('Starting stack').fill('100000');
      await form.getByRole('button', {name:'Create table'}).click();
      await expect(page.getByRole('heading', {name:'Waiting room'})).toBeVisible();
      const roomCode = page.url().split('/').at(-1)!;
      const host = await page.evaluate(() => localStorage.getItem('poker_player_id'));
      for (let index = 1; index < count; index++) {
        const socket = io(origin, {transports:['websocket'], forceNew:true});
        const name = `${names[index % names.length]} ${index}`;
        const auth = await event<{playerId:string; sessionToken:string}>(socket, 'auth:handshake', {name}, 'auth:success');
        peers.set(auth.playerId, socket);
        if (count === 8 && index === 1) reconnecting = {socket, token: auth.sessionToken, playerId: auth.playerId};
        const buyIn = count === 10 && index === 3 ? 15000 : count === 10 && index === 4 ? 25000 : undefined;
        await event(socket, 'room:join', {roomCode, playerName:name, buyIn}, 'room:joined');
        socket.on('game:state', (snapshot: GamePublicState) => {
          if ((snapshot.actionRevision ?? 0) >= (current?.actionRevision ?? 0)) current = snapshot;
        });
        socket.emit('player:ready', {roomCode, ready:true});
      }
      await page.getByRole('button', {name:'Start game'}).click();
      const arena = page.getByRole('main', {name:'Poker table'});
      await expect(arena.locator('.v2-seat')).toHaveCount(count);
      await expect(arena.locator('.v2-opponents [role="img"][aria-label="Face-down card"]')).toHaveCount((count - 1) * 2);

      if (reconnecting) {
        const seat = arena.locator('[data-seat-index="1"]');
        reconnecting.socket.disconnect();
        await expect(seat.getByLabel('Disconnected')).toBeVisible();
        reconnecting.socket.connect();
        const auth = await event<{playerId:string}>(reconnecting.socket, 'auth:handshake',
          {sessionToken: reconnecting.token}, 'auth:success');
        expect(auth.playerId).toBe(reconnecting.playerId);
        await expect(seat.getByLabel('Disconnected')).toHaveCount(0, { timeout: 9000 });
        if (process.env.POKER_SCREENSHOTS) await page.screenshot({path:`${process.env.POKER_SCREENSHOTS}/8-players-reconnected.png`, animations:'disabled'});
        await expect(page.locator('.table-notification')).toHaveCount(0, { timeout: 9000 });
      }

      for (const viewport of viewports) {
        await page.setViewportSize(viewport);
        const geometry = await page.evaluate(() => {
          const boxes = Array.from(document.querySelectorAll('.v2-seat, .v2-community, .v2-local-cards, .table-actions'))
            .filter(node => node.getBoundingClientRect().height > 0)
            .map(node => ({name:node.className, rect:node.getBoundingClientRect().toJSON()}));
          return {scrollWidth:document.documentElement.scrollWidth, viewport:innerWidth, boxes, arena:document.querySelector('.v2-lounge')!.getBoundingClientRect().toJSON()};
        });
        expect(geometry.scrollWidth).toBeLessThanOrEqual(geometry.viewport);
        for (const [index, {name, rect}] of geometry.boxes.entries()) {
          expect(rect.left, name).toBeGreaterThanOrEqual(0);
          expect(rect.right, name).toBeLessThanOrEqual(geometry.viewport + 1);
          // Dense showdown and compact-height layouts may scroll the arena inside the fixed dock.
          if (name === 'table-actions') expect(rect.bottom).toBeLessThanOrEqual(viewport.height + 1);
          if (name === 'table-actions') continue;
          expect(rect.top, name).toBeGreaterThanOrEqual(geometry.arena.top - 1);
          expect(rect.bottom, `${viewport.width} × ${viewport.height}: ${name}`).toBeLessThanOrEqual(geometry.arena.bottom + 1);
          for (const other of geometry.boxes.slice(index + 1).filter(item => item.name !== 'table-actions')) {
            const b = other.rect;
            expect(rect.right <= b.left + 1 || b.right <= rect.left + 1 || rect.bottom <= b.top + 1 || b.bottom <= rect.top + 1,
              `${count} players at ${viewport.width}: ${name} and ${other.name}`).toBe(true);
          }
        }
      }
      await page.setViewportSize(viewports[3]);
      expect(await arena.locator('.v2-opponent-slot').evaluateAll(nodes => nodes.map(node => Number((node as HTMLElement).dataset.seatIndex))))
        .toEqual(Array.from({length:count - 1}, (_, index) => index + 1));
      await arena.locator('.v2-opponent-slot .v2-seat').first().click();
      await expect(page.getByRole('dialog').getByText('Committed',{exact:true})).toBeVisible();
      await page.getByRole('dialog').getByRole('button',{name:'Close'}).click();
      if (process.env.POKER_SCREENSHOTS) await page.screenshot({path:`${process.env.POKER_SCREENSHOTS}/${count}-players.png`, animations:'disabled'});

      const phases: string[] = [];
      let capturedDock = false;
      for (let turn = 0; turn < count * 4 + 2; turn++) {
        await expect.poll(() => current?.phase).toBeTruthy();
        const state = current!;
        if (!phases.includes(state.phase)) phases.push(state.phase);
        if (state.phase === 'HAND_COMPLETE') break;
        const socket = peers.get(state.activePlayerId ?? '');
        const allInRiver = count === 10 && state.phase === 'RIVER';
        if (state.activePlayerId === host) {
          if (count === 10 && !capturedDock) {
            capturedDock = true;
            await page.setViewportSize(viewports[0]);
            const dock = page.getByRole('region', {name:'Betting actions'});
            const buttons = await dock.getByRole('button').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()));
            for (const button of buttons) {
              expect(button.height).toBeGreaterThanOrEqual(44);
              expect(button.bottom).toBeLessThanOrEqual(568);
              expect(button.right).toBeLessThanOrEqual(320);
            }
            if (process.env.POKER_SCREENSHOTS) await page.screenshot({path:`${process.env.POKER_SCREENSHOTS}/10-players-320-actions.png`, animations:'disabled'});
            await dock.getByRole('button', {name:/^(Bet|Raise)$/}).click();
            const sizing = page.getByRole('dialog', {name:/Choose (bet|raise) amount/});
            await expect(sizing.getByRole('slider')).toBeVisible();
            await expect(sizing.getByRole('timer')).toBeVisible();
            if (process.env.POKER_SCREENSHOTS) await page.screenshot({path:`${process.env.POKER_SCREENSHOTS}/10-players-320-sizing.png`, animations:'disabled'});
            await sizing.getByRole('button', {name:'Close'}).click();
            await page.setViewportSize(viewports[3]);
          }
          if (allInRiver) {
            await page.getByRole('button', {name:'All-in', exact:true}).click();
            await page.getByRole('button', {name:/^Confirm all-in/}).click();
          } else {
            await page.getByRole('button', {name:/^(Check$|Call )/}).click();
          }
        } else if (socket) {
          const actor = state.players.find(player => player.id === state.activePlayerId)!;
          const foldPreflop = count >= 7 && state.phase === 'PREFLOP' && [1, 2].includes(actor.seatIndex);
          const action = allInRiver ? 'all-in' : foldPreflop ? 'fold' : state.currentBet > actor.currentBet ? 'call' : 'check';
          const result = await socket.timeout(5000).emitWithAck('game:action', {
            roomCode, revision: state.actionRevision, actionId: crypto.randomUUID(), type: action,
          });
          expect(result.ok).toBe(true);
        } else throw new Error('No acting player');
        await expect.poll(() => current?.actionRevision).not.toBe(state.actionRevision);
      }
      expect(phases).toEqual(['PREFLOP','FLOP','TURN','RIVER','HAND_COMPLETE']);
      await expect(page.getByText('Hand 1 complete', {exact:true})).toBeVisible();
      await expect(arena.locator('.v2-community [role="img"]')).toHaveCount(5);
      const boardCard = arena.locator('.v2-community .play-card').first();
      const holeCard = arena.locator('.v2-local-cards .play-card').first();
      await expect.poll(async () => (await boardCard.boundingBox())?.width ?? 0).toBeGreaterThanOrEqual(39);
      await expect.poll(async () => (await holeCard.boundingBox())?.width ?? 0).toBeGreaterThanOrEqual(53);

      if (count === 10 && process.env.POKER_SCREENSHOTS) await page.screenshot({path:`${process.env.POKER_SCREENSHOTS}/10-players-showdown.png`, animations:'disabled'});
      const settled = current!.players.reduce((sum, player) => sum + player.chips, 0);
      expect(settled).toBe(100000 * count - (count === 10 ? 160000 : 0));
      if (count === 10) {
        expect(current!.lastHandResult?.potBreakdown.length).toBeGreaterThan(1);
        await page.getByRole('button', {name:'Recap', exact:true}).click();
        await expect(page.getByRole('dialog').getByText('Pot settlement')).toBeVisible();
      }
    } finally {
      for (const socket of peers.values()) socket.disconnect();
      await context.close();
    }
  });
}
