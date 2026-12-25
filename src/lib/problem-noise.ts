/**
 * What a browser complains about that is not a fault of the app: a phone without signal, an extension,
 * a page that was left while something was loading. Pure, so that it can be tested.
 */

const NOT_A_FAULT = [
  // Without signal, or the page was left. Chrome, Safari and Firefox each say it their own way.
  /failed to fetch$/i,
  /^(?:TypeError: )?(?:load failed|network ?error|cancell?ed)/i,
  /network connection was lost|internet connection appears to be offline|request timed out|fetch resource/i,
  /AbortError|NotAllowedError/,
  // The browser's own remarks.
  /ResizeObserver loop/i,
  /^Script error\.?$/i,
  /view ?transition|transition was (?:skipped|aborted)/i,
];
const EXTENSION = /(?:chrome|moz|safari|safari-web|ms-browser)-extension:|webkit-masked-url:/i;

export function isNoise(message: string, stack = ""): boolean {
  return !message.trim() || EXTENSION.test(stack) || NOT_A_FAULT.some((pattern) => pattern.test(message.trim()));
}

/** Which part of the app did not load, "" when the browser does not say, null when the message is about something else. */
export function missingFile(message: string, component = ""): string | null {
  if (!/dynamically imported module|importing a module script/i.test(message)) return null;
  return /https?:\/\/[^\s'"]+/.exec(message)?.[0] ?? component;
}
