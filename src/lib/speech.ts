/** Pronunciation in the browser: native recording when there is one, else a French/Spanish voice. */

let current: HTMLAudioElement | null = null;

export function speakText(text: string, lang: "fr" | "es", rate = 0.92): Promise<void> {
  return new Promise((resolve) => {
    try {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return resolve();
      const synth = window.speechSynthesis;
      synth.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang === "es" ? "es-ES" : "fr-FR";
      utterance.rate = rate;
      const voice = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang));
      if (voice) utterance.voice = voice;
      utterance.onend = () => resolve();
      utterance.onerror = () => resolve();
      synth.speak(utterance);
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
