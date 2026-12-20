/** Credit for the Wikimedia recordings (CC BY-SA): where to send the reader. */

/**
 * The file's description page for a recording URL under https://upload.wikimedia.org/, or "".
 *   …/wikipedia/commons/a/a5/Fr-chat.ogg                          -> commons.wikimedia.org/wiki/File:Fr-chat.ogg
 *   …/wikipedia/commons/transcoded/a/a5/Fr-chat.ogg/Fr-chat.ogg.mp3 -> same page (the original file)
 *   …/wikipedia/fr/a/a5/Fr-chat.ogg                               -> fr.wikipedia.org/wiki/File:Fr-chat.ogg
 */
export function recordingPage(audioUrl: string): string {
  let url: URL;
  try {
    url = new URL(audioUrl);
  } catch {
    return "";
  }
  if (url.origin !== "https://upload.wikimedia.org") return "";
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts[0] !== "wikipedia" || !/^[a-z-]{2,12}$/.test(parts[1] ?? "")) return "";
  const rest = parts.slice(2);
  if (rest[0] === "transcoded") rest.shift();
  // rest = [hash1, hash2, original file name, (transcoded name)]
  const name = rest[2];
  if (!name || !/^[0-9a-f]$/.test(rest[0] ?? "") || !/^[0-9a-f]{2}$/.test(rest[1] ?? "")) return "";
  const host = parts[1] === "commons" ? "commons.wikimedia.org" : `${parts[1]}.wikipedia.org`;
  return `https://${host}/wiki/File:${name}`;
}
