import { type Lang, type LearntLang, type Mode, MODE_LANGS, otherLang } from "../lib/lang";
import { sideArticle } from "../lib/articles";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { plural } from "../i18n";
import { PendingDeletes } from "../lib/undo-delete";
import { ActionBar } from "./ui/ActionBar";
import { Icon } from "./ui/icons";
import { SelectionBar } from "./ui/SelectionBar";
import { postJson } from "./ui/api";
import { toast } from "./ui/toast";
import { useSelection } from "./ui/useSelection";
import { type Dict, fmt } from "../i18n";
import { avatarFor } from "../lib/avatar";
import { cue } from "../lib/sfx";
import AvatarSvg from "./AvatarSvg";
import { chatLanguage, englishWord, guessLanguage, isStopword, tokenize } from "../lib/french";
import { messagesToCheck } from "../lib/spell-select";
import type { SpellIssue } from "../lib/spell-fr";

interface Message {
  id: string;
  userId: string;
  body: string;
  kind: "text" | "word" | "challenge";
  refId: string;
  createdAt: string;
}

interface Member {
  name: string;
  avatar: string;
}

interface DeckOption {
  id: string;
  name: string;
  mode: Mode;
}

interface Props {
  groupId: string;
  groupName?: string;
  /** The language of the group: its words can be tapped and saved. */
  learnt: LearntLang;
  latestDeckMode?: Mode;
  me: string;
  canModerate: boolean;
  members: Record<string, Member>;
  myWords: string[];
  groupWords: string[];
  decks: DeckOption[];
  labels: Dict["chat"];
  bulk: Dict["bulk"]["chat"];
  ui: Dict["ui"];
  locale: string;
}

interface Popover {
  word: string;
  sentence: string;
  lang: Lang;
  meanings: string[] | null;
  /** Accented forms offered when the clicked word was not found as typed. */
  suggestions?: string[];
  /** The clicked word is a possible misspelling: no lookup, only suggestions. */
  typo?: boolean;
  gender: string;
  /** Article facts from the lookup's own entry (verified noun); absent = no article. */
  af?: number;
  status: "" | "adding" | "added";
  error: string;
  chosen: string;
}

const NEW_DECK = "__new__";

/** New-deck default in chat: French → the UI language, or the latest deck's other language. English is learnt from Spanish. */
export function chatDeckMode(locale: string, latestMode?: Mode | null, learnt: LearntLang = "fr"): Mode {
  if (learnt === "en") return "enes";
  const other = latestMode ? otherLang(latestMode) : locale === "en" ? "en" : "es";
  return other === "en" ? "fren" : "fres";
}

const EN_STOP = new Set(
  ("a an the and or but if of to in on at for with from by as is are was were be been being am do does did " +
    "have has had not no yes this that these those it its i you he she we they his her their our your my me him them us " +
    "what which who whom whose where when why how there here very just can will would could should may might must").split(" "),
);

function Avatar({ id, member, fallbackName }: { id: string; member?: Member; fallbackName: string }) {
  const name = member?.name ?? fallbackName;
  if (id === "mots") {
    return (
      <span class="avatar avatar-initials" style={{ width: 30, height: 30, fontSize: 12, background: "#1e1b16" }} title={name}>
        M
      </span>
    );
  }
  return <AvatarSvg config={avatarFor(member?.avatar, id)} size={30} title={name} class="avatar" />;
}

export default function GroupChat({ groupId, groupName, learnt, latestDeckMode, me, canModerate, members, myWords, groupWords, decks, labels: t, bulk, ui, locale }: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [popover, setPopover] = useState<Popover | null>(null);
  const [popKey, setPopKey] = useState(0);
  // Spelling issues per message id (checked on the server with the built-in word list); never blocks rendering.
  const [spell, setSpell] = useState<Record<string, SpellIssue[]>>({});
  const spellAsked = useRef(new Set<string>()).current;
  const popRef = useRef<HTMLDivElement>(null);
  const wordButtonRef = useRef<HTMLButtonElement | null>(null);
  const [allDecks, setAllDecks] = useState<DeckOption[]>(decks);
  const [deckId, setDeckId] = useState(decks[0]?.id ?? "");
  const [newDeckOpen, setNewDeckOpen] = useState(decks.length === 0);
  const [newDeckName, setNewDeckName] = useState(() => fmt(t.newDeckName, { name: groupName?.trim() ?? "" }));
  const [newDeckMode, setNewDeckMode] = useState<Mode>(() => chatDeckMode(locale, latestDeckMode, learnt));
  const [newDeckError, setNewDeckError] = useState("");
  const [creatingDeck, setCreatingDeck] = useState(false);
  const defaultDeckName = () => fmt(t.newDeckName, { name: groupName?.trim() ?? "" });
  const mine = useMemo(() => new Set(myWords.map((w) => w.toLowerCase())), [myWords]);
  const shared = useMemo(() => new Set(groupWords.map((w) => w.toLowerCase())), [groupWords]);
  const [added, setAdded] = useState<string[]>([]);
  const list = useRef<HTMLDivElement>(null);
  const last = useRef("");
  const pending = useRef(new PendingDeletes()).current;
  const inflight = useRef(new Set<string>());
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const hidden = new Set([...pending.hidden(), ...inflight.current]);
  const shown = messages.filter((m) => !hidden.has(m.id));
  // Authors select their own messages; the owner and moderators any (system posts included).
  const selectable = (m: Message) => canModerate || m.userId === me;
  const sel = useSelection({ ids: shown.filter(selectable).map((m) => m.id), label: bulk.list, longPressMs: 500 });

  async function load(initial = false) {
    try {
      const after = initial ? "" : last.current;
      const response = await fetch(`/api/groups/${groupId}/messages${after ? `?after=${encodeURIComponent(after)}` : ""}`);
      if (!response.ok) return;
      const data = (await response.json()) as { messages: Message[] };
      if (data.messages.length === 0) return;
      last.current = data.messages[data.messages.length - 1].createdAt;
      // Somebody else wrote while the chat was open.
      if (!initial && data.messages.some((m) => m.userId !== me)) cue("toast");
      setMessages((current) => {
        const known = new Set(current.map((m) => m.id));
        return initial ? data.messages : [...current, ...data.messages.filter((m) => !known.has(m.id))];
      });
    } catch {
      // try again on the next tick
    }
  }

  useEffect(() => {
    void load(true);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 4000);
    return () => clearInterval(timer);
  }, [groupId]);

  useEffect(() => {
    // Our list of correct words is a French one.
    if (learnt === "fr") void checkSpelling(messages);
  }, [messages]);

  /** Ask the server about the French messages not checked yet, up to 50 at a time; a failure retries on the next change. */
  async function checkSpelling(current: Message[]) {
    for (;;) {
      const batch = messagesToCheck(current, spellAsked);
      if (batch.length === 0) return;
      batch.forEach((m) => spellAsked.add(m.id));
      try {
        const response = await fetch("/api/chat/spell", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ texts: batch.map((m) => m.body) }),
        });
        if (!response.ok) throw new Error("spell");
        const data = (await response.json()) as { results: SpellIssue[][] };
        setSpell((known) => {
          const next = { ...known };
          batch.forEach((m, i) => {
            next[m.id] = Array.isArray(data.results[i]) ? data.results[i] : [];
          });
          return next;
        });
      } catch {
        batch.forEach((m) => spellAsked.delete(m.id));
        return;
      }
    }
  }

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" });
  }, [messages.length]);

  const popOpen = popover !== null;
  const closePopover = () => {
    setPopover(null);
    const button = wordButtonRef.current;
    if (button?.isConnected) button.focus();
  };

  useEffect(() => {
    if (!popOpen) return;
    popRef.current?.focus();
  }, [popKey]);

  useEffect(() => {
    if (!popOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closePopover();
        return;
      }
      if (event.key !== "Tab" || !popRef.current) return;
      const focusable = Array.from(
        popRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === popRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      if (popRef.current?.contains(target)) return;
      if (target.closest(".chat-word")) return;
      closePopover();
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [popOpen]);

  async function send(event: Event) {
    event.preventDefault();
    const text = body.trim();
    if (!text) return;
    setError("");
    try {
      const response = await fetch(`/api/groups/${groupId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: text }),
      });
      const data = (await response.json()) as { message?: Message; error?: string };
      if (!response.ok || !data.message) {
        const raw = data.error ?? "";
        const combinedChallenge =
          raw === "Only the owner or a moderator can start a challenge, and the group needs shared words." ||
          raw === "Solo el dueño o un moderador puede lanzar un reto, y el grupo necesita palabras compartidas.";
        const challengeError = combinedChallenge
          ? canModerate
            ? t.challengeNeedWords
            : t.challengeNeedPermission
          : raw;
        setError(challengeError || t.sendFailed);
        return;
      }
      setBody("");
      last.current = data.message.createdAt;
      cue("sent");
      setMessages((current) => [...current, data.message!]);
    } catch {
      setError(t.sendFailed);
    }
  }

  /** Send a delete batch. Messages leave the list only when the server says so; on failure they come back. */
  async function sendDelete(ids: string[], keepalive = false) {
    if (ids.length === 0) return;
    ids.forEach((id) => inflight.current.add(id));
    refresh();
    try {
      const result = await postJson<{ done: string[] }>(
        `/api/groups/${groupId}/messages`,
        { op: "delete", messageIds: ids },
        bulk.deleteFailed,
        keepalive,
      );
      const gone = new Set(result.done);
      setMessages((current) => current.filter((m) => !gone.has(m.id)));
    } catch {
      toast(bulk.deleteFailed);
    } finally {
      ids.forEach((id) => inflight.current.delete(id));
      refresh();
    }
  }

  // Closing the page flushes the waiting deletes (the request outlives the page).
  useEffect(() => {
    const flush = () => void sendDelete(pending.takeAll(), true);
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, []);

  function deleteSelected() {
    const ids = [...sel.selected];
    if (ids.length === 0) return;
    sel.clear();
    const token = pending.stage(ids);
    refresh();
    cue("trash");
    toast(plural(bulk.deleted, ids.length), {
      actionLabel: ui.undo,
      timeoutMs: 6000,
      onAction: () => {
        pending.undo(token);
        refresh();
      },
      onClose: (reason) => {
        if (reason !== "action") void sendDelete(pending.take(token));
      },
    });
  }

  async function openWord(word: string, sentence: string, sentenceLang?: string, button?: HTMLButtonElement | null, typoSuggestions?: string[]) {
    if (button) wordButtonRef.current = button;
    const lang = (sentenceLang || chatLanguage(sentence, learnt)) as Lang;
    setPopover({ word, sentence, lang, meanings: null, gender: "", status: "", error: "", chosen: "" });
    setPopKey((n) => n + 1);
    setNewDeckOpen(allDecks.length === 0);
    setNewDeckName(defaultDeckName());
    setNewDeckMode(chatDeckMode(locale, latestDeckMode, learnt));
    setNewDeckError("");
    setCreatingDeck(false);
    if (typoSuggestions) {
      // A possible misspelling: offer the corrections; tapping one runs the normal lookup for it.
      setPopover((p) => (p ? { ...p, lang: "fr", typo: true, suggestions: typoSuggestions, meanings: [] } : p));
      return;
    }
    // Look the word up in its own language, using the deck's language pair when French is clicked.
    const target = allDecks.find((d) => d.id === deckId);
    const lookupMode: Mode =
      learnt === "en"
        ? lang === "en"
          ? "enes"
          : "esen"
        : lang === "fr"
          ? target && otherLang(target.mode) === "en"
            ? "fren"
            : "fres"
          : lang === "en"
            ? "enfr"
            : "esfr";
    try {
      const response = await fetch("/api/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ word, mode: lookupMode }),
      });
      const data = (await response.json()) as { word?: string; meanings?: { term: string }[]; source?: { gender: string; af?: number }; suggestions?: string[] };
      const terms = (data.meanings ?? []).map((m) => m.term).slice(0, 4);
      setPopover((p) => (p && p.word === word ? { ...p, word: data.word || word, suggestions: data.suggestions ?? [], meanings: terms, chosen: terms[0] ?? "", gender: data.source?.gender ?? "", af: data.source?.af } : p));
    } catch {
      setPopover((p) => (p ? { ...p, meanings: [], chosen: "" } : p));
    }
  }

  function itemFor(deck: DeckOption, meaning: string, current: Popover) {
    const source = MODE_LANGS[deck.mode].source;
    const clickedIsSource = current.lang === source;
    const sentence = guessLanguage(current.sentence, learnt) === learnt && current.sentence.length <= 200 ? current.sentence : "";
    return clickedIsSource
      ? { text: current.word, answer: meaning, exampleFr: sentence }
      : { text: meaning, answer: current.word, exampleFr: sentence };
  }

  async function addWordTo(deck: DeckOption, meaning: string, current: Popover) {
    setPopover((p) => (p && p.word === current.word ? { ...p, status: "adding", error: "" } : p));
    try {
      const response = await fetch(`/api/decks/${deck.id}/cards`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: [itemFor(deck, meaning, current)], enrich: true }),
      });
      if (!response.ok) {
        setPopover((p) => (p && p.word === current.word ? { ...p, status: "", error: t.addFailed } : p));
        return false;
      }
      setAdded((a) => [...a, current.word]);
      setPopover((p) => (p && p.word === current.word ? { ...p, status: "added", error: "" } : p));
      return true;
    } catch {
      setPopover((p) => (p && p.word === current.word ? { ...p, status: "", error: t.addFailed } : p));
      return false;
    }
  }

  async function addWord(meaning: string) {
    if (!popover) return;
    const deck = allDecks.find((d) => d.id === deckId);
    if (!deck) return;
    await addWordTo(deck, meaning, popover);
  }

  async function createDeckAndAdd(event: Event) {
    event.preventDefault();
    if (!popover || creatingDeck) return;
    const name = newDeckName.trim();
    if (!name) {
      setNewDeckError(t.deckNameRequired);
      return;
    }
    const meaning = popover.chosen || popover.meanings?.[0] || "";
    if (!meaning) return;
    const snapshot = popover;
    setCreatingDeck(true);
    setNewDeckError("");
    try {
      const { id } = await postJson<{ id: string }>("/api/decks", { name, mode: newDeckMode }, t.createFailed);
      const created: DeckOption = { id, name, mode: newDeckMode };
      setAllDecks((current) => [...current, created]);
      setDeckId(id);
      setNewDeckOpen(false);
      await addWordTo(created, meaning, snapshot);
    } catch (err) {
      setNewDeckError(err instanceof Error ? err.message : t.createFailed);
    } finally {
      setCreatingDeck(false);
    }
  }

  function renderBody(message: Message, plain = false) {
    const lang = chatLanguage(message.body, learnt);
    const wordLang: Lang = lang;
    const highlight = lang === "fr" || lang === "en";
    const issues = plain || lang !== "fr" ? undefined : spell[message.id];
    let offset = 0;
    return tokenize(message.body).map((token, i) => {
      const from = offset;
      offset += token.text.length;
      if (!token.isWord) return <span key={i}>{token.text}</span>;
      const issue = issues?.find((x) => x.start >= from && x.end <= offset);
      if (issue) {
        return (
          <button
            key={i}
            type="button"
            class="chat-word w-typo"
            title={t.typoLabel}
            aria-label={`${t.typoLabel}: ${token.text}`}
            onClick={(event) => void openWord(issue.word, message.body, "fr", event.currentTarget as HTMLButtonElement, issue.suggestions)}
            lang="fr"
          >
            {token.text}
          </button>
        );
      }
      const word = learnt === "en" ? englishWord(token.word) : token.word;
      const stop = lang === "en" ? EN_STOP.has(word.toLowerCase()) : isStopword(word);
      const kind = mine.has(word) || added.includes(word)
        ? "w-mine"
        : shared.has(word)
          ? "w-group"
          : highlight && word.length > 2 && !stop
            ? "w-new"
            : "";
      if (!kind || plain) return <span key={i}>{token.text}</span>;
      return (
        <button
          key={i}
          type="button"
          class={`chat-word ${kind}`}
          onClick={(event) => void openWord(word, message.body, wordLang, event.currentTarget as HTMLButtonElement)}
          lang={wordLang}
        >
          {token.text}
        </button>
      );
    });
  }

  const time = (iso: string) => new Intl.DateTimeFormat(locale === "es" ? "es-ES" : "en-GB", { hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

  return (
    <section class="panel chat-panel">
      {sel.active ? (
        <div class="card-select-bar">
          <SelectionBar count={sel.count} onExit={sel.clear} onSelectAll={sel.selectAll} allSelected={sel.allSelected} labels={ui} />
        </div>
      ) : null}
      <div class="flex items-center justify-between gap-3">
        <h2 class="font-display text-2xl">{t.title}</h2>
        {!sel.active && shown.some(selectable) ? (
          <button type="button" class="btn-quiet" data-sel-trigger onClick={() => sel.enter()}>
            {ui.select}
          </button>
        ) : null}
      </div>
      {sel.active && !canModerate ? <p class="card-select-note mt-2">{bulk.ownOnly}</p> : null}
      <div ref={list} {...sel.containerProps} class={`chat-list ${sel.containerProps.class}`} aria-live={sel.active ? undefined : "polite"}>
        {shown.length === 0 && <p class="py-6 text-center text-sm text-ink-soft">{t.empty}</p>}
        {shown.map((m) => {
          const rp = selectable(m) ? sel.rowProps(m.id) : null;
          const check =
            rp && sel.active ? (
              <span class={sel.isSelected(m.id) ? "chat-check is-on" : "chat-check"} aria-hidden="true">
                {sel.isSelected(m.id) ? <Icon name="check" size={16} /> : null}
              </span>
            ) : null;
          const member = members[m.userId];
          const own = m.userId === me;
          // Only somebody who is still here has a profile to open.
          const profile = member && !sel.active ? `/app/people/${m.userId}?in=${groupId}` : "";
          const face = <Avatar id={m.userId} member={member} fallbackName={t.someone} />;
          if (m.kind === "word") {
            return (
              <div key={m.id} {...(rp ?? {})} class={`chat-system animate-pop ${rp?.class ?? ""}`}>
                {check}
                <span class="chat-note is-star"><Icon name="star-fill" size={16} />{t.wordOfDay}</span>
                <span lang={chatLanguage(m.body, learnt)}>{renderBody(m, sel.active)}</span>
              </div>
            );
          }
          if (m.kind === "challenge") {
            return (
              <div key={m.id} {...(rp ?? {})} class={`chat-system animate-pop ${rp?.class ?? ""}`}>
                {check}
                <span class="chat-note"><Icon name="trophy" size={18} />{fmt(t.challenge, { title: m.body })}</span>
                <a class="btn-primary btn-sm sel-hide" href={`/app/study/play?challenge=${m.refId}`}>{t.play}</a>
              </div>
            );
          }
          return (
            <div key={m.id} {...(rp ?? {})} class={`chat-msg ${own ? "is-own" : ""} animate-pop ${rp?.class ?? ""}`}>
              {check}
              {!own && (profile ? <a class="chat-face" href={profile} aria-hidden="true" tabIndex={-1}>{face}</a> : face)}
              <div class="chat-bubble">
                {!own && (profile ? <a class="chat-author" href={profile}>{member!.name}</a> : <p class="chat-author">{member?.name ?? t.someone}</p>)}
                <p class="whitespace-pre-wrap break-words">{renderBody(m, sel.active)}</p>
                <p class="chat-time">{time(m.createdAt)}</p>
              </div>
            </div>
          );
        })}
      </div>

      {sel.active ? (
        <ActionBar
          actions={[{ id: "delete", label: bulk.delete, icon: <Icon name="trash" />, onSelect: deleteSelected, destructive: true, disabled: sel.count === 0 }]}
          labels={ui}
        />
      ) : null}

      {popover && (() => {
        // The article was looked up for the first meaning: next to another one it could be the wrong one. (The says nothing.)
        const shown = learnt === "en" || popover.typo || popover.chosen !== (popover.meanings?.[0] ?? "")
          ? null
          : sideArticle({ word: popover.word, lang: popover.lang, gender: popover.gender === "m" || popover.gender === "f" ? popover.gender : "", pos: popover.af ? "noun" : "", af: popover.af ?? 0 });
        const article = shown?.article ?? "";
        const joiner = article && !article.endsWith("'") ? " " : "";
        return (
        <div class="word-popover animate-pop" role="dialog" aria-label={fmt(t.addTitle, { word: popover.word })} ref={popRef} tabIndex={-1}>
          <div class="flex items-start justify-between gap-3">
            <p class="font-display text-xl" lang={popover.lang}>
              {article && <span class={shown?.gender ? `g-${shown.gender}` : ""}>{article}</span>}{joiner}
              {popover.word}
            </p>
            <button type="button" class="btn-round" onClick={closePopover} aria-label={t.close} title={t.close}><Icon name="close" size={20} /></button>
          </div>
          {popover.typo && <p class="mt-1 text-xs text-ink-soft">{t.typoLabel}</p>}
          {mine.has(popover.word) && <p class="mt-1 text-xs text-sage-deep">{t.already}</p>}
          {!mine.has(popover.word) && shared.has(popover.word) && <p class="mt-1 text-xs text-ink-soft">{t.inGroup}</p>}
          {popover.meanings === null ? (
            <p class="mt-2 text-sm text-ink-soft">{t.loading}</p>
          ) : popover.meanings.length === 0 ? (
            <div class="mt-2 text-sm text-ink-soft">
              {popover.suggestions && popover.suggestions.length > 0 ? (
                <div role="group" aria-label={t.didYouMean}>
                  <p>{t.didYouMean}</p>
                  <div class="mt-2 flex flex-wrap gap-2">
                    {popover.suggestions.map((suggestion) => (
                      <button key={suggestion} type="button" class="word-chip" lang={popover.lang} onClick={() => void openWord(suggestion, popover.sentence, popover.lang)}>
                        {suggestion}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <p>{popover.typo ? t.typoNotFound : t.noMeaning}</p>
              )}
            </div>
          ) : popover.status === "added" ? (
            <p class="mt-2 text-sm text-sage-deep"><span class="with-sign"><Icon name="check" size={18} />{t.added}</span></p>
          ) : (
            <div class="mt-3">
              {allDecks.length > 0 && (
                <label class="block text-xs text-ink-soft">
                  {t.toDeck}
                  <select
                    class="input mt-1"
                    value={newDeckOpen ? NEW_DECK : deckId}
                    onChange={(e) => {
                      const value = (e.currentTarget as HTMLSelectElement).value;
                      if (value === NEW_DECK) {
                        setNewDeckOpen(true);
                        setNewDeckError("");
                        if (!newDeckName.trim()) setNewDeckName(defaultDeckName());
                      } else {
                        setNewDeckOpen(false);
                        setNewDeckError("");
                        setDeckId(value);
                      }
                    }}
                  >
                    {allDecks.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                    <option value={NEW_DECK}>{t.newDeckOption}</option>
                  </select>
                </label>
              )}
              {newDeckOpen ? (
                <form class="mt-3" onSubmit={createDeckAndAdd}>
                  <label class="block text-xs text-ink-soft">
                    {t.deckName}
                    <input
                      class="input mt-1"
                      value={newDeckName}
                      maxLength={80}
                      required
                      onInput={(e) => setNewDeckName((e.currentTarget as HTMLInputElement).value)}
                    />
                  </label>
                  {learnt === "fr" && (
                    <label class="mt-2 block text-xs text-ink-soft">
                      {t.direction}
                      <select
                        class="input mt-1"
                        value={newDeckMode}
                        onChange={(e) => setNewDeckMode((e.currentTarget as HTMLSelectElement).value as Mode)}
                      >
                        <option value="fres">{t.dirFres}</option>
                        <option value="fren">{t.dirFren}</option>
                      </select>
                    </label>
                  )}
                  <div class="mt-3 flex flex-wrap gap-2">
                    {popover.meanings.map((meaning) => (
                      <button
                        key={meaning}
                        type="button"
                        class={`word-chip ${popover.chosen === meaning ? "is-picked" : ""}`}
                        onClick={() => setPopover((p) => (p ? { ...p, chosen: meaning } : p))}
                        disabled={creatingDeck || popover.status === "adding"}
                      >
                        {meaning}
                      </button>
                    ))}
                  </div>
                  <button type="submit" class="btn-primary btn-sm mt-3" disabled={creatingDeck || popover.status === "adding" || !newDeckName.trim()}>
                    {creatingDeck ? t.creating : t.createAndAdd}
                  </button>
                  {newDeckError && <p class="notice notice-error mt-2" role="alert">{newDeckError}</p>}
                </form>
              ) : (
                <div class="mt-3 flex flex-wrap gap-2">
                  {popover.meanings.map((meaning) => (
                    <button key={meaning} type="button" class="word-chip" onClick={() => void addWord(meaning)} disabled={popover.status === "adding"}>
                      <Icon name="plus" size={14} />{meaning}
                    </button>
                  ))}
                </div>
              )}
              {popover.error && <p class="notice notice-error mt-2" role="alert">{popover.error}</p>}
            </div>
          )}
        </div>
        );
      })()}

      {/* Only they can start one. */}
      {canModerate && <p class="chat-reto-hint">{t.retoHint}</p>}
      <form class="chat-composer flex gap-2" onSubmit={send}>
        <input
          class="input"
          value={body}
          maxLength={1000}
          onInput={(e) => setBody((e.currentTarget as HTMLInputElement).value)}
          placeholder={t.placeholder}
          aria-label={t.placeholder}
        />
        <button class="btn-primary chat-send" type="submit" disabled={!body.trim()} aria-label={t.send} title={t.send}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
        </button>
      </form>
      {error && <p class="notice notice-error" role="alert">{error}</p>}
    </section>
  );
}
