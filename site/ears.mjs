// ears.mjs: one way to listen for one answer, whichever speech service is available.
// "server"  records in any modern browser and has our server transcribe the clip.
// "browser" uses the browser's own speech recognition.
// Nothing is sent anywhere unless speech is actually heard.
import { hasDone } from './voice.mjs';

const Recognition = typeof window === 'undefined' ? undefined :
  window.SpeechRecognition || window.webkitSpeechRecognition;

export const browserCanListen = () => Boolean(Recognition);

// Short answers close quickly. Someone telling it as a story pauses for breath, so after a long stretch of
// speech the app waits longer before deciding they have finished.
const LONG_TALK = 8000;
const SILENCE_AFTER_SPEECH = 1600;
const SILENCE_AFTER_LONG_TALK = 3000;
const LONGEST_ANSWER = 60000;

// Says whether the microphone is clearly louder than the room's own noise.
function speechDetector(analyser) {
  const samples = new Float32Array(analyser.fftSize);
  let floor = 0.012;
  return learnRoom => {
    analyser.getFloatTimeDomainData(samples);
    let sum = 0;
    for (const value of samples) sum += value * value;
    const level = Math.sqrt(sum / samples.length);
    if (learnRoom) floor = Math.min(floor * 1.02 + 0.0001, Math.max(level, 0.004));
    return level > Math.max(0.018, floor * 2.6);
  };
}

// For Wispr Flow and keyboard mode: only reports "someone is talking now". Nothing is recorded or sent.
export async function openVoiceWatch() {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
  });
  const context = new (window.AudioContext || window.webkitAudioContext)();
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  context.createMediaStreamSource(stream).connect(analyser);
  let meter;
  const stop = () => clearInterval(meter);
  return {
    start(onVoice) {
      stop();
      context.resume().catch(() => {});
      const isLoud = speechDetector(analyser);
      let loudFrames = 0;
      let heard = false;
      meter = setInterval(() => {
        loudFrames = isLoud(!heard) ? loudFrames + 1 : 0;
        if (loudFrames < 2) return;
        heard = true;
        onVoice();
      }, 80);
    },
    stop,
    close() {
      stop();
      stream.getTracks().forEach(track => track.stop());
      context.close().catch(() => {});
    }
  };
}

export function createEars() {
  let mode = 'none';
  let stream;
  let context;
  let analyser;
  let active = null; // the one listen that is running
  let releases = 0;  // a microphone allowed after release() must not be left open

  // Resolves true once the microphone is ready, false if it was released while the browser was still asking.
  async function prepare(nextMode) {
    mode = nextMode;
    if (mode === 'none') throw new Error('This browser cannot listen.');
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('The microphone needs http://localhost or an https address.');
    }
    const asked = releases;
    const granted = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
    });
    if (asked !== releases || mode === 'browser') { // the recogniser opens its own
      granted.getTracks().forEach(track => track.stop());
      return asked === releases;
    }
    stream = granted;
    context = new (window.AudioContext || window.webkitAudioContext)();
    analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    context.createMediaStreamSource(stream).connect(analyser);
    return true;
  }

  function release() {
    releases++;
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
      const isLoud = speechDetector(analyser);
      const request = new AbortController();
      const started = performance.now();
      let loudFrames = 0;
      let heard = false;
      let heardAt = started;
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
        const now = performance.now();
        const loud = isLoud(!heard);
        loudFrames = loud ? loudFrames + 1 : 0;
        if (loud) lastLoud = now;
        if (!heard && loudFrames >= 2) {
          heard = true;
          heardAt = now;
          onSpeech?.();
        }
        const patience = lastLoud - heardAt > LONG_TALK ? SILENCE_AFTER_LONG_TALK : SILENCE_AFTER_SPEECH;
        const silentTooLong = heard ? now - lastLoud > patience : now - started > maxWait;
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
      let heardAt = 0;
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
        // Talking has started but no words yet: count the wait from here, not from the beep.
        recognition.onspeechstart = () => {
          if (closed || heard) return;
          clearTimeout(waitTimer);
          waitTimer = setTimeout(done, maxWait);
        };
        recognition.onresult = event => {
          // The recogniser sends blank results; they are not speech and must not end the answer.
          const results = [...event.results].slice(event.resultIndex);
          if (closed || !results.some(result => result[0].transcript.trim())) return;
          if (!heard) {
            heard = true;
            heardAt = performance.now();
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
          const patience = performance.now() - heardAt > LONG_TALK ? 3500 : 2000;
          closeTimer = setTimeout(done, hasDone(heardSoFar()) ? 350 : patience);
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
