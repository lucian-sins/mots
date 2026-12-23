import { useEffect, useState } from "preact/hooks";
import { audioLabel, audioState, type AudioLabels, type AudioState } from "../lib/audio-state";
import { hasVoice, notifyNoVoice, onVoicesChange, play as speechPlay } from "../lib/speech";
import type { SpeechLang } from "../lib/spoken";
import { Icon, type IconName } from "./ui/icons";

export const AUDIO_ICON: Record<AudioState, IconName> = {
  recording: "volume",
  device: "volume-device",
  none: "volume-off",
};

/** The labels the layout puts on <body> (data-audio-*), for places that were not handed any. */
export function bodyAudioLabels(): AudioLabels {
  const d = typeof document === "undefined" ? undefined : document.body?.dataset;
  return { recording: d?.audioRecording ?? "", device: d?.audioDevice ?? "", none: d?.audioNone ?? "" };
}

/** Does a voice exist for `lang` here? Follows the browser's voice list as it loads. */
export function useHasVoice(lang: SpeechLang): boolean {
  const [has, setHas] = useState(() => typeof window !== "undefined" && hasVoice(lang));
  useEffect(() => {
    const update = () => setHas(hasVoice(lang));
    update();
    return onVoicesChange(update);
  }, [lang]);
  return has;
}

interface Props {
  /** The card's recording URL ("" when it has none). */
  src?: string;
  /** What is spoken without a recording. */
  text: string;
  lang: SpeechLang;
  kind?: "word" | "sentence";
  labels?: AudioLabels;
  /** Added to the label: "Grabación nativa: chat". */
  word?: string;
  size?: number;
  /** The button's own class (default: the round icon button). */
  base?: string;
  class?: string;
  /** Plays through the page-wide click handler (global.ts) instead of onClick. */
  delegated?: boolean;
  /** Replaces speech.play, e.g. to keep game sounds quiet while speaking. */
  play?: typeof speechPlay;
  /** The word is being said by something else (a card that says it by itself): light up as well. */
  active?: boolean;
  /** Text next to the icon. */
  children?: preact.ComponentChildren;
}

/**
 * The one audio button: its icon says what a tap will do (native recording, device voice,
 * or nothing, in which case the tap explains it). Astro pages render it without hydration;
 * scripts/audio-buttons.ts then keeps those copies in step.
 */
export default function AudioButton({ src = "", text, lang, kind = "word", labels, word, size = 20, base = "audio-btn", class: extra = "", delegated = false, play = speechPlay, active = false, children }: Props) {
  const voice = useHasVoice(lang);
  const [playing, setPlaying] = useState(false);
  const state = audioState({ src, text, lang, kind, hasVoice: voice });
  const names = labels ?? bodyAudioLabels();
  const label = audioLabel(state, names, word);
  const common = {
    class: `${base} is-${state} ${extra} ${playing || active ? "is-playing" : ""}`.replace(/\s+/g, " ").trim(),
    "data-audio-state": state,
    title: audioLabel(state, names),
    "aria-label": label,
  };
  const body = (
    <>
      <Icon name={AUDIO_ICON[state]} size={size} />
      {children}
    </>
  );
  if (delegated) {
    return (
      <button type="button" data-audio data-src={src} data-text={text} data-lang={lang} data-kind={kind} {...common}>
        {body}
      </button>
    );
  }
  return (
    <button
      type="button"
      {...common}
      onClick={() => {
        if (state === "none") return notifyNoVoice(lang);
        // The button lights up while the word is heard, not while it is being fetched.
        void play(src, text, lang, kind, { onStart: () => setPlaying(true) }).finally(() => setPlaying(false));
      }}
    >
      {body}
    </button>
  );
}
