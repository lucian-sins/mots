import { useEffect, useState } from "preact/hooks";
import type { Dict } from "../i18n";
import type { Lang, Mode } from "../lib/lang";
import { MODE_LANGS, learntLang } from "../lib/lang";
import { harvestLang } from "../lib/quickadd";
import ImportPanel from "./ImportPanel";
import QuickAdd from "./QuickAdd";
import TextHarvest from "./TextHarvest";
import { Sheet } from "./ui/Sheet";

type Segment = "search" | "manual" | "import" | "text";

interface Props {
  open: boolean;
  onClose: () => void;
  deckId: string;
  mode: Mode;
  knownWords: string[];
  sourceLabel: string;
  targetLabel: string;
  labels: {
    deckUi: Dict["deckUi"];
    deck: Dict["deck"];
    gender: Dict["gender"];
    quickAdd: Dict["quickAdd"];
    import: Dict["import"];
    harvest: Dict["harvest"];
    lang: Dict["lang"];
    cardPlurals: Dict["plurals"]["cards"];
  };
  closeLabel: string;
}

/** "Añadir palabras": the four ways to add cards, each the existing component, relocated. */
export function AddWordsSheet({ open, onClose, deckId, mode, knownWords, sourceLabel, targetLabel, labels: l, closeLabel }: Props) {
  const [segment, setSegment] = useState<Segment>("search");
  // Mount each tool on first use and keep it, so a half-typed list survives switching segments.
  const [seen, setSeen] = useState<Segment[]>(["search"]);
  useEffect(() => {
    if (!seen.includes(segment)) setSeen([...seen, segment]);
  }, [segment]);
  const t = l.deckUi;
  const d = l.deck;
  const { source, target } = MODE_LANGS[mode];
  const tabs: { id: Segment; label: string }[] = [
    { id: "search", label: t.segSearch },
    { id: "manual", label: t.segManual },
    { id: "import", label: t.segImport },
    { id: "text", label: t.segText },
  ];
  const show = (id: Segment) => (segment === id ? undefined : true);
  return (
    <Sheet open={open} onClose={onClose} title={t.addWords} closeLabel={closeLabel}>
      <div class="segmented mb-4 mt-1" role="tablist" aria-label={t.addSegments}>
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`add-tab-${tab.id}`}
            aria-selected={segment === tab.id}
            aria-controls={`add-panel-${tab.id}`}
            class="segmented-item"
            onClick={() => setSegment(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div class="add-panels">
        <div role="tabpanel" id="add-panel-search" aria-labelledby="add-tab-search" hidden={show("search")}>
          <QuickAdd deckId={deckId} mode={mode} labels={l.quickAdd} langNames={l.lang as Record<Lang, string>} cardPlurals={l.cardPlurals} />
        </div>
        <div role="tabpanel" id="add-panel-manual" aria-labelledby="add-tab-manual" hidden={show("manual")}>
          <p class="text-sm text-ink-soft">{d.manualHint}</p>
          <form method="post" action={`/api/decks/${deckId}/cards`} class="mt-4 space-y-3">
            <label class="block text-sm font-medium">
              {d.front.replace("{lang}", sourceLabel)}
              <input class="input mt-1.5" name="text" required maxLength={200} autoCapitalize="off" />
            </label>
            <label class="block text-sm font-medium">
              {d.answer.replace("{lang}", targetLabel)}
              <input class="input mt-1.5" name="answer" required maxLength={200} autoCapitalize="off" />
            </label>
            <div class="grid grid-cols-2 gap-3">
              {(["sourceGender", "targetGender"] as const).map((field) => {
                if ((field === "sourceGender" ? source : target) === "en") return null;
                return (
                  <label key={field} class="block text-sm font-medium">
                    {d.genderOf.replace("{lang}", field === "sourceGender" ? sourceLabel : targetLabel)}
                    <select class="input mt-1.5" name={field}>
                      <option value="">—</option>
                      <option value="m">{l.gender.masculine}</option>
                      <option value="f">{l.gender.feminine}</option>
                    </select>
                  </label>
                );
              })}
            </div>
            <label class="block text-sm font-medium">
              {d.ipaOptional}
              <input class="input mt-1.5 font-ipa" name="ipa" maxLength={160} placeholder={{ fr: "[ʃa]", en: "/kæt/", pt: "ˈɡa.tu" }[learntLang(mode)]} />
            </label>
            <button class="btn-primary w-full" type="submit">{d.addCard}</button>
          </form>
        </div>
        {seen.includes("import") && (
          <div role="tabpanel" id="add-panel-import" aria-labelledby="add-tab-import" hidden={show("import")}>
            <ImportPanel deckId={deckId} mode={mode} langNames={l.lang as Record<Lang, string>} labels={l.import} />
          </div>
        )}
        {seen.includes("text") && (
          <div role="tabpanel" id="add-panel-text" aria-labelledby="add-tab-text" hidden={show("text")}>
            <TextHarvest deckId={deckId} lang={harvestLang(mode)} known={knownWords} labels={l.harvest} />
          </div>
        )}
      </div>
    </Sheet>
  );
}
