/**
 * Avatar rendering. The node tree from `avatar-parts.ts` is turned into an SVG
 * string (server) and into Preact vnodes (client) right here, side by side, so
 * the two outputs cannot drift apart.
 */

import { h, type VNode } from "preact";
import type { AvatarConfig } from "./avatar";
import { serializeAvatar } from "./avatar";
import { avatarLayers, type SvgNode } from "./avatar-parts";

export interface RenderOptions {
  size: number;
  title?: string;
  /** Class on the <svg> element. */
  className?: string;
  /** Prefix for the clipPath id; a unique id is generated when omitted. */
  idPrefix?: string;
  /** Crop: replaces the default full-circle viewBox ("-70 -70 140 140"). */
  viewBox?: string;
  /** Hide from assistive tech (no role/title): for thumbnails inside a labelled button. */
  decorative?: boolean;
}

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapeXml = (value: string | number) => String(value).replace(/[&<>"']/g, (ch) => ESCAPES[ch]);

let counter = 0;

function shortHash(text: string): string {
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = (Math.imul(hash, 33) ^ text.charCodeAt(i)) >>> 0;
  return hash.toString(36);
}

/** A clipPath id that is unique per call (several avatars share one page). */
export function uniqueClipId(config: AvatarConfig, idPrefix = "av"): string {
  counter = (counter + 1) % 1_000_000_000;
  return `${idPrefix.replace(/[^A-Za-z0-9_-]/g, "")}-${shortHash(serializeAvatar(config))}-${counter.toString(36)}`;
}

/** The complete <svg> tree for a config. */
export function avatarTree(config: AvatarConfig, opts: RenderOptions & { clipId: string }): SvgNode {
  const { size, title, className, clipId, viewBox = "-70 -70 140 140", decorative } = opts;
  return {
    tag: "svg",
    attrs: {
      ...(className ? { class: className } : {}),
      viewBox,
      width: size,
      height: size,
      ...(decorative ? { "aria-hidden": "true" } : { role: "img" }),
    },
    children: [
      ...(title && !decorative ? [{ tag: "title", attrs: {}, children: [title] }] : []),
      {
        tag: "defs",
        attrs: {},
        children: [{ tag: "clipPath", attrs: { id: clipId }, children: [{ tag: "circle", attrs: { r: 70 } }] }],
      },
      // Strokes inherit round caps and joins (and no fill) from here, so each stroked path does not repeat them.
      {
        tag: "g",
        attrs: { "clip-path": `url(#${clipId})`, fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round" },
        children: avatarLayers(config),
      },
    ],
  };
}

// --- node → string ---------------------------------------------------------

export function nodeToString(node: SvgNode | string): string {
  if (typeof node === "string") return escapeXml(node);
  const attrs = Object.entries(node.attrs)
    .map(([name, value]) => ` ${name}="${escapeXml(value)}"`)
    .join("");
  if (!node.children?.length) return `<${node.tag}${attrs}/>`;
  return `<${node.tag}${attrs}>${node.children.map(nodeToString).join("")}</${node.tag}>`;
}

export function renderAvatarSvg(config: AvatarConfig, opts: RenderOptions): string {
  return nodeToString(avatarTree(config, { ...opts, clipId: uniqueClipId(config, opts.idPrefix) }));
}

// --- node → vnode ----------------------------------------------------------

export function nodeToVNode(node: SvgNode | string): VNode | string {
  if (typeof node === "string") return node;
  return h(node.tag, node.attrs, ...(node.children ?? []).map(nodeToVNode));
}

export function avatarVNode(config: AvatarConfig, opts: RenderOptions & { clipId: string }): VNode {
  return nodeToVNode(avatarTree(config, opts)) as VNode;
}
