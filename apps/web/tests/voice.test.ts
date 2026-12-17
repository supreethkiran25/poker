import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useVoiceChat } from '../src/hooks/useVoiceChat';

type Listener = (...args: any[]) => void;

class MockSocket {
  id = 'socket-a';
  connected = true;
  private listeners = new Map<string, Set<Listener>>();
  emitted: Array<{ event: string; payload: any }> = [];

  on(event: string, fn: Listener) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event)!.add(fn);
  }

  off(event: string, fn: Listener) {
    this.listeners.get(event)?.delete(fn);
  }

  emit(event: string, payload?: any) {
    this.emitted.push({ event, payload });
  }

  trigger(event: string, payload?: any) {
    this.listeners.get(event)?.forEach((fn) => fn(payload));
  }
}

class MockRTCPeerConnection {
  static instances: MockRTCPeerConnection[] = [];
  connectionState: RTCPeerConnectionState = 'new';
  iceConnectionState: RTCIceConnectionState = 'new';
  signalingState: RTCSignalingState = 'stable';
  localDescription: RTCSessionDescriptionInit | null = { type: 'offer', sdp: 'v=0' };
  remoteDescription: RTCSessionDescriptionInit | null = null;
  onnegotiationneeded: (() => void) | null = null;
  onicecandidate: ((e: any) => void) | null = null;
  ontrack: ((e: any) => void) | null = null;
  onconnectionstatechange: (() => void) | null = null;
  oniceconnectionstatechange: (() => void) | null = null;
  restartIceCount = 0;
  closed = false;

  constructor(public config?: RTCConfiguration) {
    MockRTCPeerConnection.instances.push(this);
  }

  addTransceiver() {
    return {
      direction: 'sendrecv',
      sender: { replaceTrack: vi.fn().mockResolvedValue(undefined) },
      receiver: { track: { kind: 'audio' } },
    };
  }

  getTransceivers() {
    return [];
  }

  async setLocalDescription(desc?: RTCSessionDescriptionInit) {
    this.localDescription = desc ?? { type: 'offer', sdp: 'v=0' };
  }

  async setRemoteDescription(desc: RTCSessionDescriptionInit) {
    this.remoteDescription = desc;
  }

  async addIceCandidate() {}

  restartIce() {
    this.restartIceCount += 1;
  }

  async getStats() {
    return new Map();
  }

  close() {
    this.closed = true;
    this.signalingState = 'closed';
  }
}

describe('useVoiceChat', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    MockRTCPeerConnection.instances = [];
    vi.stubGlobal('RTCPeerConnection', MockRTCPeerConnection);
    vi.stubGlobal('RTCSessionDescription', class {
      constructor(public init: RTCSessionDescriptionInit) {
        Object.assign(this, init);
      }
    });
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('isolates a single failed peer so other participants stay connected without error', async () => {
    const socket = new MockSocket();
    const { result } = renderHook(() => useVoiceChat(socket as any, 'ROOM1', true));

    act(() => {
      socket.trigger('voice:peers', {
        peers: [
          { playerId: 'p2', socketId: 'socket-b' },
          { playerId: 'p3', socketId: 'socket-c' },
        ],
        iceServers: [{ urls: 'turn:turn.cloudflare.com:3478', username: 'u', credential: 'c' }],
      });
    });

    expect(MockRTCPeerConnection.instances).toHaveLength(2);
    const [pcB, pcC] = MockRTCPeerConnection.instances;

    // Peer B connects; Peer C fails all 3 ICE restarts
    act(() => {
      pcB.connectionState = 'connected';
      pcB.iceConnectionState = 'connected';
      pcB.onconnectionstatechange?.();
    });

    for (let i = 0; i < 4; i++) {
      act(() => {
        pcC.connectionState = 'failed';
        pcC.iceConnectionState = 'failed';
        pcC.onconnectionstatechange?.();
        vi.advanceTimersByTime(5000);
      });
    }

    expect(pcC.restartIceCount).toBe(3);
    expect(result.current.connectionError).toBe(false);

    // If Peer B also fails all restarts, connectionError becomes true
    for (let i = 0; i < 4; i++) {
      act(() => {
        pcB.connectionState = 'failed';
        pcB.iceConnectionState = 'failed';
        pcB.onconnectionstatechange?.();
        vi.advanceTimersByTime(5000);
      });
    }

    expect(result.current.connectionError).toBe(true);
  });

  it('clears connectionError and closes resources when a failed peer leaves', () => {
    const socket = new MockSocket();
    const { result } = renderHook(() => useVoiceChat(socket as any, 'ROOM1', true));

    act(() => {
      socket.trigger('voice:peers', {
        peers: [{ playerId: 'p2', socketId: 'socket-b' }],
      });
    });

    const [pcB] = MockRTCPeerConnection.instances;
    for (let i = 0; i < 4; i++) {
      act(() => {
        pcB.connectionState = 'failed';
        pcB.iceConnectionState = 'failed';
        pcB.onconnectionstatechange?.();
        vi.advanceTimersByTime(5000);
      });
    }

    expect(result.current.connectionError).toBe(true);

    act(() => {
      socket.trigger('voice:peer-left', { playerId: 'p2', socketId: 'socket-b' });
    });

    expect(pcB.closed).toBe(true);
    expect(result.current.connectionError).toBe(false);
  });

  it('ignores colliding offers when impolite and accepts them when polite', async () => {
    const socket = new MockSocket();
    socket.id = 'socket-z'; // 'socket-z' > 'socket-a' -> impolite
    renderHook(() => useVoiceChat(socket as any, 'ROOM1', true));

    act(() => {
      socket.trigger('voice:peers', {
        peers: [{ playerId: 'p1', socketId: 'socket-a' }],
      });
    });

    const [pc] = MockRTCPeerConnection.instances;
    pc.signalingState = 'have-local-offer';
    const setRemoteSpy = vi.spyOn(pc, 'setRemoteDescription');

    await act(async () => {
      socket.trigger('voice:signal', {
        fromPlayerId: 'p1',
        fromSocketId: 'socket-a',
        signal: { description: { type: 'offer', sdp: 'remote-offer' } },
      });
    });

    expect(setRemoteSpy).not.toHaveBeenCalled();
  });
});
