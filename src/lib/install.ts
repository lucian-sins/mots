/**
 * Installing the app. Chrome, Edge and the like hand the page an event that opens their own install
 * window; it comes once, soon after the page loads, so global.ts keeps it here for whoever asks later.
 * Safari on iPhone and iPad, and Firefox on Android, can only be explained.
 */

export type InstallWay = "prompt" | "ios" | "menu" | "none";

interface InstallEvent extends Event {
  prompt(): Promise<unknown>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/** A cookie and not localStorage: signing out empties the storage, and a closed card must stay closed. */
export const CARD_COOKIE = "install_card";

let saved: InstallEvent | null = null;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

export function installWay(device: { userAgent: string; touchPoints: number; standalone: boolean; canPrompt: boolean }): InstallWay {
  const { userAgent: ua } = device;
  if (device.standalone) return "none";
  if (device.canPrompt) return "prompt";
  // An iPad says it is a Mac; no Mac has a touch screen.
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && device.touchPoints > 1)) return "ios";
  // No event in the other Android browsers means that it is installed already, or cannot be.
  if (/Android/.test(ua) && /Firefox\//.test(ua)) return "menu";
  return "none";
}

export const currentWay = (): InstallWay =>
  installWay({
    userAgent: navigator.userAgent,
    touchPoints: navigator.maxTouchPoints,
    standalone: matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true,
    canPrompt: saved !== null,
  });

/** Called once per document. Only the signed-in app has a button of its own: elsewhere the browser may suggest it. */
export function catchInstallPrompt(): void {
  window.addEventListener("beforeinstallprompt", (event) => {
    if (document.body.dataset.uid) event.preventDefault();
    saved = event as InstallEvent;
    changed();
  });
  window.addEventListener("appinstalled", () => {
    saved = null;
    changed();
  });
}

export function onInstallChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Open the browser's window. The event works once; the browser sends another if the person says no. */
export async function askInstall(): Promise<boolean> {
  const event = saved;
  if (!event) return false;
  saved = null;
  try {
    await event.prompt();
    return (await event.userChoice).outcome === "accepted";
  } catch {
    return false;
  } finally {
    changed();
  }
}

export const cardClosed = (): boolean => document.cookie.split("; ").includes(`${CARD_COOKIE}=off`);

export function closeCard(): void {
  document.cookie = `${CARD_COOKIE}=off; path=/; max-age=31536000; samesite=lax`;
}
