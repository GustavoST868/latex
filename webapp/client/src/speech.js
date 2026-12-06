import { api, json } from './api.js';

// Reads text aloud with Google's voices, in the language the user picks. The server turns
// the LaTeX into prose and splits it into the short pieces Google reads; they play one
// after the other, the next one downloading while the current one plays.

// The reading in progress, if any (one at a time)
let current = null;

function preload(url) {
  const audio = new Audio();
  audio.preload = 'auto';
  audio.src = url;
  return audio;
}

// Resolves when the audio ends or the reading is stopped
function play(audio, reading) {
  return new Promise((resolve, reject) => {
    reading.audio = audio;
    reading.finish = resolve;
    audio.onended = resolve;
    audio.onerror = () => reject(new Error('O Google não devolveu o áudio do trecho'));
    audio.play().catch(err => (reading.stopped ? resolve() : reject(err)));
  });
}

export function stopSpeaking() {
  const reading = current;
  if (!reading) return;
  current = null;
  reading.stopped = true;
  reading.audio?.pause();
  reading.finish?.();
}

/**
 * Reads `text` (LaTeX) aloud with the voice of `lang` ('pt-BR' or 'en').
 * Resolves when the reading ends or is stopped (true if it went to the end).
 */
export async function speak(text, lang) {
  stopSpeaking();
  const reading = { stopped: false, audio: null, finish: null };
  current = reading;
  try {
    const { chunks } = await api('/api/tts', json('POST', { text, lang }));
    const urls = chunks.map(q => `/api/tts/audio?${new URLSearchParams({ tl: lang, q })}`);
    let next = urls.length && !reading.stopped ? preload(urls[0]) : null;
    for (let i = 0; i < urls.length && !reading.stopped; i++) {
      const audio = next;
      next = i + 1 < urls.length ? preload(urls[i + 1]) : null;
      await play(audio, reading);
    }
    return !reading.stopped;
  } finally {
    if (current === reading) current = null;
  }
}
