/** Line icons for the shared UI kit: one 24px grid, 1.75 stroke, round caps. No emoji anywhere: a sign that is missing is drawn here. */

export type IconName = "close" | "edit" | "add" | "plus" | "bell" | "check" | "more" | "trash" | "archive" | "move" | "copy" | "download" | "reset" | "refresh" | "pin" | "share" | "search" | "volume"
  | "calendar" | "info" | "warning" | "bulb" | "lock" | "dice" | "star" | "star-fill" | "trophy" | "medal" | "flame" | "snow" | "heart" | "heart-fill" | "decks" | "megaphone" | "person-add"
  | "play" | "pause" | "arrow-left" | "arrow-right" | "chevron" | "almost" | "triangle" | "diamond" | "circle" | "square"
  | "mix" | "write" | "choice" | "pairs" | "gender" | "article" | "dictation" | "cloze" | "morph" | "plural" | "conjugation" | "flip" | "audio" | "survival" | "volume-device" | "volume-off";

export const ICON_PATHS: Record<IconName, string> = {
  close: "M6 6l12 12M18 6L6 18",
  bell: "M6.5 10a5.5 5.5 0 0 1 11 0c0 5 2 6 2 6.5h-15c0-.5 2-1.5 2-6.5zM10 19.5a2.2 2.2 0 0 0 4 0",
  edit: "M4.5 19.5l.9-4L15.9 5a1.9 1.9 0 0 1 2.7 0l.4.4a1.9 1.9 0 0 1 0 2.7L8.5 18.6zM14 6.9l3.1 3.1",
  add: "M7 4h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM12 8.5v7M8.5 12h7",
  plus: "M12 5v14M5 12h14",
  volume: "M4 9.5v5h3.5l4.5 4v-13l-4.5 4H4zM15.5 9.2a4 4 0 0 1 0 5.6M18.2 6.5a8 8 0 0 1 0 11",
  // Speaker with one wave instead of two: the device's own voice reads it.
  "volume-device": "M4 9.5v5h3.5l4.5 4v-13l-4.5 4H4zM15.5 9.2a4 4 0 0 1 0 5.6",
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
  refresh: "M5 12a7 7 0 0 1 12-5M19 4v4h-4M19 12a7 7 0 0 1-12 5M5 20v-4h4",
  calendar: "M6.5 5.5h11A2.5 2.5 0 0 1 20 8v9.5a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5V8a2.5 2.5 0 0 1 2.5-2.5zM4 10.5h16M8.5 3.5v4M15.5 3.5v4",
  info: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 11v5M12 8h.01",
  warning: "M10.7 5.2L3.6 17.4A1.5 1.5 0 0 0 4.9 19.7h14.2a1.5 1.5 0 0 0 1.3-2.3L13.3 5.2a1.5 1.5 0 0 0-2.6 0zM12 9.8v3.9M12 16.6h.01",
  bulb: "M8.7 14.3a5.4 5.4 0 1 1 6.6 0c-.5.5-.8 1.1-.8 1.8v.9h-5v-.9c0-.7-.3-1.3-.8-1.8zM10 20.2h4",
  lock: "M8 11V8.2a4 4 0 0 1 8 0V11M7 11h10a1.8 1.8 0 0 1 1.8 1.8v5.4A1.8 1.8 0 0 1 17 20H7a1.8 1.8 0 0 1-1.8-1.8v-5.4A1.8 1.8 0 0 1 7 11zM12 14.6v1.8",
  dice: "M7.2 4h9.6A3.2 3.2 0 0 1 20 7.2v9.6A3.2 3.2 0 0 1 16.8 20H7.2A3.2 3.2 0 0 1 4 16.8V7.2A3.2 3.2 0 0 1 7.2 4zM8.6 8.6h.01M15.4 8.6h.01M12 12h.01M8.6 15.4h.01M15.4 15.4h.01",
  star: "M12 4l2.45 5 5.5.8-4 3.85.95 5.45L12 16.5l-4.9 2.6.95-5.45-4-3.85 5.5-.8z",
  "star-fill": "M12 4l2.45 5 5.5.8-4 3.85.95 5.45L12 16.5l-4.9 2.6.95-5.45-4-3.85 5.5-.8z",
  trophy: "M8 4.5h8v4.8a4 4 0 0 1-8 0zM8 6H4.7v.7A3.6 3.6 0 0 0 8.2 10.3M16 6h3.3v.7a3.6 3.6 0 0 1-3.5 3.6M12 13.3v3.2M8.7 19.5h6.6a3.3 3 0 0 0-6.6 0z",
  medal: "M12 3.8a5.2 5.2 0 1 0 0 10.4 5.2 5.2 0 0 0 0-10.4zM8.9 13.4l-1.4 6.8 4.5-2.3 4.5 2.3-1.4-6.8",
  flame: "M12 3c.8 3.4 5 5.4 5 10a5 5 0 0 1-10 0c0-2 .9-3.2 2-4.2 0 1.6.9 2.6 2 2.6-.4-3 .1-5.4 1-8.4z",
  snow: "M12 3.5v17M4.64 7.75l14.72 8.5M19.36 7.75l-14.72 8.5M9.7 5.2 12 7.3l2.3-2.1M9.7 18.8 12 16.7l2.3 2.1M4.9 11l3-1.1-.6-3.1M19.1 13l-3 1.1.6 3.1M19.1 11l-3-1.1.6-3.1M4.9 13l3 1.1-.6 3.1",
  heart: "M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z",
  "heart-fill": "M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z",
  decks: "M6.5 8h7A2.5 2.5 0 0 1 16 10.5v7a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 4 17.5v-7A2.5 2.5 0 0 1 6.5 8zM8 8V6.5A2.5 2.5 0 0 1 10.5 4h7A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H16",
  megaphone: "M4 10.2v3.6h3l8.5 4.2V6L7 10.2zM18.5 9.8a3.3 3.3 0 0 1 0 4.4M7.6 14l1.2 4.7h2.4L10.3 15",
  "person-add": "M10 5a3.4 3.4 0 1 0 0 6.8A3.4 3.4 0 0 0 10 5zM3.8 19.5c0-3.3 2.7-5.4 6.2-5.4s6.2 2.1 6.2 5.4M18.5 8.5v5M16 11h5",
  play: "M8.5 6v12l9.5-6z",
  pause: "M9 6v12M15 6v12",
  "arrow-left": "M19 12H5M11 6l-6 6 6 6",
  "arrow-right": "M5 12h14M13 6l6 6-6 6",
  chevron: "M9.5 6l6 6-6 6",
  // Nearly right: two waves.
  almost: "M5 10c2.3-2.3 4.7-2.3 7 0s4.7 2.3 7 0M5 15.5c2.3-2.3 4.7-2.3 7 0s4.7 2.3 7 0",
  // The four answers of a live game.
  triangle: "M12 5.5L19.5 18.5h-15z",
  diamond: "M12 4l8 8-8 8-8-8z",
  circle: "M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14z",
  square: "M6 6h12v12H6z",
  // study modes
  mix: "M4 7.5h2.5c4.5 0 5.5 9 10 9H20M4 16.5h2.5c1.7 0 2.9-1.2 3.9-2.8M13 10.3c1-1.6 2.1-2.8 3.5-2.8H20M17.5 5l2.5 2.5-2.5 2.5M17.5 14l2.5 2.5-2.5 2.5",
  write: "M3 7h18v10H3zM7 11h.01M11 11h.01M15 11h.01M8 14h8",
  choice: "M5 7h.01M5 12h.01M5 17h.01M9 7h10M9 12h10M9 17h10",
  pairs: "M4 4h7v7H4zM13 13h7v7h-7zM15 5h5v5M9 19H4v-5",
  gender: "M10 6.2a4.3 4.3 0 1 0 0 8.6 4.3 4.3 0 0 0 0-8.6zM10 14.8v5.7M7.2 17.8h5.6M13.1 7.4 18.6 3.6M14.6 3.5h4.2v4.2",
  article: "M4.5 7v10h4M12.5 7l-1 3M14 17h6",
  dictation: "M7 9a5 5 0 0 1 10 0c0 3-3 3.5-3 6.5a2.5 2.5 0 0 1-5 0M10 9a2 2 0 0 1 4 0",
  cloze: "M4 7h16M4 12h3M17 12h3M9.5 13.5h5M4 17.5h10",
  morph: "M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4",
  plural: "M3.5 12h6M6.5 9v6M19 9.4c-.6-1-1.6-1.4-2.9-1.4-1.7 0-2.9.8-2.9 2s1 1.7 2.9 2 3.1.8 3.1 2.1-1.3 2.1-3.1 2.1c-1.5 0-2.6-.5-3.2-1.6",
  conjugation: "M5 12a7 7 0 0 1 12-5M19 4v4h-4M19 12a7 7 0 0 1-12 5M5 20v-4h4",
  flip: "M5 7h11v13H5zM9 4h10v13",
  audio: "M4 15v-3a8 8 0 0 1 16 0v3M4 15h3v5H4zM17 15h3v5h-3z",
  survival: "M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z",
};

/** Signs that are a shape, not a line. */
const SOLID: ReadonlySet<IconName> = new Set<IconName>(["flame", "star-fill", "heart-fill", "play", "triangle", "diamond", "circle", "square"]);

export function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  return (
    <svg
      class="ui-icon"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill={SOLID.has(name) ? "currentColor" : "none"}
      stroke={name === "flame" ? "none" : "currentColor"}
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
