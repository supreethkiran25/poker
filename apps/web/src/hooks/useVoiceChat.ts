import { useEffect, useRef, useState, useCallback } from 'react';
import type { Socket } from 'socket.io-client';

interface PeerConnection {
  playerId: string;
  pc: RTCPeerConnection;
  audioEl: HTMLAudioElement;
  candidateQueue: RTCIceCandidateInit[];
  hasRemoteDescription: boolean;
  transceiver?: RTCRtpTransceiver;
  isPolite: boolean;
  makingOffer: boolean;
  ignoreOffer: boolean;
  stream?: MediaStream;
  disconnectTimer?: ReturnType<typeof setTimeout>;
  iceRestartTimer?: ReturnType<typeof setTimeout>;
  iceRestartAttempts: number;
  failed: boolean;
}

export interface PeerVoiceStats {
  socketId: string;
  playerId: string;
  connectionState: RTCPeerConnectionState;
  iceConnectionState: RTCIceConnectionState;
  packetsSent: number;
  bytesSent: number;
  packetsReceived: number;
  bytesReceived: number;
  candidateType?: string;
}

const STUN_SERVER: RTCIceServer = { urls: 'stun:stun.cloudflare.com:3478' };
const MAX_ICE_RESTARTS = 3;
const DISCONNECT_GRACE_MS = 2500;

// In-viewport, non-suspended audio container for WebKit (macOS Safari & iOS Safari)
// Size 32x32 at opacity 0.05 prevents WebKit from classifying it as "visually idle" or "invisible",
// which would otherwise throttle or mute the audio stream.
function getAudioContainer(): HTMLElement {
  let container = document.getElementById('poker-voice-audio-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'poker-voice-audio-container';
    container.style.position = 'fixed';
    container.style.bottom = '12px';
    container.style.right = '12px';
    container.style.width = '32px';
    container.style.height = '32px';
    container.style.opacity = '0.05';
    container.style.pointerEvents = 'none';
    container.style.zIndex = '1';
    container.style.overflow = 'hidden';
    document.body.appendChild(container);
  }
  return container;
}

// Resilient multi-stage microphone acquisition supporting macOS, iOS, Android, and Windows
async function acquireMicrophoneStream(): Promise<MediaStream> {
  // Check secure context
  if (typeof window !== 'undefined' && window.isSecureContext === false) {
    throw new Error(
      'INSECURE_CONTEXT: Microphone requires HTTPS when connecting from another device (like Mac, iPhone, or Android). Please open via https://'
    );
  }

  if (!navigator?.mediaDevices?.getUserMedia) {
    throw new Error('NOT_SUPPORTED: Microphone is not supported on this browser or platform.');
  }

  // Attempt 1: Standard high-fidelity voice constraints (Echo Cancellation, AGC, Noise Suppression)
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });
  } catch (err: any) {
    console.warn('getUserMedia with voice constraints failed, trying minimal audio fallback:', err);
    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      throw err;
    }
  }

  // Attempt 2: Minimal baseline fallback (works with AirPods, Bluetooth headsets, older Safari/Android)
  return await navigator.mediaDevices.getUserMedia({
    audio: true,
    video: false,
  });
}

export function useVoiceChat(socket: Socket | null, roomCode: string | undefined, connected: boolean) {
  const [isVoiceActive, setIsVoiceActive] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [connectionError, setConnectionError] = useState(false);
  const muteStorageKey = roomCode ? `pokercircle_muted_${roomCode}` : null;
  const [locallyMuted, setLocallyMuted] = useState<Record<string, boolean>>(() => {
    if (!muteStorageKey) return {};
    try {
      const raw = sessionStorage.getItem(muteStorageKey);
      return raw ? JSON.parse(raw) : {};
    } catch { return {}; }
  });
  const locallyMutedRef = useRef<Record<string, boolean>>(locallyMuted);
  const captureGeneration = useRef(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [speakingPeers, setSpeakingPeers] = useState<Record<string, boolean>>({});
  const [mutedPeers, setMutedPeers] = useState<Record<string, boolean>>({});

  const isVoiceActiveRef = useRef(false);
  const isMutedRef = useRef(true);
  const socketRef = useRef(socket);
  const roomCodeRef = useRef(roomCode);

  isVoiceActiveRef.current = isVoiceActive;
  isMutedRef.current = isMuted;
  socketRef.current = socket;
  roomCodeRef.current = roomCode;

  const localStreamRef = useRef<MediaStream | null>(null);
  const iceServersRef = useRef<RTCIceServer[]>([STUN_SERVER]);
  const peersRef = useRef<Map<string, PeerConnection>>(new Map()); // socketId -> PeerConnection
  const analyserRef = useRef<AnalyserNode | null>(null);
  const voiceAudioRef = useRef<AudioContext | null>(null);
  const micRequestRef = useRef(false);
  const vadTimerRef = useRef<ReturnType<typeof setTimeout>>();
  const isSpeakingRef = useRef(false);
  const silenceTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Global user gesture unlocker for MacBook Safari, iOS Safari, and mobile browsers.
  // When any touch, click, or key occurs, ensure all remote peer audio elements are playing.
  const unlockAllAudio = useCallback(() => {
    peersRef.current.forEach(({ audioEl, playerId }) => {
      if (audioEl) {
        audioEl.muted = Boolean(locallyMutedRef.current[playerId]);
        audioEl.volume = 1.0;
        if (audioEl.paused) {
          audioEl.play().catch(() => {});
        }
      }
    });
  }, []);

  useEffect(() => {
    const handleInteraction = () => {
      unlockAllAudio();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        unlockAllAudio();
      }
    };

    window.addEventListener('touchstart', handleInteraction, { passive: true });
    window.addEventListener('touchend', handleInteraction, { passive: true });
    window.addEventListener('pointerdown', handleInteraction, { passive: true });
    window.addEventListener('click', handleInteraction, { passive: true });
    window.addEventListener('keydown', handleInteraction, { passive: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('touchstart', handleInteraction);
      window.removeEventListener('touchend', handleInteraction);
      window.removeEventListener('pointerdown', handleInteraction);
      window.removeEventListener('click', handleInteraction);
      window.removeEventListener('keydown', handleInteraction);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [unlockAllAudio]);

  const toggleParticipant = useCallback((playerId: string) => {
    const muted = !locallyMutedRef.current[playerId];
    const next = { ...locallyMutedRef.current, [playerId]: muted };
    locallyMutedRef.current = next;
    setLocallyMuted(next);
    if (roomCodeRef.current) {
      try { sessionStorage.setItem(`pokercircle_muted_${roomCodeRef.current}`, JSON.stringify(next)); } catch {}
    }
    for (const peer of peersRef.current.values()) {
      if (peer.playerId === playerId) peer.audioEl.muted = muted;
    }
  }, []);

  const recomputeConnectionError = useCallback(() => {
    const peers = [...peersRef.current.values()];
    // Only surface a connection error when all active peer connections have failed,
    // so a single disconnected participant never interrupts everyone else's voice.
    setConnectionError(peers.length > 0 && peers.every((peer) => peer.failed));
  }, []);

  // Tear down all peer connections but KEEP local mic stream alive
  // (used on socket reconnect — we want to re-use the existing mic)
  const teardownPeers = useCallback(() => {
    peersRef.current.forEach(({ pc, audioEl, disconnectTimer, iceRestartTimer }) => {
      try {
        if (disconnectTimer) clearTimeout(disconnectTimer);
        if (iceRestartTimer) clearTimeout(iceRestartTimer);
        pc.close();
        audioEl.srcObject = null;
        audioEl.remove();
      } catch (e) {}
    });
    peersRef.current.clear();
    iceServersRef.current = [STUN_SERVER];
    setSpeakingPeers({});
    setMutedPeers({});
    setConnectionError(false);
  }, []);

  // Full cleanup: tear down peers AND stop local mic
  const cleanup = useCallback(() => {
    captureGeneration.current++;
    micRequestRef.current = false;
    setConnecting(false);
    setMicError(null);
    clearTimeout(vadTimerRef.current);
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    silenceTimerRef.current = null;
    analyserRef.current = null;
    if (voiceAudioRef.current) void voiceAudioRef.current.close().catch(() => {});
    voiceAudioRef.current = null;
    isSpeakingRef.current = false;

    teardownPeers();

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }

    isVoiceActiveRef.current = false;
    isMutedRef.current = true;
    setIsVoiceActive(false);
    setIsMuted(true);
    setIsSpeaking(false);
    setSpeakingPeers({});
    setMutedPeers({});
  }, [teardownPeers]);

  // Voice Activity Detection (VAD) for visual speaking indicator
  const setupVAD = (stream: MediaStream) => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx() as AudioContext;
      voiceAudioRef.current = ctx;

      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.5;
      source.connect(analyser);
      analyserRef.current = analyser;

      const bufferLength = analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);

      const checkAudio = () => {
        if (!analyserRef.current) return;
        if (isMutedRef.current) {
          vadTimerRef.current = setTimeout(checkAudio, 100);
          return;
        }
        analyserRef.current.getByteFrequencyData(dataArray);

        let sum = 0;
        for (let i = 0; i < bufferLength; i++) {
          sum += dataArray[i];
        }
        const average = sum / bufferLength;

        // Speech detection thresholds
        const speechTriggerThreshold = 25;
        const speechSilenceThreshold = 16;

        if (average > speechTriggerThreshold && !isMutedRef.current) {
          if (!isSpeakingRef.current) {
            isSpeakingRef.current = true;
            setIsSpeaking(true);
            if (socketRef.current?.connected && roomCodeRef.current) {
              socketRef.current.emit('voice:speaking', {
                roomCode: roomCodeRef.current,
                isSpeaking: true,
              });
            }
          }
          if (silenceTimerRef.current) {
            clearTimeout(silenceTimerRef.current);
            silenceTimerRef.current = null;
          }
        } else if (average < speechSilenceThreshold) {
          if (isSpeakingRef.current && !silenceTimerRef.current) {
            silenceTimerRef.current = setTimeout(() => {
              isSpeakingRef.current = false;
              setIsSpeaking(false);
              if (socketRef.current?.connected && roomCodeRef.current) {
                socketRef.current.emit('voice:speaking', {
                  roomCode: roomCodeRef.current,
                  isSpeaking: false,
                });
              }
              silenceTimerRef.current = null;
            }, 500);
          }
        }

        vadTimerRef.current = setTimeout(checkAudio, 100);
      };

      checkAudio();
    } catch (err) {
      console.warn('VAD setup failed (visual only):', err);
    }
  };

  // Create an RTCPeerConnection for a remote peer with W3C Perfect Negotiation
  const createPeer = useCallback(
    (peerSocketId: string, playerId: string, initiator: boolean) => {
      if (peersRef.current.has(peerSocketId)) {
        return peersRef.current.get(peerSocketId)!.pc;
      }

      const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });
      const audioEl = document.createElement('audio');
      audioEl.autoplay = true;
      (audioEl as any).playsInline = true;
      audioEl.setAttribute('playsinline', 'true');
      audioEl.setAttribute('webkit-playsinline', 'true');
      audioEl.volume = 1.0;
      audioEl.muted = Boolean(locallyMutedRef.current[playerId]);

      const container = getAudioContainer();
      container.appendChild(audioEl);

      const mySocketId = socketRef.current?.id || '';
      // Deterministic politeness: exactly one peer is polite, resolving collisions seamlessly
      const isPolite = mySocketId ? mySocketId < peerSocketId : !initiator;

      const peerEntry: PeerConnection = {
        playerId,
        pc,
        audioEl,
        candidateQueue: [],
        hasRemoteDescription: false,
        isPolite,
        makingOffer: false,
        ignoreOffer: false,
        iceRestartAttempts: 0,
        failed: false,
      };

      peersRef.current.set(peerSocketId, peerEntry);

      // 1. Attach event listeners FIRST before adding any transceivers or tracks
      pc.onnegotiationneeded = async () => {
        if (pc.signalingState === 'closed') return;
        try {
          peerEntry.makingOffer = true;
          await pc.setLocalDescription();
          if (socketRef.current?.connected && pc.localDescription) {
            socketRef.current.emit('voice:signal', {
              toSocketId: peerSocketId,
              signal: { description: pc.localDescription },
            });
          }
        } catch (err) {
          console.warn('Negotiation error for peer:', peerSocketId, err);
        } finally {
          peerEntry.makingOffer = false;
        }
      };

      pc.onicecandidate = (event) => {
        if (event.candidate && socketRef.current?.connected) {
          socketRef.current.emit('voice:signal', {
            toSocketId: peerSocketId,
            signal: { candidate: event.candidate.toJSON() },
          });
        }
      };

      pc.ontrack = (event) => {
        const remoteStream = (event.streams && event.streams[0]) || new MediaStream([event.track]);
        peerEntry.stream = remoteStream;

        if (audioEl.srcObject !== remoteStream) {
          audioEl.srcObject = remoteStream;
        }
        audioEl.volume = 1.0;
        audioEl.muted = Boolean(locallyMutedRef.current[playerId]);

        audioEl.play().catch(() => {});
      };

      const scheduleIceRestart = () => {
        if (pc.signalingState === 'closed') return;
        if (peerEntry.iceRestartAttempts >= MAX_ICE_RESTARTS) {
          peerEntry.failed = true;
          recomputeConnectionError();
          return;
        }
        if (peerEntry.iceRestartTimer) return;
        const delay = peerEntry.iceRestartAttempts === 0 ? 0 : 1500 * peerEntry.iceRestartAttempts;
        peerEntry.iceRestartTimer = setTimeout(() => {
          peerEntry.iceRestartTimer = undefined;
          if (pc.signalingState === 'closed') return;
          if (pc.connectionState === 'connected' || pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
            return;
          }
          peerEntry.iceRestartAttempts += 1;
          try {
            pc.restartIce();
          } catch {
            peerEntry.failed = true;
            recomputeConnectionError();
          }
        }, delay);
      };

      const handleStateChange = () => {
        const connState = pc.connectionState;
        const iceState = pc.iceConnectionState;

        if (connState === 'connected' || iceState === 'connected' || iceState === 'completed') {
          peerEntry.iceRestartAttempts = 0;
          peerEntry.failed = false;
          if (peerEntry.disconnectTimer) {
            clearTimeout(peerEntry.disconnectTimer);
            peerEntry.disconnectTimer = undefined;
          }
          if (peerEntry.iceRestartTimer) {
            clearTimeout(peerEntry.iceRestartTimer);
            peerEntry.iceRestartTimer = undefined;
          }
          recomputeConnectionError();
        } else if (connState === 'failed' || iceState === 'failed') {
          if (peerEntry.disconnectTimer) {
            clearTimeout(peerEntry.disconnectTimer);
            peerEntry.disconnectTimer = undefined;
          }
          scheduleIceRestart();
        } else if (connState === 'disconnected' || iceState === 'disconnected') {
          if (!peerEntry.disconnectTimer) {
            peerEntry.disconnectTimer = setTimeout(() => {
              peerEntry.disconnectTimer = undefined;
              if (pc.connectionState === 'disconnected' || pc.iceConnectionState === 'disconnected' || pc.connectionState === 'failed' || pc.iceConnectionState === 'failed') {
                scheduleIceRestart();
              }
            }, DISCONNECT_GRACE_MS);
          }
        }
      };

      pc.onconnectionstatechange = handleStateChange;
      pc.oniceconnectionstatechange = handleStateChange;

      if (initiator) {
        const stream = localStreamRef.current;
        const track = stream?.getAudioTracks().find(item => item.readyState === 'live');
        peerEntry.transceiver = pc.addTransceiver(track ?? 'audio', {
          direction: 'sendrecv',
          streams: track && stream ? [stream] : [],
        });
      }

      return pc;
    },
    [recomputeConnectionError]
  );

  // Helper: attach mic track to all existing peer connections
  const attachTrackToPeers = async (track: MediaStreamTrack) => {
    const results = await Promise.allSettled([...peersRef.current.values()].map(peer =>
      peer.transceiver?.sender.replaceTrack(track)
    ));
    if (results.some(result => result.status === 'rejected')) setConnectionError(true);
  };

  // Join Voice Call (request microphone and unmute)
  const startVoice = useCallback(async () => {
    const activeSocket = socketRef.current;
    const activeRoom = roomCodeRef.current;
    if (!activeSocket?.connected || !activeRoom || micRequestRef.current) return;
    const generation = ++captureGeneration.current;
    micRequestRef.current = true;
    setConnecting(true);
    setMicError(null);

    try {
      unlockAllAudio();
      const stream = await acquireMicrophoneStream();
      const track = stream.getAudioTracks()[0];
      if (!track || generation !== captureGeneration.current || activeSocket !== socketRef.current || activeRoom !== roomCodeRef.current) {
        stream.getTracks().forEach(item => item.stop());
        if (!track && generation === captureGeneration.current) setMicError('No active microphone track is available.');
        return;
      }
      track.enabled = true;
      track.onended = () => {
        if (localStreamRef.current !== stream) return;
        cleanup();
        if (activeSocket.connected) {
          activeSocket.emit('voice:join', { roomCode: activeRoom });
          activeSocket.emit('voice:state', { roomCode: activeRoom, isMuted: true });
        }
        setMicError('Microphone disconnected. Tap the microphone to reconnect.');
      };
      localStreamRef.current = stream;
      isVoiceActiveRef.current = true;
      isMutedRef.current = false;
      setIsVoiceActive(true);
      setIsMuted(false);
      setupVAD(stream);
      await attachTrackToPeers(track);
      if (activeSocket.connected && activeRoom === roomCodeRef.current) {
        activeSocket.emit('voice:state', { roomCode: activeRoom, isMuted: false });
      }
    } catch (cause) {
      if (generation !== captureGeneration.current || activeRoom !== roomCodeRef.current) return;
      const error = cause as Error;
      if (error.message?.startsWith('INSECURE_CONTEXT')) setMicError('Microphone access requires HTTPS.');
      else if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
        setMicError('Mic permission denied. Allow microphone access in browser settings to try again.');
      } else if (error.name === 'NotFoundError') setMicError('No microphone detected.');
      else setMicError('Could not start the microphone.');
    } finally {
      if (generation === captureGeneration.current) {
        micRequestRef.current = false;
        setConnecting(false);
      }
    }
  }, [cleanup, unlockAllAudio]);

  // Leave Voice Call
  const stopVoice = useCallback(() => {
    if (socketRef.current?.connected && roomCodeRef.current) {
      socketRef.current.emit('voice:leave', { roomCode: roomCodeRef.current });
    }
    cleanup();
  }, [cleanup]);

  // Toggle Mute / Unmute
  const toggleMute = useCallback(async () => {
    unlockAllAudio();
    // If microphone has not yet been acquired, acquire it now on this user click
    if (!localStreamRef.current) {
      await startVoice();
      return;
    }

    const activeTrack = localStreamRef.current.getAudioTracks().find((t) => t.readyState === 'live');
    if (!activeTrack) {
      await startVoice();
      return;
    }

    const nextMute = !isMuted;

    // WebRTC standard hardware track mute (instant, zero renegotiation, complete silence)
    localStreamRef.current.getAudioTracks().forEach((track) => {
      track.enabled = !nextMute;
    });

    setIsMuted(nextMute);
    isMutedRef.current = nextMute;

    if (socketRef.current?.connected && roomCodeRef.current) {
      socketRef.current.emit('voice:state', { roomCode: roomCodeRef.current, isMuted: nextMute });
      if (nextMute) {
        socketRef.current.emit('voice:speaking', { roomCode: roomCodeRef.current, isSpeaking: false });
        isSpeakingRef.current = false;
        clearTimeout(silenceTimerRef.current ?? undefined);
        silenceTimerRef.current = null;
        setIsSpeaking(false);
      }
    }
  }, [isMuted, startVoice]);

  // Socket signaling listeners with W3C Perfect Negotiation
  useEffect(() => {
    if (!socket || !roomCode) return;

    // Existing peers in voice room.
    // On reconnect this is called after teardownPeers, so peersRef is clean.
    // But if called without a reconnect (e.g. duplicate voice:join), we must
    // skip peers we already have a connection for.
    const handlePeers = (data: { peers: { playerId: string; socketId: string }[]; relay?: RTCIceServer; iceServers?: RTCIceServer[] }) => {
      if (!Array.isArray(data?.peers)) return;
      const turnServers = Array.isArray(data.iceServers)
        ? data.iceServers
        : data.relay
          ? [data.relay]
          : [];
      const nextIceServers = [STUN_SERVER, ...turnServers];
      iceServersRef.current = nextIceServers;
      for (const { pc } of peersRef.current.values()) {
        if (pc.signalingState === 'closed') continue;
        try {
          pc.setConfiguration({ iceServers: nextIceServers });
        } catch { /* ignore invalid or closed state */ }
      }

      // Build set of current valid peer socket IDs from server response
      const validPeerIds = new Set(data.peers.map((p) => p.socketId));

      // Clean up any stale peers not in the server's current list
      for (const [existingId, existingPeer] of peersRef.current.entries()) {
        if (!validPeerIds.has(existingId)) {
          try {
            if (existingPeer.disconnectTimer) clearTimeout(existingPeer.disconnectTimer);
            if (existingPeer.iceRestartTimer) clearTimeout(existingPeer.iceRestartTimer);
            existingPeer.pc.close();
            existingPeer.audioEl.srcObject = null;
            existingPeer.audioEl.remove();
          } catch (e) {}
          peersRef.current.delete(existingId);
        }
      }
      recomputeConnectionError();

      data.peers.forEach((peer) => {
        createPeer(peer.socketId, peer.playerId, true);
      });
    };

    // New peer joined
    const handlePeerJoined = (data: { playerId: string; socketId: string }) => {
      if (!data?.socketId) return;
      createPeer(data.socketId, data.playerId, false);
    };

    // WebRTC signal from peer (W3C Perfect Negotiation Pattern)
    const handleSignal = async (data: {
      fromPlayerId: string;
      fromSocketId: string;
      signal: any;
    }) => {
      const { fromSocketId, fromPlayerId, signal } = data;
      if (!fromSocketId || !signal) return;

      let peer = peersRef.current.get(fromSocketId);

      if (!peer) {
        createPeer(fromSocketId, fromPlayerId, false);
        peer = peersRef.current.get(fromSocketId);
        if (!peer) return;
      }

      const { pc } = peer;
      if (pc.signalingState === 'closed') return;

      try {
        const description = signal.description || (signal.type === 'offer' || signal.type === 'answer' ? signal : null);
        const candidate = signal.candidate;

        if (description) {
          const offerCollision =
            description.type === 'offer' &&
            (peer.makingOffer || pc.signalingState !== 'stable');

          peer.ignoreOffer = !peer.isPolite && offerCollision;
          if (peer.ignoreOffer) {
            return;
          }

          await pc.setRemoteDescription(new RTCSessionDescription(description));
          peer.hasRemoteDescription = true;

          // Flush queued candidates
          if (peer.candidateQueue.length > 0) {
            for (const cand of peer.candidateQueue) {
              await pc.addIceCandidate(cand).catch(() => {});
            }
            peer.candidateQueue = [];
          }

          if (description.type === 'offer') {
            const audio = pc.getTransceivers().find(item => item.receiver.track.kind === 'audio');
            if (audio && !peer.transceiver) {
              peer.transceiver = audio;
              audio.direction = 'sendrecv';
              const track = localStreamRef.current?.getAudioTracks().find(item => item.readyState === 'live');
              if (track) await audio.sender.replaceTrack(track);
            }
            await pc.setLocalDescription();
            if (socketRef.current?.connected && pc.localDescription) {
              socketRef.current.emit('voice:signal', {
                toSocketId: fromSocketId,
                signal: { description: pc.localDescription },
              });
            }
          }
        } else if (candidate) {
          try {
            if (peer.hasRemoteDescription && pc.remoteDescription) {
              await pc.addIceCandidate(candidate);
            } else {
              peer.candidateQueue.push(candidate);
            }
          } catch (err) {
            if (!peer.ignoreOffer) {
              console.warn('Failed to add candidate:', err);
            }
          }
        }
      } catch (err) {
        console.warn('Error handling WebRTC signal:', err);
      }
    };

    // Peer left voice
    const handlePeerLeft = (data: { playerId: string; socketId: string }) => {
      const peer = peersRef.current.get(data.socketId);
      if (peer) {
        try {
          if (peer.disconnectTimer) clearTimeout(peer.disconnectTimer);
          if (peer.iceRestartTimer) clearTimeout(peer.iceRestartTimer);
          peer.pc.close();
          peer.audioEl.srcObject = null;
          peer.audioEl.remove();
        } catch (e) {}
        peersRef.current.delete(data.socketId);
      }
      recomputeConnectionError();
      setSpeakingPeers((prev) => {
        const next = { ...prev };
        delete next[data.playerId];
        return next;
      });
      setMutedPeers((prev) => {
        const next = { ...prev };
        delete next[data.playerId];
        return next;
      });
    };

    // Peer speaking state
    const handlePlayerSpeaking = (data: { playerId: string; isSpeaking: boolean }) => {
      setSpeakingPeers((prev) => ({
        ...prev,
        [data.playerId]: !!data.isSpeaking,
      }));
    };

    // Peer mute state
    const handlePlayerState = (data: { playerId: string; isMuted: boolean }) => {
      setMutedPeers((prev) => ({
        ...prev,
        [data.playerId]: !!data.isMuted,
      }));
    };

    socket.on('voice:peers', handlePeers);
    socket.on('voice:peer-joined', handlePeerJoined);
    socket.on('voice:signal', handleSignal);
    socket.on('voice:peer-left', handlePeerLeft);
    socket.on('voice:player-speaking', handlePlayerSpeaking);
    socket.on('voice:player-state', handlePlayerState);

    return () => {
      socket.off('voice:peers', handlePeers);
      socket.off('voice:peer-joined', handlePeerJoined);
      socket.off('voice:signal', handleSignal);
      socket.off('voice:peer-left', handlePeerLeft);
      socket.off('voice:player-speaking', handlePlayerSpeaking);
      socket.off('voice:player-state', handlePlayerState);
    };
  }, [socket, roomCode, createPeer]);

  // The seat handshake finishes before voice resumes on the new socket.
  useEffect(() => {
    if (!socket || !roomCode || !connected) return;
    socket.emit('voice:join', { roomCode });
    socket.emit('voice:state', { roomCode, isMuted: isMutedRef.current });
    const refreshRelay = window.setInterval(() => {
      if (socket.connected && iceServersRef.current.length > 1) socket.emit('voice:join', { roomCode });
    }, 30 * 60 * 1000);
    return () => {
      window.clearInterval(refreshRelay);
      if (socket.connected) socket.emit('voice:leave', { roomCode });
      teardownPeers();
    };
  }, [socket, roomCode, connected, teardownPeers]);

  // Clean up when leaving room
  useEffect(() => {
    const key = roomCode ? `pokercircle_muted_${roomCode}` : null;
    if (key) {
      try {
        const raw = sessionStorage.getItem(key);
        const parsed = raw ? JSON.parse(raw) : {};
        locallyMutedRef.current = parsed;
        setLocallyMuted(parsed);
      } catch {
        locallyMutedRef.current = {};
        setLocallyMuted({});
      }
    }
    return () => {
      cleanup();
    };
  }, [roomCode, cleanup]);

  const getVoiceStats = useCallback(async (): Promise<PeerVoiceStats[]> => {
    const entries = [...peersRef.current.entries()];
    return Promise.all(
      entries.map(async ([socketId, peer]) => {
        let packetsSent = 0;
        let bytesSent = 0;
        let packetsReceived = 0;
        let bytesReceived = 0;
        let candidateType: string | undefined;

        try {
          const stats = await peer.pc.getStats();
          const candidates = new Map<string, string>();
          let selectedPairLocalId: string | undefined;

          stats.forEach((report) => {
            if (report.type === 'outbound-rtp' && (report.kind === 'audio' || report.mediaType === 'audio')) {
              packetsSent += report.packetsSent ?? 0;
              bytesSent += report.bytesSent ?? 0;
            } else if (report.type === 'inbound-rtp' && (report.kind === 'audio' || report.mediaType === 'audio')) {
              packetsReceived += report.packetsReceived ?? 0;
              bytesReceived += report.bytesReceived ?? 0;
            } else if (report.type === 'local-candidate' && report.candidateType) {
              candidates.set(report.id, report.candidateType);
            } else if (report.type === 'candidate-pair' && (report.nominated || report.state === 'succeeded')) {
              selectedPairLocalId = report.localCandidateId;
            }
          });

          if (selectedPairLocalId) {
            candidateType = candidates.get(selectedPairLocalId);
          }
        } catch {
          // ignore stats errors on closing peer connections
        }

        return {
          socketId,
          playerId: peer.playerId,
          connectionState: peer.pc.connectionState,
          iceConnectionState: peer.pc.iceConnectionState,
          packetsSent,
          bytesSent,
          packetsReceived,
          bytesReceived,
          candidateType,
        };
      })
    );
  }, []);

  return {
    isVoiceActive,
    isMuted,
    isSpeaking,
    speakingPeers,
    mutedPeers,
    micError,
    connecting,
    connectionError,
    locallyMuted,
    toggleParticipant,
    startVoice,
    stopVoice,
    toggleMute,
    getVoiceStats,
  };
}
