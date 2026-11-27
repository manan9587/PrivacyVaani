// ears.mjs: one way to listen for one answer, whichever speech service is available.
// "server"  records in any modern browser and has our server transcribe the clip.
// "browser" uses the browser's own speech recognition.
// Nothing is sent anywhere unless speech is actually heard.
import { hasDone } from './voice.mjs';

const Recognition = typeof window === 'undefined' ? undefined :
  window.SpeechRecognition || window.webkitSpeechRecognition;

export const browserCanListen = () => Boolean(Recognition);

const SILENCE_AFTER_SPEECH = 1600;
const LONGEST_ANSWER = 25000;

export function createEars() {
  let mode = 'none';
  let stream;
  let context;
  let analyser;
  let active = null; // the one listen that is running

  async function prepare(nextMode) {
    mode = nextMode;
    if (mode === 'none') throw new Error('This browser cannot listen.');
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('The microphone needs http://localhost or an https address.');
    }
    const granted = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
    });
    if (mode === 'browser') {
      granted.getTracks().forEach(track => track.stop()); // the recogniser opens its own
      return;
    }
    stream = granted;
    context = new (window.AudioContext || window.webkitAudioContext)();
    analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    context.createMediaStreamSource(stream).connect(analyser);
  }

  function release() {
    cancel();
    stream?.getTracks().forEach(track => track.stop());
    context?.close().catch(() => {});
    stream = context = analyser = undefined;
  }

  function cancel() {
    active?.cancel();
    active = null;
  }

  // Resolves with {text}, {text: ''} for silence, {error} or {cancelled: true}. Never rejects.
  function listen(options) {
    cancel();
    return mode === 'server' ? listenByRecording(options) : listenInBrowser(options);
  }

  function listenByRecording({ locale, maxWait = 9000, onSpeech, onWorking }) {
    return new Promise(resolve => {
      if (!stream) return resolve({ error: 'The microphone is not open.' });
      context.resume().catch(() => {});
      const type = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4']
        .find(candidate => MediaRecorder.isTypeSupported(candidate));
      const recorder = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : undefined);
      const chunks = [];
      const samples = new Float32Array(analyser.fftSize);
      const request = new AbortController();
      const started = performance.now();
      let floor = 0.012;
      let loudFrames = 0;
      let heard = false;
      let lastLoud = started;
      let cancelled = false;
      let meter;

      const finish = result => {
        clearInterval(meter);
        if (active === session) active = null;
        resolve(result);
      };
      const stop = () => {
        clearInterval(meter);
        if (recorder.state !== 'inactive') recorder.stop();
      };
      const session = {
        cancel() {
          cancelled = true;
          request.abort();
          stop();
          finish({ cancelled: true });
        }
      };
      active = session;

      recorder.ondataavailable = event => event.data.size && chunks.push(event.data);
      recorder.onstop = async () => {
        if (cancelled) return;
        if (!heard) return finish({ text: '' });
        onWorking?.();
        const clip = new Blob(chunks, { type: recorder.mimeType || type || 'audio/webm' });
        try {
          const response = await fetch('api/stt?lang=' + encodeURIComponent(locale), {
            method: 'POST', headers: { 'Content-Type': clip.type }, body: clip, signal: request.signal
          });
          const reply = await response.json().catch(() => ({}));
          if (!response.ok) return finish({ error: reply.error || 'Speech service error.' });
          finish({ text: (reply.text || '').trim() });
        } catch {
          if (!cancelled) finish({ error: 'Could not reach the speech service.' });
        }
      };

      meter = setInterval(() => {
        analyser.getFloatTimeDomainData(samples);
        let sum = 0;
        for (const value of samples) sum += value * value;
        const level = Math.sqrt(sum / samples.length);
        const now = performance.now();
        // Track the room's own noise, then call anything clearly louder than it speech.
        if (!heard) floor = Math.min(floor * 1.02 + 0.0001, Math.max(level, 0.004));
        const loud = level > Math.max(0.018, floor * 2.6);
        loudFrames = loud ? loudFrames + 1 : 0;
        if (loud) lastLoud = now;
        if (!heard && loudFrames >= 2) {
          heard = true;
          onSpeech?.();
        }
        const silentTooLong = heard ? now - lastLoud > SILENCE_AFTER_SPEECH : now - started > maxWait;
        if (silentTooLong || now - started > LONGEST_ANSWER) stop();
      }, 80);

      recorder.start();
    });
  }

  function listenInBrowser({ locale, maxWait = 9000, onSpeech, onWorking }) {
    return new Promise(resolve => {
      if (!Recognition) return resolve({ error: 'This browser cannot listen.' });
      const parts = [];
      let interim = '';
      let recognition;
      let closed = false;
      let heard = false;
      let waitTimer;
      let closeTimer;

      const finish = result => {
        if (closed) return;
        closed = true;
        clearTimeout(waitTimer);
        clearTimeout(closeTimer);
        clearTimeout(hardStop);
        if (active === session) active = null;
        recognition?.abort();
        resolve(result);
      };
      // Words not yet marked final when the pause ends are kept, not thrown away.
      const heardSoFar = () => [...parts, interim].join(' ').replace(/\s+/g, ' ').trim();
      const done = () => finish({ text: heardSoFar() });
      const session = { cancel: () => finish({ cancelled: true }) };
      active = session;
      const hardStop = setTimeout(done, LONGEST_ANSWER);
      waitTimer = setTimeout(done, maxWait);

      const open = () => {
        recognition = new Recognition();
        recognition.lang = locale;
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.onresult = event => {
          // The recogniser sends blank results; they are not speech and must not end the answer.
          const results = [...event.results].slice(event.resultIndex);
          if (closed || !results.some(result => result[0].transcript.trim())) return;
          if (!heard) {
            heard = true;
            onSpeech?.();
          }
          clearTimeout(waitTimer);
          clearTimeout(closeTimer);
          interim = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const text = event.results[i][0].transcript.trim();
            if (!event.results[i].isFinal) interim += ' ' + text;
            else if (text) parts.push(text);
          }
          onWorking?.(heardSoFar());
          // A pause splits one answer into pieces: wait for quiet before closing it.
          closeTimer = setTimeout(done, hasDone(heardSoFar()) ? 350 : 2000);
        };
        recognition.onerror = event => {
          if (event.error === 'no-speech' || event.error === 'aborted') return;
          const messages = {
            'not-allowed': 'Microphone permission was refused.',
            'service-not-allowed': 'This browser does not allow speech recognition here.',
            network: 'The browser speech service needs internet.',
            'audio-capture': 'No microphone was found.',
            'language-not-supported': 'This browser cannot recognise this language.'
          };
          finish({ error: messages[event.error] || 'Browser dictation stopped.' });
        };
        recognition.onend = () => {
          if (interim.trim()) { parts.push(interim.trim()); interim = ''; } // a restart would lose them
          if (!closed) {
            try { open(); } catch { done(); }
          }
        };
        recognition.start();
      };

      try {
        open();
      } catch {
        finish({ error: 'Browser dictation could not start.' });
      }
    });
  }

  return { prepare, listen, cancel, release, get mode() { return mode; } };
}
