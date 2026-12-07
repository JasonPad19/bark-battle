export class VoicePeer {
  constructor(sendSignalFn) {
    this.sendSignal = sendSignalFn;
    this.pc = null;
    this.localStream = null;
    this.remoteAudio = null;
    this.mutedRemote = false;
    this.pendingCandidates = [];
    this.opponentSlot = 1;
    this.spatialCtx = null;
    this.pannerNode = null;
    this.gainNode = null;
  }

  setLocalStream(stream) {
    this.localStream = stream;
    if (this.pc && stream) {
      const senders = this.pc.getSenders();
      for (const track of stream.getAudioTracks()) {
        if (!senders.some((s) => s.track === track)) {
          this.pc.addTrack(track, stream);
        }
      }
    }
  }

  setOpponentSlot(slot) {
    this.opponentSlot = slot === 0 ? 0 : 1;
    if (this.pannerNode) {
      this.pannerNode.pan.value = this.opponentSlot === 0 ? -0.55 : 0.55;
    }
  }

  setRemoteMuted(muted) {
    this.mutedRemote = Boolean(muted);
    if (this.remoteAudio) {
      this.remoteAudio.muted = this.mutedRemote;
    }
    if (this.gainNode) {
      this.gainNode.gain.value = this.mutedRemote ? 0 : 1;
    }
  }

  attachSpatialRemoteStream(stream) {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx && typeof Ctx.prototype.createStereoPanner === 'function') {
        if (!this.spatialCtx) this.spatialCtx = new Ctx();
        if (this.spatialCtx.state === 'suspended') {
          this.spatialCtx.resume().catch(() => {});
        }
        const src = this.spatialCtx.createMediaStreamSource(stream);
        const panner = this.spatialCtx.createStereoPanner();
        panner.pan.value = this.opponentSlot === 0 ? -0.55 : 0.55;
        const gain = this.spatialCtx.createGain();
        gain.gain.value = this.mutedRemote ? 0 : 1;

        src.connect(panner);
        panner.connect(gain);
        gain.connect(this.spatialCtx.destination);
        this.pannerNode = panner;
        this.gainNode = gain;
        return;
      }
    } catch {
      // Fallback to standard <audio>
    }

    if (!this.remoteAudio) {
      this.remoteAudio = new Audio();
      this.remoteAudio.autoplay = true;
    }
    this.remoteAudio.srcObject = stream;
    this.remoteAudio.muted = this.mutedRemote;
    this.remoteAudio.play().catch(() => {});
  }

  ensurePeerConnection() {
    if (this.pc) return this.pc;

    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
    });

    if (this.localStream) {
      for (const track of this.localStream.getAudioTracks()) {
        pc.addTrack(track, this.localStream);
      }
    }

    pc.onicecandidate = (evt) => {
      if (evt.candidate) {
        this.sendSignal({ type: 'candidate', candidate: evt.candidate });
      }
    };

    pc.ontrack = (evt) => {
      if (evt.streams?.[0]) {
        this.attachSpatialRemoteStream(evt.streams[0]);
      }
    };

    this.pc = pc;
    return pc;
  }

  async initiateCall() {
    if (!this.localStream) return;
    try {
      const pc = this.ensurePeerConnection();
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      this.sendSignal({ type: 'offer', sdp: pc.localDescription });
    } catch {
      // Optional voice link failure should never interrupt gameplay
    }
  }

  async handleSignal(signal) {
    if (!signal) return;
    try {
      const pc = this.ensurePeerConnection();
      if (signal.type === 'offer') {
        await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
        for (const c of this.pendingCandidates) {
          await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
        }
        this.pendingCandidates = [];
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this.sendSignal({ type: 'answer', sdp: pc.localDescription });
      } else if (signal.type === 'answer') {
        await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
        for (const c of this.pendingCandidates) {
          await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
        }
        this.pendingCandidates = [];
      } else if (signal.type === 'candidate' && signal.candidate) {
        if (pc.remoteDescription) {
          await pc.addIceCandidate(new RTCIceCandidate(signal.candidate)).catch(() => {});
        } else {
          this.pendingCandidates.push(signal.candidate);
        }
      }
    } catch {
      // Graceful fallback
    }
  }

  resetPeer() {
    if (this.pc) {
      this.pc.close();
      this.pc = null;
    }
    this.pendingCandidates = [];
  }
}
