/** Line icons for the shared UI kit: one 24px grid, 1.75 stroke, round caps. */

export type IconName = "close" | "check" | "more" | "trash" | "archive" | "move" | "copy" | "download" | "reset" | "pin" | "share" | "search" | "volume" | "volume-device" | "volume-off";

export const ICON_PATHS: Record<IconName, string> = {
  close: "M6 6l12 12M18 6L6 18",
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
