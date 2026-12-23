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
  facialsFor,
  GLASSES,
  HAIR_COLORS,
  hairsFor,
  HEADS,
  MOUTHS,
  NECKS,
  serializeAvatar,
  switchBody,
  SKINS,
  TOPS,
  type AvatarConfig,
  type BodyKey,
  type Swatch,
} from "../lib/avatar";
import {
  AVATAR_TABS,
  canRandomizeAvatar,
  canSaveAvatar,
  randomizeAvatar,
  storedAvatarHasGender,
  tabIsLocked,
  type AvatarTab,
} from "../lib/avatar-editor";
import AvatarSvg from "./AvatarSvg";
import { Icon } from "./ui/icons";

interface Props {
  /** Serialized avatar, or any legacy value (then a varied avatar is derived from `seed`). */
  initial: string;
  seed: string;
  labels: Dict["avatar"];
  /** Name of the hidden input carrying the serialized config. */
  name?: string;
}

const MAX_UNDO = 30;
const THUMB = 56;
/**
 * Thumbnail crops: head (room for hats, pigtails, brims and big hair: nothing is trimmed), face, or
 * shoulders and neck. Keep in step with the geometry in `avatar-parts.ts` (head scale 1.07, y offset -1).
 */
const CROPS = { head: "-58 -70 116 116", face: "-40 -38 80 80", bust: "-36 0 72 72" } as const;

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
      {items.map((swatch, index) => {
        const label = names[swatch.nameKey] ?? swatch.nameKey;
        return (
          <button
            type="button"
            key={swatch.nameKey}
            class="avatar-editor-swatch"
            style={{ background: swatch.hex }}
            aria-pressed={current === index}
            aria-label={label}
            title={label}
            onClick={() => set({ [field]: index })}
          />
        );
      })}
    </>
  );
}

export default function AvatarEditor({ initial, seed, labels: t, name = "avatar" }: Props) {
  const [config, setConfig] = useState<AvatarConfig>(() => avatarFor(initial, seed));
  const [hasGender, setHasGender] = useState<boolean>(() => storedAvatarHasGender(initial));
  const [history, setHistory] = useState<AvatarConfig[]>([]);
  const [tab, setTab] = useState<AvatarTab>("gender");
  const [pops, setPops] = useState(0);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const rootRef = useRef<HTMLDivElement>(null);
  const uid = `ave${useId().replace(/[^A-Za-z0-9_-]/g, "")}`;

  function commit(next: AvatarConfig) {
    setHistory((h) => [...h.slice(-(MAX_UNDO - 1)), config]);
    setConfig(next);
    setPops((n) => n + 1);
  }
  const set = (patch: Partial<AvatarConfig>) => commit({ ...config, ...patch });

  function chooseBody(body: BodyKey) {
    if (!hasGender) {
      // First choice: no undo entry, because the undecided state has no gender to return to.
      setConfig(switchBody(config, body));
      setHasGender(true);
      setPops((n) => n + 1);
    } else if (config.body !== body) {
      commit(switchBody(config, body));
    }
  }

  function undo() {
    const previous = history[history.length - 1];
    if (!previous) return;
    setHistory(history.slice(0, -1));
    setConfig(previous);
    setPops((n) => n + 1);
  }

  // Keep the Save/Start button outside the editor in sync with the mandatory gender step.
  useEffect(() => {
    const form = rootRef.current?.closest("form");
    if (!form) return;
    const toggles = form.querySelectorAll<HTMLButtonElement>("[data-avatar-save]");
    for (const control of toggles) control.disabled = !canSaveAvatar(hasGender);
    const onSubmit = (event: SubmitEvent) => {
      if (canSaveAvatar(hasGender)) return;
      const submitter = event.submitter;
      if (submitter instanceof HTMLElement && submitter.hasAttribute("formnovalidate")) return;
      event.preventDefault();
    };
    form.addEventListener("submit", onSubmit);
    return () => form.removeEventListener("submit", onSubmit);
  }, [hasGender]);

  // Keep the selected tab visible in the scrollable tab row (horizontal only, never moves the page).
  useEffect(() => {
    const el = tabRefs.current[tab];
    const row = el?.parentElement;
    if (!el || !row) return;
    if (el.offsetLeft < row.scrollLeft) row.scrollLeft = el.offsetLeft;
    else if (el.offsetLeft + el.offsetWidth > row.scrollLeft + row.clientWidth)
      row.scrollLeft = el.offsetLeft + el.offsetWidth - row.clientWidth;
  }, [tab]);

  function onTabKey(event: KeyboardEvent, id: AvatarTab) {
    const enabled = AVATAR_TABS.filter((tabId) => !tabIsLocked(tabId, hasGender));
    const index = enabled.indexOf(id);
    if (index < 0) return;
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % enabled.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + enabled.length) % enabled.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = enabled.length - 1;
    else return;
    event.preventDefault();
    const target = enabled[next];
    setTab(target);
    tabRefs.current[target]?.focus();
  }

  const hairs = hairsFor(config.body);
  const facials = facialsFor(config.body);

  const panel: Record<AvatarTab, ComponentChildren> = {
    gender: (
      <div class="avatar-editor-gender">
        <p class="avatar-editor-gender-hint">{t.genderHint}</p>
        <div class="avatar-editor-gender-grid" role="group" aria-label={t.groups.gender}>
          {BODIES.map((body) => {
            const selected = hasGender && config.body === body.key;
            const preview = switchBody(config, body.key);
            return (
              <button
                type="button"
                key={body.key}
                class="avatar-editor-gender-tile"
                aria-pressed={selected}
                aria-label={t.body[body.key]}
                onClick={() => chooseBody(body.key)}
              >
                <span class="avatar-editor-gender-art">
                  <AvatarSvg config={preview} size={148} decorative />
                </span>
                <span class="avatar-editor-gender-name">{t.body[body.key]}</span>
                {selected && (
                  <span class="avatar-editor-gender-check" aria-hidden="true">
                    <Icon name="check" size={16} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    ),
    skin: (
      <Group id="skin" title={t.groups.skin}>
        <Swatches items={SKINS} names={t.skins} current={config.skin} field="skin" />
      </Group>
    ),
    hair: (
      <>
        <Group id="hairstyle" title={t.groups.hairstyle}>
          {hairs.map((h) => (
            <Option key={h.key} label={t.hair[h.key]} pressed={config.hair === h.key} patch={{ hair: h.key }} crop="head" />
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
            <Option key={o.key} label={t.eyes[o.key]} pressed={config.eyes === o.key} patch={{ eyes: o.key }} crop="face" />
          ))}
        </Group>
        <Group id="brows" title={t.groups.brows}>
          {BROWS.map((o) => (
            <Option key={o.key} label={t.brows[o.key]} pressed={config.brows === o.key} patch={{ brows: o.key }} crop="face" />
          ))}
        </Group>
        <Group id="mouth" title={t.groups.mouth}>
          {MOUTHS.map((o) => (
            <Option key={o.key} label={t.mouths[o.key]} pressed={config.mouth === o.key} patch={{ mouth: o.key }} crop="face" />
          ))}
        </Group>
        {facials.length > 1 && (
          <Group id="facial" title={t.groups.facial}>
            {facials.map((o) => (
              <Option key={o.key} label={t.facials[o.key]} pressed={config.facial === o.key} patch={{ facial: o.key }} crop="face" />
            ))}
          </Group>
        )}
        <Group id="extras" title={t.groups.extras}>
          {EXTRAS.map((o) => {
            const on = config.extras.includes(o.key);
            const extras = EXTRAS.filter((e) => (e.key === o.key ? !on : config.extras.includes(e.key))).map((e) => e.key);
            return <Option key={o.key} label={t.extras[o.key]} pressed={on} patch={{ extras }} crop="face" />;
          })}
        </Group>
      </>
    ),
    accessories: (
      <>
        <Group id="glasses" title={t.groups.glasses}>
          {GLASSES.map((o) => (
            <Option key={o.key} label={t.glasses[o.key]} pressed={config.glasses === o.key} patch={{ glasses: o.key }} crop="face" />
          ))}
        </Group>
        <Group id="earrings" title={t.groups.earrings}>
          {EARRINGS.map((o) => (
            <Option key={o.key} label={t.earrings[o.key]} pressed={config.earrings === o.key} patch={{ earrings: o.key }} crop="face" />
          ))}
        </Group>
        <Group id="headwear" title={t.groups.headwear}>
          {HEADS.map((o) => (
            <Option key={o.key} label={t.heads[o.key]} pressed={config.head === o.key} patch={{ head: o.key }} crop="head" />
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
    <div class="avatar-editor" aria-label={t.editor} role="group" ref={rootRef}>
      <EditorContext.Provider value={{ config, uid, set }}>
        <input type="hidden" name={name} value={hasGender ? serializeAvatar(config) : ""} />
        <div class="avatar-editor-side">
          <div class="avatar-editor-preview" key={pops}>
            <div class={pops > 0 ? "avatar-editor-pop" : ""}>
              <AvatarSvg config={config} size={200} title={t.preview} />
            </div>
          </div>
          <div class="avatar-editor-actions">
            <button
              type="button"
              class="btn-ghost btn-sm avatar-editor-btn"
              onClick={() => commit(randomizeAvatar(config.body))}
              disabled={!canRandomizeAvatar(hasGender)}
              aria-label={t.random}
              title={t.random}
            >
              <Icon name="dice" size={20} />
              <span>{t.random}</span>
            </button>
            <button
              type="button"
              class="btn-ghost btn-sm avatar-editor-btn"
              onClick={undo}
              disabled={history.length === 0}
              aria-label={t.undo}
              title={t.undo}
            >
              <Icon name="reset" size={20} />
              <span>{t.undo}</span>
            </button>
          </div>
        </div>
        <div class="avatar-editor-main">
          <div class="avatar-editor-tabs" role="tablist" aria-label={t.editor}>
            {AVATAR_TABS.map((id) => {
              const locked = tabIsLocked(id, hasGender);
              return (
                <button
                  type="button"
                  role="tab"
                  id={`${uid}-tab-${id}`}
                  aria-selected={tab === id}
                  aria-controls={`${uid}-panel`}
                  aria-disabled={locked ? "true" : undefined}
                  disabled={locked}
                  title={locked ? t.lockedHint : undefined}
                  tabIndex={tab === id ? 0 : -1}
                  class="avatar-editor-tab"
                  ref={(el) => {
                    tabRefs.current[id] = el;
                  }}
                  onClick={() => !locked && setTab(id)}
                  onKeyDown={(e) => onTabKey(e, id)}
                >
                  {t.tabs[id]}
                </button>
              );
            })}
          </div>
          {!hasGender && (
            <p class="avatar-editor-lock-hint" role="status">
              <Icon name="lock" size={18} /> {t.lockedHint}
            </p>
          )}
          <div role="tabpanel" id={`${uid}-panel`} aria-labelledby={`${uid}-tab-${tab}`} class="avatar-editor-panel">
            <div class="avatar-editor-panel-inner" key={tab}>
              {panel[tab]}
            </div>
          </div>
        </div>
      </EditorContext.Provider>
    </div>
  );
}
