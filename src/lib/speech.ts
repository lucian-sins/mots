/** Pronunciation in the browser: native recording when there is one, else a French/Spanish voice. */

let current: HTMLAudioElement | null = null;

/** What to say out loud: notes in brackets ("chien (animal)") are not spoken. */
export function spokenText(text: string): string {
  const bare = text.replace(/\s*[([{][^()[\]{}]*[)\]}]/g, "").replace(/\s+/g, " ").trim();
  return bare || text.trim();
}

export function speakText(text: string, lang: "fr" | "es", rate = 0.92): Promise<void> {
  return new Promise((resolve) => {
    try {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return resolve();
      const synth = window.speechSynthesis;
      // Speaking right after cancel() clips the first syllable in Chrome, so
      // give the engine a moment when something was playing or queued.
      const busy = synth.speaking || synth.pending;
      synth.cancel();
      const utterance = new SpeechSynthesisUtterance(spokenText(text));
      utterance.lang = lang === "es" ? "es-ES" : "fr-FR";
      utterance.rate = rate;
      const voice = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang));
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
