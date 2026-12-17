import { useCallback, useEffect, useRef, useState } from 'react';
import { requestVoiceToken } from '../services/voiceService';
import { getSocket } from '../services/socket';
import { extractErrorMessage } from '../utils/formatters';

/**
 * WebRTC mesh audio hook exclusively for Thief team voice chat.
 * Handles mic permissions, peer connections, mute/speaker toggles,
 * speaking detection, and full media cleanup on leave/unmount.
 */
export const useThiefVoiceChat = ({ roomCode, currentUserId }) => {
  const [status, setStatus] = useState('disconnected'); // disconnected | connecting | connected | error
  const [error, setError] = useState('');
  const [micMuted, setMicMuted] = useState(false);
  const [speakerEnabled, setSpeakerEnabled] = useState(true);
  const [participants, setParticipants] = useState([]);

  const localStreamRef = useRef(null);
  const peersRef = useRef(new Map());
  const audioElsRef = useRef(new Map());
  const iceServersRef = useRef([{ urls: 'stun:stun.l.google.com:19302' }]);
  const analyserIntervalRef = useRef(null);
  const audioContextRef = useRef(null);
  const speakerEnabledRef = useRef(true);

  const cleanupPeer = useCallback((peerUserId) => {
    const pc = peersRef.current.get(peerUserId);
    if (pc) {
      pc.close();
      peersRef.current.delete(peerUserId);
    }
    const audioEl = audioElsRef.current.get(peerUserId);
    if (audioEl) {
      audioEl.srcObject = null;
      audioEl.remove();
      audioElsRef.current.delete(peerUserId);
    }
  }, []);

  const cleanupAll = useCallback(() => {
    if (analyserIntervalRef.current) {
      clearInterval(analyserIntervalRef.current);
      analyserIntervalRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }

    for (const peerId of Array.from(peersRef.current.keys())) {
      cleanupPeer(peerId);
    }

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }
  }, [cleanupPeer]);

  const createPeerConnection = useCallback(
    (peerUserId, socket) => {
      if (peersRef.current.has(peerUserId)) {
        return peersRef.current.get(peerUserId);
      }

      const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current);
        });
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          socket.emit('voice:signal', {
            roomCode,
            targetUserId: peerUserId,
            signal: { type: 'candidate', candidate: event.candidate },
          });
        }
      };

      pc.ontrack = (event) => {
        const [remoteStream] = event.streams;
        if (!remoteStream) return;

        let audioEl = audioElsRef.current.get(peerUserId);
        if (!audioEl) {
          audioEl = document.createElement('audio');
          audioEl.autoplay = true;
          audioEl.playsInline = true;
          audioElsRef.current.set(peerUserId, audioEl);
        }
        audioEl.muted = !speakerEnabledRef.current;
        audioEl.srcObject = remoteStream;
      };

      peersRef.current.set(peerUserId, pc);
      return pc;
    },
    [roomCode]
  );

  const leaveVoice = useCallback(() => {
    const socket = getSocket();
    if (socket.connected) {
      socket.emit('voice:leave', { roomCode });
    }
    cleanupAll();
    setParticipants([]);
    setStatus('disconnected');
  }, [roomCode, cleanupAll]);

  const joinVoice = useCallback(async () => {
    if (!roomCode) return;
    setError('');
    setStatus('connecting');

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Microphone audio is not supported in this browser.');
      }

      const tokenRes = await requestVoiceToken(roomCode);
      iceServersRef.current = tokenRes.iceServers || iceServersRef.current;

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      localStreamRef.current = stream;

      const socket = getSocket();
      if (!socket.connected) {
        socket.connect();
      }

      await new Promise((resolve, reject) => {
        socket.emit(
          'voice:join',
          { roomCode, voiceToken: tokenRes.voiceToken },
          (ack) => {
            if (ack?.success) {
              setParticipants(ack.participants || []);
              resolve(ack);
            } else {
              reject(new Error(ack?.message || 'Unable to join voice room'));
            }
          }
        );
      });

      // Local speaking activity detection
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioContextRef.current = ctx;
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          source.connect(analyser);
          const dataArray = new Uint8Array(analyser.frequencyBinCount);
          let lastSpeaking = false;

          analyserIntervalRef.current = setInterval(() => {
            analyser.getByteFrequencyData(dataArray);
            const avg =
              dataArray.reduce((sum, val) => sum + val, 0) / dataArray.length;
            const isSpeaking = avg > 18 && !localStreamRef.current?.getAudioTracks()[0]?.muted;
            if (isSpeaking !== lastSpeaking) {
              lastSpeaking = isSpeaking;
              socket.emit('voice:speaking', { roomCode, speaking: isSpeaking });
            }
          }, 250);
        }
      } catch {
        // Non-critical if AudioContext is restricted
      }

      setStatus('connected');
    } catch (err) {
      cleanupAll();
      setStatus('error');
      setError(
        extractErrorMessage(
          err,
          'Microphone permission denied or voice connection failed.'
        )
      );
    }
  }, [roomCode, cleanupAll]);

  const toggleMic = useCallback(() => {
    const nextMuted = !micMuted;
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = !nextMuted;
      });
    }
    setMicMuted(nextMuted);

    const socket = getSocket();
    if (socket.connected) {
      socket.emit('voice:mute:update', { roomCode, muted: nextMuted });
    }
  }, [micMuted, roomCode]);

  const toggleSpeaker = useCallback(() => {
    const nextEnabled = !speakerEnabled;
    speakerEnabledRef.current = nextEnabled;
    setSpeakerEnabled(nextEnabled);
    for (const audioEl of audioElsRef.current.values()) {
      audioEl.muted = !nextEnabled;
    }
  }, [speakerEnabled]);

  useEffect(() => {
    const socket = getSocket();

    const handleParticipantsUpdate = ({ roomCode: code, participants: list }) => {
      if (code === roomCode) {
        setParticipants(list || []);
      }
    };

    const handleParticipantJoined = async ({ roomCode: code, participant }) => {
      if (
        code !== roomCode ||
        !participant ||
        participant.userId === currentUserId ||
        !localStreamRef.current
      ) {
        return;
      }

      const pc = createPeerConnection(participant.userId, socket);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socket.emit('voice:signal', {
        roomCode,
        targetUserId: participant.userId,
        signal: { type: 'offer', sdp: offer },
      });
    };

    const handleParticipantLeft = ({ roomCode: code, userId }) => {
      if (code === roomCode && userId) {
        cleanupPeer(userId);
      }
    };

    const handleSignal = async ({
      roomCode: code,
      fromUserId,
      signal,
    }) => {
      if (code !== roomCode || !fromUserId || !signal || !localStreamRef.current) {
        return;
      }

      const pc = createPeerConnection(fromUserId, socket);
      if (signal.type === 'offer') {
        await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('voice:signal', {
          roomCode,
          targetUserId: fromUserId,
          signal: { type: 'answer', sdp: answer },
        });
      } else if (signal.type === 'answer') {
        await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
      } else if (signal.type === 'candidate' && signal.candidate) {
        await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
      }
    };

    socket.on('voice:participants:update', handleParticipantsUpdate);
    socket.on('voice:participant:joined', handleParticipantJoined);
    socket.on('voice:participant:left', handleParticipantLeft);
    socket.on('voice:signal', handleSignal);

    return () => {
      socket.off('voice:participants:update', handleParticipantsUpdate);
      socket.off('voice:participant:joined', handleParticipantJoined);
      socket.off('voice:participant:left', handleParticipantLeft);
      socket.off('voice:signal', handleSignal);
    };
  }, [roomCode, currentUserId, createPeerConnection, cleanupPeer]);

  // Clean up voice session automatically when leaving the game page
  useEffect(() => {
    return () => {
      const socket = getSocket();
      if (socket.connected && roomCode) {
        socket.emit('voice:leave', { roomCode });
      }
      cleanupAll();
    };
  }, [roomCode, cleanupAll]);

  return {
    status,
    error,
    micMuted,
    speakerEnabled,
    participants,
    joinVoice,
    leaveVoice,
    toggleMic,
    toggleSpeaker,
  };
};
