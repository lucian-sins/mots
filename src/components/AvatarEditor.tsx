import { createContext, type ComponentChildren } from "preact";
import { useContext, useEffect, useId, useRef, useState } from "preact/hooks";
import type { Dict } from "../i18n";
import {
  ACCENT_COLORS,
  avatarFor,
  BACKGROUNDS,
  BODIES,
  BROWS,
  EARRINGS,
  EXTRAS,
  EYES,
  FACIALS,
  GLASSES,
  HAIR_COLORS,
  HAIRS,
  HEADS,
  MOUTHS,
  NECKS,
  randomAvatar,
  serializeAvatar,
  SKINS,
  TOPS,
  type AvatarConfig,
  type Swatch,
} from "../lib/avatar";
import AvatarSvg from "./AvatarSvg";

interface Props {
  /** Serialized avatar, or any legacy value (then a varied avatar is derived from `seed`). */
  initial: string;
  seed: string;
  labels: Dict["avatar"];
  /** Name of the hidden input carrying the serialized config. */
  name?: string;
}

type TabId = "skin" | "hair" | "face" | "accessories" | "clothes" | "background";
const TABS: readonly TabId[] = ["skin", "hair", "face", "accessories", "clothes", "background"];
const MAX_UNDO = 30;
const THUMB = 56;
/** Thumbnail crops: the head (with room for hats and afro), or shoulders and neck. */
const CROPS = { head: "-52 -70 104 104", bust: "-44 4 88 88" } as const;

/** Keys of `table` as a string array, with the ones matching `first` moved to the front. */
function reorder<T extends { key: string }>(table: readonly T[], first: (item: T) => boolean): T[] {
  return [...table.filter(first), ...table.filter((item) => !first(item))];
}

interface Ctx {
  config: AvatarConfig;
  uid: string;
  set: (patch: Partial<AvatarConfig>) => void;
}
const EditorContext = createContext<Ctx>(null as unknown as Ctx);

function Group({ id, title, children }: { id: string; title: string; children: ComponentChildren }) {
  const { uid } = useContext(EditorContext);
  return (
    <div class="avatar-editor-group" role="group" aria-labelledby={`${uid}-g-${id}`}>
      <p class="avatar-editor-group-title" id={`${uid}-g-${id}`}>
        {title}
      </p>
      <div class="avatar-editor-grid">{children}</div>
    </div>
  );
}

/** One option button showing the current avatar with the option applied. */
function Option({
  label,
  pressed,
  patch,
  crop = "head",
}: {
  label: string;
  pressed: boolean;
  patch: Partial<AvatarConfig>;
  crop?: keyof typeof CROPS;
}) {
  const { config, set } = useContext(EditorContext);
  return (
    <button
      type="button"
      class="avatar-editor-option"
      aria-pressed={pressed}
      aria-label={label}
      title={label}
      onClick={() => set(patch)}
    >
      <AvatarSvg config={{ ...config, ...patch }} size={THUMB} viewBox={CROPS[crop]} decorative />
    </button>
  );
}

function Swatches({
  items,
  names,
  current,
  field,
}: {
  items: readonly Swatch[];
  names: Record<string, string>;
  current: number;
  field: "skin" | "hairColor" | "topColor" | "accColor" | "bg";
}) {
  const { set } = useContext(EditorContext);
  return (
    <>
      {items.map((swatch, index) => (
        <button
          type="button"
          key={swatch.nameKey}
          class="avatar-editor-swatch"
          style={{ background: swatch.hex }}
          aria-pressed={current === index}
          aria-label={names[swatch.nameKey]}
          title={names[swatch.nameKey]}
          onClick={() => set({ [field]: index })}
        />
      ))}
    </>
  );
}

export default function AvatarEditor({ initial, seed, labels: t, name = "avatar" }: Props) {
  const [config, setConfig] = useState<AvatarConfig>(() => avatarFor(initial, seed));
  const [history, setHistory] = useState<AvatarConfig[]>([]);
  const [tab, setTab] = useState<TabId>("skin");
  const [pops, setPops] = useState(0);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const uid = `ave${useId().replace(/[^A-Za-z0-9_-]/g, "")}`;

  function commit(next: AvatarConfig) {
    setHistory((h) => [...h.slice(-(MAX_UNDO - 1)), config]);
    setConfig(next);
    setPops((n) => n + 1);
  }
  const set = (patch: Partial<AvatarConfig>) => commit({ ...config, ...patch });

  function undo() {
    const previous = history[history.length - 1];
    if (!previous) return;
    setHistory(history.slice(0, -1));
    setConfig(previous);
    setPops((n) => n + 1);
  }

  // Keep the selected tab visible in the scrollable tab row (horizontal only, never moves the page).
  useEffect(() => {
    const el = tabRefs.current[tab];
    const row = el?.parentElement;
    if (!el || !row) return;
    if (el.offsetLeft < row.scrollLeft) row.scrollLeft = el.offsetLeft;
    else if (el.offsetLeft + el.offsetWidth > row.scrollLeft + row.clientWidth)
      row.scrollLeft = el.offsetLeft + el.offsetWidth - row.clientWidth;
  }, [tab]);

  function onTabKey(event: KeyboardEvent, index: number) {
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % TABS.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + TABS.length) % TABS.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = TABS.length - 1;
    else return;
    event.preventDefault();
    setTab(TABS[next]);
    tabRefs.current[TABS[next]]?.focus();
  }

  const hairs = reorder(HAIRS, (h) => h.first.includes(config.body));
  const facials = config.body === "m" ? [FACIALS[0], FACIALS[3], FACIALS[2], FACIALS[1]] : FACIALS;

  const panel: Record<TabId, ComponentChildren> = {
    skin: (
      <Group id="skin" title={t.groups.skin}>
        <Swatches items={SKINS} names={t.skins} current={config.skin} field="skin" />
      </Group>
    ),
    hair: (
      <>
        <div class="avatar-editor-group" role="group" aria-labelledby={`${uid}-g-presentation`}>
          <p class="avatar-editor-group-title" id={`${uid}-g-presentation`}>
            {t.groups.presentation}
          </p>
          <div class="flex flex-wrap gap-2">
            {BODIES.map((body) => (
              <button
                type="button"
                class="avatar-editor-chip"
                aria-pressed={config.body === body.key}
                onClick={() => set({ body: body.key })}
              >
                {t.body[body.key]}
              </button>
            ))}
          </div>
        </div>
        <Group id="hairstyle" title={t.groups.hairstyle}>
          {hairs.map((h) => (
            <Option key={h.key} label={t.hair[h.key]} pressed={config.hair === h.key} patch={{ hair: h.key }} />
          ))}
        </Group>
        <Group id="hairColor" title={t.groups.hairColor}>
          <Swatches items={HAIR_COLORS} names={t.hairColors} current={config.hairColor} field="hairColor" />
        </Group>
      </>
    ),
    face: (
      <>
        <Group id="eyes" title={t.groups.eyes}>
          {EYES.map((o) => (
            <Option key={o.key} label={t.eyes[o.key]} pressed={config.eyes === o.key} patch={{ eyes: o.key }} />
          ))}
        </Group>
        <Group id="brows" title={t.groups.brows}>
          {BROWS.map((o) => (
            <Option key={o.key} label={t.brows[o.key]} pressed={config.brows === o.key} patch={{ brows: o.key }} />
          ))}
        </Group>
        <Group id="mouth" title={t.groups.mouth}>
          {MOUTHS.map((o) => (
            <Option key={o.key} label={t.mouths[o.key]} pressed={config.mouth === o.key} patch={{ mouth: o.key }} />
          ))}
        </Group>
        <Group id="facial" title={t.groups.facial}>
          {facials.map((o) => (
            <Option key={o.key} label={t.facials[o.key]} pressed={config.facial === o.key} patch={{ facial: o.key }} />
          ))}
        </Group>
        <Group id="extras" title={t.groups.extras}>
          {EXTRAS.map((o) => {
            const on = config.extras.includes(o.key);
            const extras = EXTRAS.filter((e) => (e.key === o.key ? !on : config.extras.includes(e.key))).map((e) => e.key);
            return <Option key={o.key} label={t.extras[o.key]} pressed={on} patch={{ extras }} />;
          })}
        </Group>
      </>
    ),
    accessories: (
      <>
        <Group id="glasses" title={t.groups.glasses}>
          {GLASSES.map((o) => (
            <Option key={o.key} label={t.glasses[o.key]} pressed={config.glasses === o.key} patch={{ glasses: o.key }} />
          ))}
        </Group>
        <Group id="earrings" title={t.groups.earrings}>
          {EARRINGS.map((o) => (
            <Option key={o.key} label={t.earrings[o.key]} pressed={config.earrings === o.key} patch={{ earrings: o.key }} />
          ))}
        </Group>
        <Group id="headwear" title={t.groups.headwear}>
          {HEADS.map((o) => (
            <Option key={o.key} label={t.heads[o.key]} pressed={config.head === o.key} patch={{ head: o.key }} />
          ))}
        </Group>
        <Group id="accColor" title={t.groups.accessoryColor}>
          <Swatches items={ACCENT_COLORS} names={t.accents} current={config.accColor} field="accColor" />
        </Group>
      </>
    ),
    clothes: (
      <>
        <Group id="top" title={t.groups.top}>
          {TOPS.map((o) => (
            <Option key={o.key} label={t.tops[o.key]} pressed={config.top === o.key} patch={{ top: o.key }} crop="bust" />
          ))}
        </Group>
        <Group id="topColor" title={t.groups.topColor}>
          <Swatches items={ACCENT_COLORS} names={t.accents} current={config.topColor} field="topColor" />
        </Group>
        <Group id="neck" title={t.groups.neckwear}>
          {NECKS.map((o) => (
            <Option key={o.key} label={t.necks[o.key]} pressed={config.neck === o.key} patch={{ neck: o.key }} crop="bust" />
          ))}
        </Group>
      </>
    ),
    background: (
      <Group id="bg" title={t.groups.background}>
        <Swatches items={BACKGROUNDS} names={t.backgrounds} current={config.bg} field="bg" />
      </Group>
    ),
  };

  return (
    <div class="avatar-editor" aria-label={t.editor} role="group">
      <EditorContext.Provider value={{ config, uid, set }}>
      <input type="hidden" name={name} value={serializeAvatar(config)} />
      <div class="avatar-editor-side">
        <div class="avatar-editor-preview" key={pops}>
          <div class={pops > 0 ? "avatar-editor-pop" : ""}>
            <AvatarSvg config={config} size={160} title={t.preview} />
          </div>
        </div>
        <div class="flex flex-wrap justify-center gap-2">
          <button type="button" class="btn-ghost btn-sm avatar-editor-btn" onClick={() => commit({ ...randomAvatar(), body: config.body })}>
            {t.random}
          </button>
          <button type="button" class="btn-ghost btn-sm avatar-editor-btn" onClick={undo} disabled={history.length === 0}>
            {t.undo}
          </button>
        </div>
      </div>
      <div class="avatar-editor-main">
        <div class="avatar-editor-tabs" role="tablist" aria-label={t.editor}>
          {TABS.map((id, index) => (
            <button
              type="button"
              role="tab"
              id={`${uid}-tab-${id}`}
              aria-selected={tab === id}
              aria-controls={`${uid}-panel`}
              tabIndex={tab === id ? 0 : -1}
              class="avatar-editor-tab"
              ref={(el) => {
                tabRefs.current[id] = el;
              }}
              onClick={() => setTab(id)}
              onKeyDown={(e) => onTabKey(e, index)}
            >
              {t.tabs[id]}
            </button>
          ))}
        </div>
        <div role="tabpanel" id={`${uid}-panel`} aria-labelledby={`${uid}-tab-${tab}`} class="avatar-editor-panel">
          {panel[tab]}
        </div>
      </div>
      </EditorContext.Provider>
    </div>
  );
}
