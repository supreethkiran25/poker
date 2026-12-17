import { useSyncExternalStore } from 'react';

const mobileQuery = '(max-width: 740px), (max-width: 950px) and (max-height: 520px) and (pointer: coarse)';
export const isMobileLayout = () => Boolean(window.matchMedia?.(mobileQuery).matches);

function subscribeToLayout(update: () => void) {
  const query = window.matchMedia?.(mobileQuery);
  query?.addEventListener('change', update);
  return () => query?.removeEventListener('change', update);
}

export function useMobileLayout() {
  return useSyncExternalStore(subscribeToLayout, isMobileLayout);
}
export const isTouchLayout = () => isMobileLayout() && Boolean(window.matchMedia?.('(pointer: coarse)').matches);

const destinations = new Set(['/', '/tables', '/activity', '/profile']);

export function browsingPath(path = location.pathname) {
  return destinations.has(path) ? path : '/';
}

export function tableReturnPath() {
  return browsingPath(sessionStorage.getItem('pokercircle_table_origin') ?? '/');
}

export function rememberTableOrigin() {
  if (destinations.has(location.pathname)) {
    sessionStorage.setItem('pokercircle_table_origin', location.pathname);
  }
}

export function restoreDestinationScroll(path: string) {
  requestAnimationFrame(() => {
    if (location.pathname === path && !document.querySelector('dialog[open]')) {
      window.scrollTo(0, Number(sessionStorage.getItem(`pokercircle_scroll_${path}`) ?? 0));
    }
  });
}
