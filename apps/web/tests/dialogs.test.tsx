import React from 'react';
import { CardView } from '../src/components/CardView.js';
import '@testing-library/react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JoinTableModal } from '../src/components/JoinTableModal.js';
import { ActionBar } from '../src/components/ActionBar.js';
import { receiveWalletBalance } from '../src/utils/accountWallet.js';

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  receiveWalletBalance(100000);
});
afterEach(cleanup);

describe('Join table', () => {
  it('accepts an invite link and uses the table default unless the player enters an override', () => {
    const join = vi.fn();
    render(<JoinTableModal playerName="Parker" connected onClose={vi.fn()} onJoin={join}/>);
    fireEvent.change(screen.getByLabelText('Room code or invite link'), { target: { value: 'https://example.org/room/54321' } });
    fireEvent.click(screen.getByRole('button', {name: 'Join table'}));
    expect(join).toHaveBeenCalledWith('54321','Parker',undefined);
  });

  it('keeps invalid invite text available for correction', () => {
    const join = vi.fn();
    render(<JoinTableModal playerName="Parker" connected onClose={vi.fn()} onJoin={join}/>);
    fireEvent.change(screen.getByLabelText('Room code or invite link'), { target: { value: '1234x' } });
    fireEvent.click(screen.getByRole('button', {name: 'Join table'}));
    expect(screen.getByRole('alert').textContent).toContain('five-digit');
    expect(join).not.toHaveBeenCalled();
  });
});

describe('Betting actions', () => {
  it('submits only the amount within the legal raise bounds', () => {
    const action = vi.fn();
    render(<ActionBar pot={150} currentBet={100} smallBlind={50} onAction={action} blocked={false} legalActions={[{type:'raise',minAmount:200,maxAmount:525}]}/>);
    const slider = screen.getByRole('slider', {name: 'Raise amount slider'});
    const amount = screen.getByLabelText('Raise to') as HTMLInputElement;
    fireEvent.change(slider, {target:{value:'1'}});
    expect(amount.value).toBe('250');
    fireEvent.change(slider, {target:{value:'7'}});
    expect(amount.value).toBe('525');
    fireEvent.change(slider, {target:{value:'6'}});
    expect(amount.value).toBe('500');
    fireEvent.change(amount, {target:{value:'199'}});
    expect((screen.getByRole('button',{name:/raise to/i}) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Raise to'), {target:{value:'300'}});
    fireEvent.click(screen.getByRole('button',{name:/raise to/i}));
    expect(action).toHaveBeenCalledWith('raise',300);
  });
});


it('renders one centered suit with a readable rank and accessible card label', () => {
  render(<CardView card={{rank:5,suit:'h'}}/>);
  const card = screen.getByRole('img', {name:'5 of hearts'});
  expect(card.querySelector('.play-card-index')?.textContent).toBe('5');
  expect(card.querySelector('.play-card-suit')?.textContent).toBe('♥');
});
