import { useCallback, useEffect, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { Sheet } from './ui/Sheet.js';

type InboxEvent = { id: string; kind: string; title: string; unread: boolean };

export function useInbox(socket?: Socket, connected?: boolean) {
  const [events, setEvents] = useState<InboxEvent[]>();
  const [error, setError] = useState('');
  const update = useCallback(async (action: 'list' | 'read' | 'dismissed' | 'accept-club' = 'list', id?: string) => {
    if (!socket || !connected) return;
    try {
      const reply = await socket.timeout(4000).emitWithAck('inbox:command', { action, id });
      if (reply.error) { setError(reply.error); return false; }
      setEvents(reply.events); setError(''); return true;
    } catch { setError('Could not load notifications.'); return false; }
  }, [socket, connected]);
  useEffect(() => {
    if (!socket || !connected) { setEvents(undefined); return; }
    const refresh = () => { void update(); };
    refresh();
    socket.on('friends:invitation', refresh);
    socket.on('inbox:updated', refresh);
    const timer = window.setInterval(refresh, 30000);
    return () => { socket.off('friends:invitation', refresh); socket.off('inbox:updated', refresh); window.clearInterval(timer); };
  }, [socket, connected, update]);
  return { events, error, update, unread: events?.filter(event => event.unread).length ?? 0 };
}

export function InboxSheet({ inbox, onClose, onOpen }: {
  inbox: ReturnType<typeof useInbox>; onClose: () => void; onOpen: (kind: string) => void;
}) {
  return <Sheet title="Notifications" onClose={onClose}>
    <div className="club-form">
      {inbox.error && <p role="alert">{inbox.error}</p>}
      {!inbox.events && !inbox.error && <p role="status">Loading notifications…</p>}
      {inbox.events?.length === 0 && <p>No notifications.</p>}
      {inbox.events?.map(event => <section className="club-form" key={event.id}>
        <strong>{event.title}{event.unread ? ' · Unread' : ''}</strong>
        <button className="club-button" onClick={async () => {
          if (await inbox.update(event.kind === 'club' ? 'accept-club' : 'read', event.id)) onOpen(event.kind);
        }}>{event.kind === 'club' ? 'Accept club invitation' : event.kind === 'night' || event.kind === 'club-update' ? 'Open clubs' : 'Open friends'}</button>
        {event.unread && <button className="club-button" onClick={() => void inbox.update('read', event.id)}>Mark as read</button>}
        <button className="club-button" onClick={() => void inbox.update('dismissed', event.id)}>Dismiss</button>
      </section>)}
    </div>
  </Sheet>;
}
