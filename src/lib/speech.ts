/** Pronunciation in the browser: native recording when there is one, else a French/Spanish voice. */

let current: HTMLAudioElement | null = null;

/** What to say out loud: notes in brackets ("chien (animal)") are not spoken. */
export function spokenText(text: string): string {
  const bare = text.replace(/\s*[([{][^()[\]{}]*[)\]}]/g, "").replace(/\s+/g, " ").trim();
  return bare || text.trim();
}

/**
 * The browser loads its voices asynchronously: the first getVoices() call is
 * often empty, and without an explicit voice many devices read French with
 * their default (e.g. Spanish) voice. Wait briefly for the list.
 */
function loadVoices(synth: SpeechSynthesis): Promise<SpeechSynthesisVoice[]> {
  const now = synth.getVoices();
  if (now.length) return Promise.resolve(now);
  return new Promise((resolve) => {
    const done = () => resolve(synth.getVoices());
    synth.addEventListener("voiceschanged", done, { once: true });
    setTimeout(done, 1500);
  });
}

/** Best voice for a language: exact region first (fr-FR / es-ES), local before network. */
export function pickVoice<V extends { lang: string; localService?: boolean }>(voices: V[], lang: "fr" | "es"): V | undefined {
  const norm = (v: V) => v.lang.toLowerCase().replace("_", "-");
  const exact = lang === "es" ? "es-es" : "fr-fr";
  const ranked = voices
    .filter((v) => norm(v) === lang || norm(v).startsWith(`${lang}-`))
    .sort((a, b) => Number(norm(b) === exact) - Number(norm(a) === exact) || Number(!!b.localService) - Number(!!a.localService));
  return ranked[0];
}

export function speakText(text: string, lang: "fr" | "es", rate = 0.92): Promise<void> {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return Promise.resolve();
  return loadVoices(window.speechSynthesis).then((voices) => speakWith(voices, text, lang, rate));
}

function speakWith(voices: SpeechSynthesisVoice[], text: string, lang: "fr" | "es", rate: number): Promise<void> {
  return new Promise((resolve) => {
    try {
      const synth = window.speechSynthesis;
      // Speaking right after cancel() clips the first syllable in Chrome, so
      // give the engine a moment when something was playing or queued.
      const busy = synth.speaking || synth.pending;
      synth.cancel();
      const utterance = new SpeechSynthesisUtterance(spokenText(text));
      utterance.lang = lang === "es" ? "es-ES" : "fr-FR";
      utterance.rate = rate;
      const voice = pickVoice(voices, lang);
      if (voice) utterance.voice = voice;
      utterance.onend = () => resolve();
      utterance.onerror = () => resolve();
      if (busy) setTimeout(() => synth.speak(utterance), 150);
      else synth.speak(utterance);
    } catch {
      resolve();
    }
  });
}

/** Play a recording; falls back to speech synthesis if it cannot load. */
export function play(src: string, fallbackText: string, lang: "fr" | "es"): Promise<void> {
  if (!src) return speakText(fallbackText, lang);
  return new Promise((resolve) => {
    try {
      current?.pause();
      const audio = new Audio(src);
      current = audio;
      audio.onended = () => resolve();
      audio.onerror = () => void speakText(fallbackText, lang).then(resolve);
      void audio.play().catch(() => void speakText(fallbackText, lang).then(resolve));
    } catch {
      void speakText(fallbackText, lang).then(resolve);
    }
  });
}
