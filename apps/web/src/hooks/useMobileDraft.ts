import { useEffect, useState } from 'react';
import { isMobileLayout } from '../utils/mobileNavigation.js';

export function useMobileDraft<T>(key: string, initial: () => T) {
  const [value, setValue] = useState<T>(() => {
    if (isMobileLayout()) {
      const stored = sessionStorage.getItem(key);
      if (stored) {
        try { return JSON.parse(stored) as T; } catch { /* Use the default. */ }
      }
    }
    return initial();
  });
  useEffect(() => {
    if (isMobileLayout()) sessionStorage.setItem(key, JSON.stringify(value));
  }, [key, value]);
  return [value, setValue] as const;
}

export const createDraftKeys = ['poker_create_config', 'poker_create_stack', 'poker_create_buy_in', 'poker_create_small_blind', 'poker_create_big_blind'];
export const joinDraftKeys = ['poker_join_code', 'poker_join_stack'];
