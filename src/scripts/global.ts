import { installSounds } from "../lib/sfx";
import { isLang } from "../lib/lang";
import { NO_VOICE_EVENT, notifyNoVoice, play, type SpeechLang, stopSpeaking } from "../lib/speech";
import { catchInstallPrompt } from "../lib/install";
import { keepPush } from "../lib/push-device";
import { startAudioButtons } from "./audio-buttons";
import { installMotsGlobal, toast } from "../components/ui/toast";
import "./press";
import "./keyboard";
import "./problems";

// Remember the browser's time zone so streaks and "today" follow local days.
try {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const current = document.cookie
    .split("; ")
    .find((part) => part.startsWith("tz="))
    ?.slice(3);
  if (tz && current !== encodeURIComponent(tz)) {
    document.cookie = `tz=${encodeURIComponent(tz)}; path=/; max-age=31536000; samesite=lax`;
  }
} catch {
  // best-effort
}

// The browser's offer to install the app comes once: kept for the "Instalar Mots" buttons.
catchInstallPrompt();

// The sound output opens at the first tap and stays open while the app moves between its pages.
installSounds();

// `window.mots.toast(message, { actionLabel, onAction, timeoutMs })` for plain Astro scripts.
installMotsGlobal();

// No voice for a language on this device: say so once, without blocking anything.
window.addEventListener(NO_VOICE_EVENT, (event) => {
  const lang = (event as CustomEvent<{ lang?: SpeechLang }>).detail?.lang;
  const { noVoiceFr, noVoiceEs, noVoiceEn, noVoicePt } = document.body.dataset;
  const message = { fr: noVoiceFr, es: noVoiceEs, en: noVoiceEn, pt: noVoicePt }[lang ?? "fr"];
  if (!message) return;
  // Same behaviour as before (one at a time, 8 s, click to dismiss), now the shared snackbar.
  toast(message, { timeoutMs: 8000 });
});

// Audio buttons: <button data-audio data-src="…" data-text="…" data-lang="fr" data-kind="sentence">
document.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement | null)?.closest<HTMLElement>("[data-audio]");
  if (!button) return;
  event.preventDefault();
  const lang: SpeechLang = isLang(button.dataset.lang) ? button.dataset.lang : "fr";
  // Nothing to play and no voice: say why (every time) instead of silently doing nothing.
  if (button.dataset.audioState === "none") return notifyNoVoice(lang);
  const kind = button.dataset.kind === "sentence" ? "sentence" : "word";
  // The button lights up while the word is heard, not while it is being fetched.
  const onStart = () => button.classList.add("is-playing");
  void play(button.dataset.src ?? "", button.dataset.text ?? "", lang, kind, { onStart }).finally(() =>
    button.classList.remove("is-playing"),
  );
});

// It is not heard over the next page: a slow recording can come long after the tap.
document.addEventListener("astro:before-swap", () => stopSpeaking());

startAudioButtons();

// "Another sentence (AI)": <button data-new-example="cardId" data-loading="…">
document.addEventListener("click", async (event) => {
  const button = (event.target as HTMLElement | null)?.closest<HTMLButtonElement>("[data-new-example]");
  if (!button) return;
  event.preventDefault();
  const label = button.textContent;
  const id = button.dataset.newExample ?? "";
  button.disabled = true;
  button.textContent = button.dataset.loading ?? "…";
  try {
    const response = await fetch(`/api/cards/${id}/example`, { method: "POST" });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      // Show why, and let the person try again (the button used to stay disabled for good).
      button.textContent = data.error ?? label;
      button.disabled = false;
      setTimeout(() => {
        if (button.isConnected) button.textContent = label;
      }, 4000);
      return;
    }
    // The card on screen shows its new sentence (scripts/card-sheet.ts); the button ends as it began.
    const done = () => {
      button.textContent = label;
      button.disabled = false;
    };
    window.dispatchEvent(new CustomEvent("mots:card-changed", { detail: { id, done } }));
  } catch {
    button.textContent = label;
    button.disabled = false;
  }
});

// Service worker for the installable, offline-friendly app (Fase 5).
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  // Tell the worker whose account this page shows: it keeps offline data per account, wipes it when
  // another account signs in, and sends the answers that were saved while offline for this account.
  const uid = document.body.dataset.uid;
  if (uid) {
    const flush = () => navigator.serviceWorker.controller?.postMessage("flush");
    window.addEventListener("online", flush);
    navigator.serviceWorker.ready
      .then((registration) => registration.active?.postMessage({ type: "user", id: uid }))
      .catch(() => undefined);
  }
  void keepPush();
}

// Logout, and deleting the account: before the form is sent, the worker sends what it still can, then wipes this device's
// cached pages, study data, audio and queued answers. The server also sends Clear-Site-Data, but
// not every browser honours it. Never blocks the logout for more than a few seconds.
document.addEventListener("submit", (event) => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement) || !["/logout", "/api/account/delete"].includes(form.getAttribute("action") ?? "")) return;
  if (!("serviceWorker" in navigator)) return;
  event.preventDefault();
  const wipe = navigator.serviceWorker.getRegistration().then(
    (registration) =>
      new Promise<void>((resolve) => {
        const worker = registration?.active;
        if (!worker) return resolve();
        const channel = new MessageChannel();
        channel.port1.onmessage = () => resolve();
        worker.postMessage({ type: "logout" }, [channel.port2]);
      }),
  );
  void Promise.race([wipe.catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 4500))]).finally(() => form.submit());
});
