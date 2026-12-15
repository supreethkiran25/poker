import { useSyncExternalStore } from 'react';

export const DEFAULT_WELCOME_COINS = 100_000;
let balance = 0;
let reload: (() => void) | undefined;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function configureWalletReload(request: (() => void) | undefined) {
  reload = request;
}

export function receiveWalletBalance(chips: number) {
  if (!Number.isSafeInteger(chips) || chips < 0 || chips === balance) return;
  balance = chips;
  for (const listener of listeners) listener();
}

function getBalance() {
  return balance;
}

export function useAccountWallet() {
  return { coins: useSyncExternalStore(subscribe, getBalance), reload100kCoins: () => reload?.() };
}
