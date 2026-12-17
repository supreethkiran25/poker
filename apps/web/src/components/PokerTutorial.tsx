import { useState } from 'react';
import { formatChips, type GamePublicState } from '@poker/shared';
import { Sheet } from './ui/Sheet.js';

const lessons = [
  { title: 'Blinds and the board', text: 'The small and big blinds are forced bets that start the pot. In Hold’em, everyone uses the same community cards.', question: 'When do the first three community cards appear?', answers: ['Before any betting', 'On the flop', 'At showdown'], correct: 1 },
  { title: 'Betting actions', text: 'Check passes when no chips are owed. Call matches the outstanding bet. Bet opens the wagering, raise increases it, and fold gives up your claim to the pot.', question: 'Which action matches an outstanding bet?', answers: ['Check', 'Fold', 'Call'], correct: 2 },
  { title: 'Hand rankings', text: 'Build the strongest five-card hand from your private cards and the board. From strongest to weakest: straight flush, four of a kind, full house, flush, straight, three of a kind, two pair, pair, high card.', question: 'Which is stronger?', answers: ['Flush', 'Straight', 'Two pair'], correct: 0 },
  { title: 'Showdown and split pots', text: 'At showdown, the best eligible hand wins. Equal best hands split the pot they are eligible to win. An all-in can create separate pots with different eligible players.', question: 'Two eligible players show the same best five-card hand. What happens?', answers: ['The dealer wins', 'The pot is split', 'The player with more chips wins'], correct: 1 },
] as const;

export function PokerTutorial({ playerId, onClose, onPractice }: {
  playerId: string; onClose: () => void; onPractice?: () => void;
}) {
  const key = `poker_tutorial_lesson:${playerId}`;
  const [position, setPosition] = useState(() => Math.min(lessons.length, Math.max(0, Number(localStorage.getItem(key)) || 0)));
  const [answer, setAnswer] = useState<number>();
  const lesson = lessons[position];
  return <Sheet title="Learn Hold’em" onClose={onClose}>
    <div className="club-form">
      {lesson ? <>
        <h2>{lesson.title}</h2><p>{lesson.text}</p>
        <fieldset className="club-form"><legend>{lesson.question}</legend>
          {lesson.answers.map((choice, index) => <button className="club-button" type="button" key={choice}
            aria-pressed={answer === index} onClick={() => setAnswer(index)}>{choice}</button>)}
        </fieldset>
        {answer !== undefined && <p role="status">{answer === lesson.correct ? 'Correct.' : 'Try another answer.'}</p>}
        <button className="club-button club-primary" disabled={answer !== lesson.correct} onClick={() => {
          localStorage.setItem(key, String(position + 1));
          setPosition(position + 1);
          setAnswer(undefined);
        }}>{position + 1 === lessons.length ? 'Finish lessons' : 'Next lesson'}</button>
      </> : <>
        <h2>Lessons complete</h2>
        <button className="club-button" onClick={() => { localStorage.removeItem(key); setPosition(0); }}>Review lessons</button>
      </>}
      {onPractice && <button className="club-button" onClick={onPractice}>Start guided practice</button>}
    </div>
  </Sheet>;
}

export function PracticeGuide({ game, onClose }: { game: GamePublicState; onClose: () => void }) {
  const description = {
    PREFLOP: 'The small and big blinds are already in the pot. Decide whether to match the bet, raise or fold when it is your turn.',
    FLOP: 'Three community cards are on the board. Compare them with your hole cards before taking an action.',
    TURN: 'The fourth community card is on the board. Reassess your best possible five-card hand.',
    RIVER: 'The fifth community card is on the board. This is the last betting round.',
    HAND_COMPLETE: 'The hand is settled. Use Recap to see the payout. When players tie for an eligible pot, they share it.',
  }[game.phase as 'PREFLOP' | 'FLOP' | 'TURN' | 'RIVER' | 'HAND_COMPLETE'];
  return <Sheet title="Practice guide" onClose={onClose}>
    <div className="club-form">
      <p>{description ?? 'Wait for the next hand to begin.'}</p>
      {game.legalActions.length > 0 && <section><h2>Your available actions</h2>
        <ul>{game.legalActions.map(action => <li key={action.type}>
          {action.type}{action.minAmount !== undefined && action.minAmount > 0 ? ` · ${formatChips(action.minAmount)} minimum` : ''}
        </li>)}</ul>
      </section>}
      <button className="club-button club-primary" onClick={onClose}>Back to practice</button>
    </div>
  </Sheet>;
}
