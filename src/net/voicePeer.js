export class VoicePeer {
  constructor(sendSignalFn) {
    this.sendSignal = sendSignalFn;
    this.pc = null;
    this.localStream = null;
    this.remoteAudio = null;
    this.mutedRemote = false;
    this.pendingCandidates = [];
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

  setRemoteMuted(muted) {
    this.mutedRemote = Boolean(muted);
    if (this.remoteAudio) {
      this.remoteAudio.muted = this.mutedRemote;
    }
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
      if (!this.remoteAudio) {
        this.remoteAudio = new Audio();
        this.remoteAudio.autoplay = true;
      }
      this.remoteAudio.srcObject = evt.streams[0];
      this.remoteAudio.muted = this.mutedRemote;
      this.remoteAudio.play().catch(() => {});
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
      // Graceful fallback to telemetry-only mode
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
