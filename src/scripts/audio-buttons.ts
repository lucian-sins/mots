/**
 * Keeps the audio buttons that Astro renders (no hydration, e.g. in the card sheet) honest:
 * each shows whether a tap plays a native recording, the device voice, or nothing. Same rule
 * as the Preact AudioButton (lib/audio-state), run on the buttons in the page and on those
 * that appear later (the sheet fills itself from a <template>), and again when voices load.
 */
import { audioLabel, audioState, type AudioLabels } from "../lib/audio-state";
import { outermost } from "../lib/dom-batch";
import { hasVoice, onVoicesChange } from "../lib/speech";
import { ICON_PATHS } from "../components/ui/icons";
import { AUDIO_ICON } from "../components/AudioButton";

function labels(): AudioLabels {
  const d = document.body.dataset;
  return { recording: d.audioRecording ?? "", device: d.audioDevice ?? "", none: d.audioNone ?? "" };
}

export function syncAudioButtons(root: ParentNode = document): void {
  const names = labels();
  for (const button of root.querySelectorAll<HTMLElement>("[data-audio]")) {
    const rawLang = button.dataset.lang;
    const lang = rawLang === "en" ? "en" : rawLang === "es" ? "es" : "fr";
    const kind = button.dataset.kind === "sentence" ? "sentence" : "word";
    const state = audioState({ src: button.dataset.src ?? "", text: button.dataset.text ?? "", lang, kind, hasVoice: hasVoice(lang) });
    if (button.dataset.audioState === state && button.classList.contains(`is-${state}`)) continue;
    button.dataset.audioState = state;
    button.classList.remove("is-recording", "is-device", "is-none");
    button.classList.add(`is-${state}`);
    // Icon-only buttons say it in their label; buttons with text keep the text and gain the tooltip.
    const word = button.dataset.word ?? "";
    button.title = audioLabel(state, names);
    if (names.recording) button.setAttribute("aria-label", audioLabel(state, names, word));
    button.querySelector("svg path")?.setAttribute("d", ICON_PATHS[AUDIO_ICON[state]]);
  }
}

export function startAudioButtons(): void {
  syncAudioButtons();
  onVoicesChange(() => syncAudioButtons());
  // Added nodes are collected and scanned once per frame, outermost first: a page that renders
  // thousands of cards adds thousands of nodes, and scanning each on its own is quadratic work.
  const pending = new Set<HTMLElement>();
  let scheduled = false;
  const flush = () => {
    scheduled = false;
    const nodes = outermost(pending).filter((node) => node.isConnected);
    pending.clear();
    for (const node of nodes) syncAudioButtons(node.matches("[data-audio]") ? (node.parentElement ?? document) : node);
  };
  new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) if (node instanceof HTMLElement) pending.add(node);
    }
    if (pending.size > 0 && !scheduled) {
      scheduled = true;
      requestAnimationFrame(flush);
    }
    // (<html>, not <body>: moving to another page of the app replaces the body.)
  }).observe(document.documentElement, { childList: true, subtree: true });
}
