import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { ChatMessage, ReactionItem } from '@poker/shared';
import { Send } from 'lucide-react';
import { Sheet } from './ui/Sheet.js';

interface Props {
  messages: ChatMessage[];
  reactions: ReactionItem[];
  onSendMessage: (message: string) => void;
  onSendReaction: (reaction: string) => void;
  isOpen: boolean;
  onClose: () => void;
  reactionsEnabled?: boolean;
  connected?: boolean;
}

const reactionsList = ['😂', '🔥', '😮', '👏', 'GG', '💀', '💸'];

export function ChatAndReactions({ messages, reactions, onSendMessage, onSendReaction, isOpen, onClose, reactionsEnabled = true, connected = true }: Props) {
  const [input, setInput] = useState('');
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [isOpen, messages.length, messages.at(-1)?.id]);
  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!connected || !input.trim()) return;
    onSendMessage(input.trim());
    setInput('');
  }
  return <>
    <div className="fixed inset-0 pointer-events-none z-40 overflow-hidden" aria-hidden="true">
      {reactions.map(item => <span key={item.id} className="absolute floating-reaction text-3xl" style={{ left: '50%', top: '40%', marginLeft: Math.sin(item.timestamp) * 80 }}>{item.reaction}</span>)}
    </div>
    {isOpen && <Sheet title="Table chat" onClose={onClose}>
      {reactionsEnabled && <div className="club-reactions" aria-label="Quick reactions">{reactionsList.map(reaction => <button key={reaction} className="club-icon" disabled={!connected} onClick={() => onSendReaction(reaction)} aria-label={`React ${reaction}`}>{reaction}</button>)}</div>}
      <div ref={log} role="log" className="club-chat-log">
        {messages.length === 0 && <p>No messages yet.</p>}
        {messages.map(item => <article key={item.id}><b>{item.playerName}</b> <time dateTime={new Date(item.timestamp).toISOString()}>{new Date(item.timestamp).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}</time><div>{item.message}</div></article>)}
      </div>
      <form className="club-form" onSubmit={send}><label htmlFor="chat-input">Message</label><div className="club-inline"><input id="chat-input" value={input} onChange={event => setInput(event.target.value)} maxLength={200} autoComplete="off"/><button className="club-icon" aria-label="Send message" disabled={!connected || !input.trim()}><Send size={18}/></button></div></form>
    </Sheet>}
  </>;
}
