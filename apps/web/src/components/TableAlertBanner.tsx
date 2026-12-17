import { CircleAlert, Info } from 'lucide-react';
import type { TableAlert } from '../hooks/useSocket.js';

export function TableAlertBanner({ alerts }: { alerts: TableAlert[] }) {
  const alert = alerts.at(-1);
  if (!alert) return null;
  const Icon = alert.type === 'DISCONNECT' ? CircleAlert : Info;
  return <div className="table-notification" role="status">
    <Icon size={16} aria-hidden="true"/><span>{alert.message.replace(/^[^\p{L}\p{N}]+/u, '')}</span>
  </div>;
}
