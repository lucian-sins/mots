import { useEffect, useState } from "preact/hooks";
import { fmt, plural, type Dict } from "../i18n";
import { avatarFor } from "../lib/avatar";
import { cue } from "../lib/sfx";
import type { Candidate, SharedStreak } from "../lib/shared-streaks";
import AvatarSvg from "./AvatarSvg";
import { PairRing } from "./PairMarks";
import { postJson } from "./ui/api";
import { Icon } from "./ui/icons";
import { Sheet } from "./ui/Sheet";

export interface StreakLabels {
  p: Dict["people"];
  days: Dict["plurals"]["days"];
  someone: string;
  close: string;
}

/** What is left to do today, in words: the ring says it with its two halves. */
export function todayLine({ me, they }: { me: boolean; they: boolean }, name: string, p: Dict["people"]): string {
  if (me && they) return p.both;
  if (me) return fmt(p.theyMissing, { name });
  return they ? p.iMissing : p.bothMissing;
}

/** The shared streaks, on the home page: everybody's face in the ring of today, and a place for one more. */
export default function StreakStrip({ streaks, max, labels: l }: { streaks: SharedStreak[]; max: number; labels: StreakLabels }) {
  const [inviting, setInviting] = useState(false);
  return (
    // Four and the place for one more, or five: narrower on a phone.
    <section class={streaks.length >= 4 ? "pairs is-full" : "pairs"} aria-label={l.p.sharedAll}>
      {streaks.map((streak) => {
        const name = streak.name || l.someone;
        return (
          <a key={streak.key} class="pair" href={`/app/people/${streak.key}`} aria-label={`${name}: ${plural(l.days, streak.days)}. ${todayLine(streak, name, l.p)}`}>
            <span class="pair-ring">
              <PairRing me={streak.me} they={streak.they} />
              <AvatarSvg config={avatarFor(streak.face, streak.key)} size={52} decorative class="avatar" />
            </span>
            <span class="pair-name">{name}</span>
            <span class={`pair-days${streak.me && streak.they ? "" : " is-waiting"}`}><Icon name="flame" size={17} />{streak.days}</span>
          </a>
        );
      })}
      {streaks.length < max ? (
        <button type="button" class="pair" onClick={() => setInviting(true)}>
          <span class="pair-add"><Icon name="plus" size={22} /></span>
          <span class="pair-name">{l.p.invite}</span>
        </button>
      ) : null}
      <InviteSheet open={inviting} onClose={() => setInviting(false)} max={max} labels={l} />
    </section>
  );
}

/** "Invitar a una racha": the people of one's classes and groups. */
function InviteSheet({ open, onClose, max, labels: l }: { open: boolean; onClose: () => void; max: number; labels: StreakLabels }) {
  const [people, setPeople] = useState<Candidate[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  useEffect(() => {
    if (!open) return;
    let here = true;
    setError("");
    fetch("/api/people")
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error())))
      .then((data: { people: Candidate[] }) => here && setPeople(data.people))
      .catch(() => here && setError(l.p.failed));
    return () => {
      here = false;
    };
  }, [open]);

  async function invite(person: Candidate) {
    setBusy(person.key);
    setError("");
    try {
      await postJson(`/api/people/${person.key}`, { op: "ask" }, l.p.failed);
      cue("sent");
      setPeople((now) => now && now.map((one) => (one.key === person.key ? { ...one, sent: true } : one)));
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : l.p.failed);
    } finally {
      setBusy("");
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={l.p.inviteTitle} closeLabel={l.close}>
      <p class="text-ink-soft">{fmt(l.p.inviteIntro, { n: max })}</p>
      {error ? <p class="notice notice-error" role="alert">{error}</p> : null}
      {people === null ? (error ? null : <p class="mt-5 min-h-24 text-ink-soft" role="status">{l.p.loading}</p>) : null}
      {people?.length === 0 ? <p class="mt-5">{l.p.inviteNobody}</p> : null}
      {people && people.length > 0 ? (
        <ul class="pair-people">
          {people.map((person) => {
            const name = person.name || l.someone;
            return (
              <li key={person.key}>
                <AvatarSvg config={avatarFor(person.face, person.key)} size={40} decorative class="avatar" />
                <span class="min-w-0 flex-1">
                  <span class="block truncate font-medium">{name}</span>
                  <span class="block truncate text-sm text-ink-soft">{person.place}</span>
                </span>
                {person.sent ? (
                  <span class="pair-sent"><Icon name="check" size={16} />{l.p.inviteSent}</span>
                ) : (
                  <button type="button" class="btn-ghost btn-sm" aria-label={`${l.p.invite}: ${name}`} disabled={busy !== ""} onClick={() => void invite(person)}>{l.p.invite}</button>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
    </Sheet>
  );
}
