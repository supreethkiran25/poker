import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = mkdtempSync(join(tmpdir(), 'pokercircle-e2e-'));
process.env.PORT = process.env.POKER_E2E_PORT ?? '4411';
process.env.SQLITE_PATH = join(directory, 'game.sqlite');
// The split-pot visual test uses a royal flush on the board in its isolated server process.
if (process.env.POKER_E2E_SPLIT === '1') {
  const { Deck, createCard } = await import('@poker/poker-engine');
  const royalBoard = [
    ...[2, 3, 4, 5, 6, 7, 8, 9].map(rank => createCard(rank, 'h')),
    createCard(2, 'd'), createCard(10, 's'), createCard(11, 's'), createCard(12, 's'),
    createCard(3, 'd'), createCard(13, 's'), createCard(4, 'd'), createCard(14, 's'),
  ];
  const predefined = new Set(royalBoard.map(card => `${card.rank}${card.suit}`));
  Deck.prototype.shuffle = function () {
    this.cards = [
      ...this.getCards().filter(card => !predefined.has(`${card.rank}${card.suit}`)),
      ...royalBoard.slice().reverse(),
    ];
  };
}
await import('../../apps/server/dist/server.js');
