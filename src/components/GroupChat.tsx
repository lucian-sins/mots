import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { type Dict, fmt } from "../i18n";
import { avatarFor } from "../lib/avatar";
import AvatarSvg from "./AvatarSvg";
import { guessLanguage, isStopword, tokenize } from "../lib/french";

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
  mode: "esfr" | "fres";
}

interface Props {
  groupId: string;
  me: string;
  canModerate: boolean;
  members: Record<string, Member>;
  myWords: string[];
  groupWords: string[];
  decks: DeckOption[];
  labels: Dict["chat"];
  locale: string;
}

interface Popover {
  word: string;
  sentence: string;
  meanings: string[] | null;
  gender: string;
  status: "" | "adding" | "added";
}

function Avatar({ id, member }: { id: string; member?: Member }) {
  const name = member?.name ?? id;
  if (id === "mots") {
    return (
      <span class="avatar avatar-initials" style={{ width: 30, height: 30, fontSize: 12, background: "#1e1b16" }} title={name}>
        M
      </span>
    );
  }
  return <AvatarSvg config={avatarFor(member?.avatar, id)} size={30} title={name} class="avatar" />;
}

export default function GroupChat({ groupId, me, canModerate, members, myWords, groupWords, decks, labels: t, locale }: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [popover, setPopover] = useState<Popover | null>(null);
  const [deckId, setDeckId] = useState(decks[0]?.id ?? "");
  const mine = useMemo(() => new Set(myWords.map((w) => w.toLowerCase())), [myWords]);
  const shared = useMemo(() => new Set(groupWords.map((w) => w.toLowerCase())), [groupWords]);
  const [added, setAdded] = useState<string[]>([]);
  const list = useRef<HTMLDivElement>(null);
  const last = useRef("");

  async function load(initial = false) {
    try {
      const after = initial ? "" : last.current;
      const response = await fetch(`/api/groups/${groupId}/messages${after ? `?after=${encodeURIComponent(after)}` : ""}`);
      if (!response.ok) return;
      const data = (await response.json()) as { messages: Message[] };
      if (data.messages.length === 0) return;
      last.current = data.messages[data.messages.length - 1].createdAt;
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
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" });
  }, [messages.length]);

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
        setError(data.error ?? t.sendFailed);
        return;
      }
      setBody("");
      last.current = data.message.createdAt;
      setMessages((current) => [...current, data.message!]);
    } catch {
      setError(t.sendFailed);
    }
  }

  async function remove(id: string) {
    await fetch(`/api/groups/${groupId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "delete", messageId: id }),
    });
    setMessages((current) => current.filter((m) => m.id !== id));
  }

  async function openWord(word: string, sentence: string) {
    setPopover({ word, sentence, meanings: null, gender: "", status: "" });
    try {
      const response = await fetch("/api/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ word, mode: "fres" }),
      });
      const data = (await response.json()) as { meanings?: { term: string }[]; source?: { gender: string } };
      setPopover((p) => p && p.word === word ? { ...p, meanings: (data.meanings ?? []).map((m) => m.term).slice(0, 4), gender: data.source?.gender ?? "" } : p);
    } catch {
      setPopover((p) => (p ? { ...p, meanings: [] } : p));
    }
  }

  async function addWord(meaning: string) {
    if (!popover) return;
    const deck = decks.find((d) => d.id === deckId);
    if (!deck) return;
    setPopover({ ...popover, status: "adding" });
    const frenchIsText = deck.mode === "fres";
    const sentence = guessLanguage(popover.sentence) === "fr" && popover.sentence.length <= 200 ? popover.sentence : "";
    const item = frenchIsText
      ? { text: popover.word, answer: meaning, sourceGender: popover.gender, exampleFr: sentence }
      : { text: meaning, answer: popover.word, targetGender: popover.gender, exampleFr: sentence };
    const response = await fetch(`/api/decks/${deck.id}/cards`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: [item], enrich: true }),
    });
    if (response.ok) {
      setAdded((a) => [...a, popover.word]);
      setPopover({ ...popover, status: "added" });
    } else {
      setPopover({ ...popover, status: "" });
    }
  }

  function renderBody(message: Message) {
    const french = guessLanguage(message.body) === "fr";
    return tokenize(message.body).map((token, i) => {
      if (!token.isWord) return <span key={i}>{token.text}</span>;
      const word = token.word;
      const kind = mine.has(word) || added.includes(word)
        ? "w-mine"
        : shared.has(word)
          ? "w-group"
          : french && word.length > 2 && !isStopword(word)
            ? "w-new"
            : "";
      if (!kind) return <span key={i}>{token.text}</span>;
      return (
        <button key={i} type="button" class={`chat-word ${kind}`} onClick={() => void openWord(word, message.body)} lang="fr">
          {token.text}
        </button>
      );
    });
  }

  const time = (iso: string) => new Intl.DateTimeFormat(locale === "es" ? "es-ES" : "en-GB", { hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

  return (
    <section class="panel chat-panel">
      <h2 class="font-display text-2xl">{t.title}</h2>
      <p class="mt-1 text-xs text-ink-soft">{t.legend}</p>
      <div ref={list} class="chat-list" aria-live="polite">
        {messages.length === 0 && <p class="py-6 text-center text-sm text-ink-soft">{t.empty}</p>}
        {messages.map((m) => {
          const member = members[m.userId];
          const own = m.userId === me;
          if (m.kind === "word") {
            return (
              <div key={m.id} class="chat-system animate-pop">
                <span class="chip">⭐ {t.wordOfDay}</span> <span lang="fr">{renderBody(m)}</span>
              </div>
            );
          }
          if (m.kind === "challenge") {
            return (
              <div key={m.id} class="chat-system animate-pop">
                🏆 {fmt(t.challenge, { title: m.body })}{" "}
                <a class="btn-primary btn-sm ml-2" href={`/app/study/play?challenge=${m.refId}`}>{t.play}</a>
              </div>
            );
          }
          return (
            <div key={m.id} class={`chat-msg ${own ? "is-own" : ""} animate-pop`}>
              {!own && <Avatar id={m.userId} member={member} />}
              <div class="chat-bubble">
                {!own && <p class="chat-author">{member?.name ?? m.userId}</p>}
                <p class="whitespace-pre-wrap break-words">{renderBody(m)}</p>
                <p class="chat-time">
                  {time(m.createdAt)}
                  {(own || canModerate) && (
                    <button type="button" class="ml-2 underline-offset-2 hover:underline" onClick={() => void remove(m.id)}>
                      {t.delete}
                    </button>
                  )}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {popover && (
        <div class="word-popover animate-pop" role="dialog" aria-label={fmt(t.addTitle, { word: popover.word })}>
          <div class="flex items-start justify-between gap-3">
            <p class="font-display text-xl" lang="fr">
              {popover.gender && <span class={`g-${popover.gender}`}>{popover.gender === "m" ? "le " : "la "}</span>}
              {popover.word}
            </p>
            <button type="button" class="text-sm text-ink-soft" onClick={() => setPopover(null)} aria-label={t.close}>✕</button>
          </div>
          {mine.has(popover.word) && <p class="mt-1 text-xs text-sage-deep">{t.already}</p>}
          {!mine.has(popover.word) && shared.has(popover.word) && <p class="mt-1 text-xs text-ink-soft">{t.inGroup}</p>}
          {popover.meanings === null ? (
            <p class="mt-2 text-sm text-ink-soft">{t.loading}</p>
          ) : popover.meanings.length === 0 ? (
            <p class="mt-2 text-sm text-ink-soft">{t.noMeaning}</p>
          ) : popover.status === "added" ? (
            <p class="mt-2 text-sm text-sage-deep">{t.added}</p>
          ) : decks.length === 0 ? (
            <p class="mt-2 text-sm text-ink-soft">{t.noDecks}</p>
          ) : (
            <div class="mt-3">
              <label class="block text-xs text-ink-soft">
                {t.toDeck}
                <select class="input mt-1" value={deckId} onChange={(e) => setDeckId((e.currentTarget as HTMLSelectElement).value)}>
                  {decks.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </label>
              <div class="mt-3 flex flex-wrap gap-2">
                {popover.meanings.map((meaning) => (
                  <button key={meaning} type="button" class="word-chip" onClick={() => void addWord(meaning)} disabled={popover.status === "adding"}>
                    + {meaning}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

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
