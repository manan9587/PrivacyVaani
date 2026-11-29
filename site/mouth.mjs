// mouth.mjs: says a line aloud. A recorded clip is used when one matches the exact wording;
// otherwise the browser's own voice. Clips mean every device sounds the same, with no key.
import { languages } from './pack.mjs';

const WORK_TERMS = {
  gu: { h1: 'એચ વન', opd: 'ઓ પી ડી', tpa: 'ટી પી એ', abha: 'આભા', register: 'રજિસ્ટર', prescription: 'પ્રિસ્ક્રિપ્શન', whatsapp: 'વોટ્સએપ' },
  hi: { h1: 'एच वन', opd: 'ओ पी डी', tpa: 'टी पी ए', abha: 'आभा', register: 'रजिस्टर', prescription: 'प्रिस्क्रिप्शन', whatsapp: 'व्हाट्सऐप' },
  mr: { h1: 'एच वन', opd: 'ओ पी डी', tpa: 'टी पी ए', abha: 'आभा', register: 'रजिस्टर', prescription: 'प्रिस्क्रिप्शन', whatsapp: 'व्हॉट्सॲप' },
  kn: { h1: 'ಎಚ್ ವನ್', opd: 'ಓ ಪಿ ಡಿ', tpa: 'ಟಿ ಪಿ ಎ', abha: 'ಆಭಾ', register: 'ರಿಜಿಸ್ಟರ್', prescription: 'ಪ್ರಿಸ್ಕ್ರಿಪ್ಷನ್', whatsapp: 'ವಾಟ್ಸಾಪ್' }
};

export function createMouth() {
  let ticket = 0;
  let clip;
  let context;
  let clips = {};
  const ready = typeof fetch === 'function'
    ? fetch('audio/manifest.json').then(response => response.ok ? response.json() : {})
      .then(manifest => { clips = manifest; }).catch(() => {})
    : Promise.resolve();

  // Call from a click, so that later sound is allowed to play.
  function unlock() {
    try {
      context ||= new (window.AudioContext || window.webkitAudioContext)();
      context.resume();
      window.speechSynthesis?.getVoices();
    } catch { /* sound is optional: questions are always on screen */ }
  }

  function beep() {
    if (!context) return;
    const tone = context.createOscillator();
    const volume = context.createGain();
    tone.frequency.value = 880;
    volume.gain.value = 0.07;
    tone.connect(volume);
    volume.connect(context.destination);
    tone.start();
    tone.stop(context.currentTime + 0.11);
  }

  function stop() {
    ticket++;
    if (clip) {
      clip.pause();
      clip = undefined;
    }
    window.speechSynthesis?.cancel();
  }

  function playClip(url, mine, onTime) {
    return new Promise(resolve => {
      const audio = new Audio(url);
      clip = audio;
      let watchdog = setTimeout(() => finish(false), 15000);
      // A long clip, such as the instructions, gets as long as it lasts.
      audio.onloadedmetadata = () => {
        if (!Number.isFinite(audio.duration)) return;
        clearTimeout(watchdog);
        watchdog = setTimeout(() => finish(false), audio.duration * 1000 + 10000);
      };
      const finish = played => {
        clearTimeout(watchdog);
        resolve(played);
      };
      audio.onended = () => finish(true);
      audio.onerror = () => finish(false);
      if (onTime) {
        // Every frame while it plays, so that a highlight keeps step with the voice.
        const tick = () => {
          if (mine !== ticket || audio.paused || audio.ended) return;
          onTime(audio.currentTime);
          requestAnimationFrame(tick);
        };
        audio.onplaying = () => requestAnimationFrame(tick);
      }
      // A browser fires "pause" just before "ended", so only a pause caused by stop() counts here.
      audio.onpause = () => mine !== ticket && finish(true);
      audio.play().catch(() => finish(mine !== ticket));
    });
  }

  function speakWithBrowser(text, lang, mine) {
    return new Promise(resolve => {
      if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return resolve(false);
      const words = WORK_TERMS[lang];
      const spoken = words
        ? text.replace(/\b(H1|OPD|TPA|ABHA|register|prescription|WhatsApp)\b/gi, key => words[key.toLowerCase()])
        : text;
      const utterance = new SpeechSynthesisUtterance(spoken);
      utterance.lang = languages[lang].locale;
      const voices = speechSynthesis.getVoices();
      const matching = voices.filter(voice => voice.lang.toLowerCase().split(/[-_]/)[0] === lang);
      utterance.voice = matching.find(voice => voice.localService) ?? matching[0] ?? null;
      if (!utterance.voice && voices.length) return resolve(false);
      utterance.rate = 0.95;
      const watchdog = setTimeout(() => finish(false), 14000);
      const finish = played => {
        clearTimeout(watchdog);
        resolve(played);
      };
      utterance.onend = () => finish(true);
      utterance.onerror = () => finish(mine !== ticket);
      speechSynthesis.speak(utterance);
    });
  }

  // The browser's own voice can cut off a very long line, so it is given a sentence at a time.
  async function speakInParts(text, lang, mine) {
    for (const part of text.split(/(?<=[.?!।])\s+/)) {
      if (mine !== ticket) break;
      if (!await speakWithBrowser(part, lang, mine)) return false;
    }
    return true;
  }

  // lines: [{key, text, lang, onTime}]. Resolves false if any line could not be heard.
  async function say(lines) {
    stop();
    const mine = ticket;
    await ready;
    let allPlayed = true;
    for (const { key, text, lang, onTime } of lines) {
      if (mine !== ticket) break;
      let played = false;
      if (clips[lang]?.[key] === text) played = await playClip(`audio/${lang}/${key}.mp3`, mine, onTime);
      if (!played && mine === ticket) played = await speakInParts(text, lang, mine);
      allPlayed &&= played;
    }
    return allPlayed;
  }

  return { say, stop, unlock, beep };
}
