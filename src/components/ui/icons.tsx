/** Line icons for the shared UI kit: one 24px grid, 1.75 stroke, round caps. */

export type IconName = "close" | "add" | "bell" | "check" | "more" | "trash" | "archive" | "move" | "copy" | "download" | "reset" | "pin" | "share" | "search" | "volume"
  | "info"
  | "mix" | "write" | "choice" | "pairs" | "gender" | "dictation" | "cloze" | "morph" | "conjugation" | "flip" | "audio" | "survival" | "volume-device" | "volume-off";

export const ICON_PATHS: Record<IconName, string> = {
  close: "M6 6l12 12M18 6L6 18",
  bell: "M6.5 10a5.5 5.5 0 0 1 11 0c0 5 2 6 2 6.5h-15c0-.5 2-1.5 2-6.5zM10 19.5a2.2 2.2 0 0 0 4 0",
  add: "M7 4h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM12 8.5v7M8.5 12h7",
  volume: "M4 9.5v5h3.5l4.5 4v-13l-4.5 4H4zM15.5 9.2a4 4 0 0 1 0 5.6M18.2 6.5a8 8 0 0 1 0 11",
  // Speaker with a small sparkle instead of sound waves: the device's own voice reads it.
  "volume-device": "M4 9.5v5h3.5l4.5 4v-13l-4.5 4H4zM17.5 7.5c.3 2.5 1 3.2 3.5 3.5-2.5.3-3.2 1-3.5 3.5-.3-2.5-1-3.2-3.5-3.5 2.5-.3 3.2-1 3.5-3.5z",
  // Speaker with a cross: nothing to play.
  "volume-off": "M4 9.5v5h3.5l4.5 4v-13l-4.5 4H4zM16 9.5l5 5M21 9.5l-5 5",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16.2 16.2L20 20",
  check: "M5 12.5l4.5 4.5L19 7.5",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  trash: "M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5M14 11v5",
  archive: "M4 5h16v4H4zM5.5 9v10h13V9M10 13h4",
  move: "M4 12h11M11 8l4 4-4 4M20 6v12",
  copy: "M9 9h11v11H9zM5 15V6a2 2 0 0 1 2-2h8",
  download: "M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 19h14",
  pin: "M9 4h6l-1 6 3 3H7l3-3-1-6zM12 13v7",
  share: "M12 15V4M8 8l4-4 4 4M5 13v6h14v-6",
  reset: "M5 12a7 7 0 1 0 2.2-5M5 4.5V9h4.5",
  info: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 11v5M12 8h.01",
  // study modes
  mix: "M11 4l1.8 5.2L18 11l-5.2 1.8L11 18l-1.8-5.2L4 11l5.2-1.8zM18.5 15v5M16 17.5h5",
  write: "M3 7h18v10H3zM7 11h.01M11 11h.01M15 11h.01M8 14h8",
  choice: "M5 7h.01M5 12h.01M5 17h.01M9 7h10M9 12h10M9 17h10",
  pairs: "M4 4h7v7H4zM13 13h7v7h-7zM15 5h5v5M9 19H4v-5",
  gender: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 12v8M9 17h6",
  dictation: "M7 9a5 5 0 0 1 10 0c0 3-3 3.5-3 6.5a2.5 2.5 0 0 1-5 0M10 9a2 2 0 0 1 4 0",
  cloze: "M4 8h5M15 8h5M10.5 8h3M4 16h16",
  morph: "M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4",
  conjugation: "M5 12a7 7 0 0 1 12-5M19 4v4h-4M19 12a7 7 0 0 1-12 5M5 20v-4h4",
  flip: "M5 7h11v13H5zM9 4h10v13",
  audio: "M4 15v-3a8 8 0 0 1 16 0v3M4 15h3v5H4zM17 15h3v5h-3z",
  survival: "M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z",
};

export function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  return (
    <svg
      class="ui-icon"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      stroke-width={name === "more" || name === "check" ? 2.6 : 1.75}
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}
