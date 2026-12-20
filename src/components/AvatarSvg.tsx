/** Preact avatar: renders the same node tree as the server's `renderAvatarSvg`. */
import { useId, useMemo } from "preact/hooks";
import type { AvatarConfig } from "../lib/avatar";
import { avatarVNode } from "../lib/avatar-render";

interface Props {
  config: AvatarConfig;
  size?: number;
  title?: string;
  class?: string;
  viewBox?: string;
  decorative?: boolean;
}

export default function AvatarSvg({ config, size = 32, title, class: className, viewBox, decorative }: Props) {
  const clipId = `av-${useId().replace(/[^A-Za-z0-9_-]/g, "")}`;
  return useMemo(() => avatarVNode(config, { size, title, className, clipId, viewBox, decorative }), [config, size, title, className, clipId, viewBox, decorative]);
}
