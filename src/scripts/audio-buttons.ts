/**
 * Keeps the audio buttons that Astro renders (no hydration, e.g. in the card sheet) honest:
 * each shows whether a tap plays a native recording, the device voice, or nothing. Same rule
 * as the Preact AudioButton (lib/audio-state), run on the buttons in the page and on those
 * that appear later (the sheet fills itself from a <template>), and again when voices load.
 */
import { audioLabel, audioState, type AudioLabels } from "../lib/audio-state";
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
  new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node instanceof HTMLElement) syncAudioButtons(node.matches("[data-audio]") ? (node.parentElement ?? document) : node);
      }
    }
  }).observe(document.body, { childList: true, subtree: true });
}
