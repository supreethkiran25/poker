import type { ReactNode } from 'react';
import { isMobileLayout } from '../../utils/mobileNavigation.js';
import { Sheet } from './Sheet.js';

export function TableUtility({ title, onClose, children }: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  if (!isMobileLayout()) return <>{children}</>;
  return <Sheet title={title} onClose={onClose}>
    <div className="club-utility-content">{children}</div>
  </Sheet>;
}
