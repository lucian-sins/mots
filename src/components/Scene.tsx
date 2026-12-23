import { COVER_HEIGHT, COVER_WIDTH, coverSrcSet, coverSrcSmall, type CoverKey } from "../lib/deck-covers";
import { SCENE_LIFE, lifeSrc, type LifePart } from "../lib/scene-life";

interface Props {
  cover: CoverKey;
  /** The place it fills (cover-card-scene, auth-scene). */
  class: string;
  sizes: string;
  /** Fetched at once instead of when it comes near the screen. */
  eager?: boolean;
}

type Frame = LifePart["box"];

const pc = (part: number, whole: number) => `${Number(((part / whole) * 100).toFixed(3))}%`;

/** Everything is said in shares of the part itself or of its frame, so it holds at any size of the picture. */
function styleOf(part: LifePart, [fx, fy, fw, fh]: Frame): string {
  const [x, y, w, h] = part.box;
  const css = [`left:${pc(x - fx, fw)}`, `top:${pc(y - fy, fh)}`, `width:${pc(w, fw)}`, `height:${pc(h, fh)}`];
  if (part.at) css.push(`transform-origin:${pc(part.at[0] - x, w)} ${pc(part.at[1] - y, h)}`);
  if (part.tilt) css.push(`rotate:${part.tilt}deg`);
  if (part.pane) css.push(`border-radius:${pc(part.pane, w)}/${pc(part.pane, h)}`);
  if (typeof part.by === "number") {
    const across = part.move === "pass" || part.move === "rows" || part.move === "pen";
    css.push(`--by:${part.move === "sway" ? `${part.by}deg` : pc(part.by, across ? w : h)}`);
  } else if (part.by) css.push(`--bx:${pc(part.by[0], w)}`, `--by:${pc(part.by[1], h)}`);
  if (part.time) css.push(`animation-duration:${part.time}s`);
  if (part.ahead) css.push(`animation-delay:${Number((-part.ahead).toFixed(2))}s`);
  return css.join(";");
}

function Part({ cover, part, frame, loading }: { cover: CoverKey; part: LifePart; frame: Frame; loading: "eager" | "lazy" }) {
  const classes = ["life", part.move && `life-${part.move}`, part.pane !== undefined && "life-pane"].filter(Boolean).join(" ");
  const style = styleOf(part, frame);
  const src = part.art && lifeSrc(cover, part.art);
  if (src && !part.inside) return <img class={classes} style={style} src={src} alt="" loading={loading} decoding="async" />;
  return (
    <span class={classes} style={style}>
      {src ? <img class="life-art" src={src} alt="" loading={loading} decoding="async" /> : null}
      {part.inside?.map((inner, i) => <Part key={i} cover={cover} part={inner} frame={part.box} loading={loading} />)}
    </span>
  );
}

/**
 * The scene of a deck cover, filling the box of `class` (like object-fit: cover): the still picture
 * and, over it, the parts that move (steam, a tail, the land behind a train window). Decorative.
 * No script: the movements are CSS, they stop while the scene is off the screen (content-visibility)
 * and with less movement asked for.
 */
export function Scene({ cover, class: place, sizes, eager = false }: Props) {
  const loading = eager ? "eager" : "lazy";
  return (
    <span class={`scene ${place}`} data-scene={cover} aria-hidden="true">
      <span class="scene-stage">
        <img
          class="scene-still"
          src={coverSrcSmall(cover)}
          srcSet={coverSrcSet(cover)}
          sizes={sizes}
          alt=""
          width={COVER_WIDTH}
          height={COVER_HEIGHT}
          loading={loading}
          decoding="async"
        />
        <span class="scene-life">
          {SCENE_LIFE[cover].map((part, i) => <Part key={i} cover={cover} part={part} frame={[0, 0, COVER_WIDTH, COVER_HEIGHT]} loading={loading} />)}
        </span>
      </span>
    </span>
  );
}
