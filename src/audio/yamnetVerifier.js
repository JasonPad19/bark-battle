const CANINE_LABELS = new Set([
  'Dog',
  'Bark',
  'Yip',
  'Howl',
  'Bow-wow',
  'Growling',
  'Whimper (dog)'
]);

const NON_BARK_PENALTY_LABELS = new Set([
  'Speech',
  'Conversation',
  'Narration, monologue',
  'Singing',
  'Music',
  'Wind',
  'Applause',
  'Laughter'
]);

/**
 * Optional non-blocking on-device MediaPipe YAMNet verifier.
 * Loads asynchronously in browser environments; silently stays inactive in Node/offline tests.
 */
export class YamnetVerifier {
  constructor() {
    this.classifier = null;
    this.status = 'idle'; // 'idle' | 'loading' | 'ready' | 'unavailable'
    this.dogScore = 0;
    this.speechScore = 0;
    this.topLabel = '';
    this.lastClassifiedAt = 0;
    this.ringBuffer = null;
    this.ringWritePos = 0;
    this.scriptNode = null;
  }

  async init(audioCtx, sourceNode) {
    if (this.status === 'ready' || this.status === 'loading') return;
    if (typeof window === 'undefined' || !audioCtx || !sourceNode) {
      this.status = 'unavailable';
      return;
    }

    this.status = 'loading';
    try {
      const { AudioClassifier, FilesetResolver } = await import('@mediapipe/tasks-audio');
      const wasmUrl = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-audio@1.2.3/wasm';
      const modelUrl =
        'https://storage.googleapis.com/mediapipe-models/audio_classifier/yamnet/float32/1/yamnet.tflite';

      const audioFiles = await FilesetResolver.forAudioTasks(wasmUrl);
      this.classifier = await AudioClassifier.createFromOptions(audioFiles, {
        baseOptions: { modelAssetPath: modelUrl },
        maxResults: 12,
        scoreThreshold: 0.03
      });

      const bufLen = Math.floor(audioCtx.sampleRate * 1.0);
      this.ringBuffer = new Float32Array(bufLen);
      this.ringWritePos = 0;

      // Capture mono PCM chunks cleanly into rolling 1-second ring buffer
      const processor = audioCtx.createScriptProcessor(2048, 1, 1);
      const silentGain = audioCtx.createGain();
      silentGain.gain.value = 0;

      processor.onaudioprocess = (evt) => {
        const input = evt.inputBuffer.getChannelData(0);
        const len = this.ringBuffer.length;
        for (let i = 0; i < input.length; i++) {
          this.ringBuffer[this.ringWritePos] = input[i];
          this.ringWritePos = (this.ringWritePos + 1) % len;
        }
      };

      sourceNode.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(audioCtx.destination);
      this.scriptNode = processor;
      this.status = 'ready';
    } catch {
      this.status = 'unavailable';
      this.classifier = null;
    }
  }

  maybeClassify(sampleRate, nowMs = performance.now()) {
    if (this.status !== 'ready' || !this.classifier || !this.ringBuffer) return null;
    if (nowMs - this.lastClassifiedAt < 420) return null;
    this.lastClassifiedAt = nowMs;

    try {
      // Unroll ring buffer into chronological order
      const len = this.ringBuffer.length;
      const ordered = new Float32Array(len);
      const tailLen = len - this.ringWritePos;
      ordered.set(this.ringBuffer.subarray(this.ringWritePos), 0);
      ordered.set(this.ringBuffer.subarray(0, this.ringWritePos), tailLen);

      const results = this.classifier.classify(ordered, sampleRate);
      const cats = results?.[0]?.classifications?.[0]?.categories || [];

      let maxDog = 0;
      let maxPenalty = 0;
      let topLabel = '';

      for (const c of cats) {
        if (!topLabel) topLabel = c.categoryName;
        if (CANINE_LABELS.has(c.categoryName)) {
          maxDog = Math.max(maxDog, c.score);
        } else if (NON_BARK_PENALTY_LABELS.has(c.categoryName)) {
          maxPenalty = Math.max(maxPenalty, c.score);
        }
      }

      this.dogScore = maxDog;
      this.speechScore = maxPenalty;
      this.topLabel = topLabel;
      return { dogScore: maxDog, speechScore: maxPenalty, topLabel };
    } catch {
      return null;
    }
  }

  getAdjustment() {
    if (this.status !== 'ready') return null;
    return {
      dogScore: this.dogScore,
      speechScore: this.speechScore,
      topLabel: this.topLabel
    };
  }

  destroy() {
    if (this.scriptNode) {
      this.scriptNode.disconnect();
      this.scriptNode = null;
    }
    this.classifier?.close?.();
    this.classifier = null;
    this.status = 'idle';
  }
}
