import { useState } from "preact/hooks";
import { fmt, plural, type Dict } from "../i18n";
import { avatarFor } from "../lib/avatar";
import { refresh } from "../lib/go";
import { cue } from "../lib/sfx";
import type { SharedStreak, WeekDay } from "../lib/shared-streaks";
import AvatarSvg from "./AvatarSvg";
import { DayMark } from "./PairMarks";
import { type StreakLabels, todayLine } from "./StreakStrip";
import { postJson } from "./ui/api";
import { ConfirmSheet } from "./ui/ConfirmSheet";
import { Icon } from "./ui/icons";
import { toast } from "./ui/toast";

interface Who {
  key: string;
  /** Shown name, never empty. */
  name: string;
}

/** A request about the streak with one person; the page then shows how it stands now. */
function useStreak(who: Who, p: Dict["people"]) {
  const [busy, setBusy] = useState(false);
  const send = async (op: "ask" | "nudge" | "end", done: (reached: boolean) => void) => {
    setBusy(true);
    try {
      done((await postJson<{ reached: boolean }>(`/api/people/${who.key}`, { op }, p.failed)).reached);
      refresh();
    } catch (problem) {
      toast(problem instanceof Error ? problem.message : p.failed);
    } finally {
      setBusy(false);
    }
  };
  return { busy, send };
}

/** On a profile, before there is a shared streak: the button, or the invitation on its way. */
export function StreakStart({ who, sent, labels: l }: { who: Who; sent: boolean; labels: StreakLabels }) {
  const { busy, send } = useStreak(who, l.p);
  if (sent) {
    return (
      <div class="pair-waiting">
        <span class="pair-sent"><Icon name="check" size={18} />{l.p.sent}</span>
        <p>{l.p.sentHint}</p>
      </div>
    );
  }
  return (
    <button type="button" class="btn-primary w-full" disabled={busy} onClick={() => void send("ask", () => cue("sent"))}>
      <Icon name="flame" size={20} />{l.p.start}
    </button>
  );
}

/** The shared streak: its length, this week, and what is left to do today. */
export function StreakCard({ who, streak, myFace, locale, study, labels: l }: { who: Who; streak: SharedStreak; myFace: string; locale: string; study: string; labels: StreakLabels }) {
  const { p } = l;
  const { busy, send } = useStreak(who, p);
  const both = streak.me && streak.they;
  const dayName = (day: string, weekday: "narrow" | "long") =>
    new Intl.DateTimeFormat(locale === "es" ? "es-ES" : "en-GB", { weekday, timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));
  const whoOn = (day: WeekDay) => [day.me ? p.you : "", day.they ? who.name : "", day.forgiven ? p.forgivenDay : ""].filter(Boolean).join(", ") || p.nobody;
  return (
    <section class="panel" aria-label={p.shared}>
      <div class="pair-top">
        <span class="pair-duo">
          <AvatarSvg config={avatarFor(myFace, "")} size={56} decorative class="avatar" />
          <AvatarSvg config={avatarFor(streak.face, who.key)} size={56} decorative class="avatar" />
        </span>
        <div>
          <p class={`pair-length${both ? "" : " is-waiting"}`}><Icon name="flame" size={26} />{plural(l.days, streak.days)}</p>
          <p class="text-sm text-ink-soft">{p.shared}</p>
        </div>
      </div>
      <ol class="pair-week">
        {streak.week.map((day) => (
          <li key={day.day} class={day.day === streak.today ? "is-today" : undefined} aria-label={day.day > streak.today ? dayName(day.day, "long") : `${dayName(day.day, "long")}: ${whoOn(day)}`}>
            <span aria-hidden="true">{dayName(day.day, "narrow")}</span>
            <DayMark me={day.me} they={day.they} forgiven={day.forgiven} />
          </li>
        ))}
      </ol>
      {streak.week.some((day) => day.forgiven) ? <p class="pair-hint">{p.forgiven}</p> : null}
      <div class="pair-foot">
        <p>{todayLine(streak, who.name, p)}</p>
        {!streak.me ? <a class="btn-ghost btn-sm" href="/app/study">{study}</a> : null}
        {streak.me && !streak.they && streak.nudged ? <span class="pair-sent"><Icon name="check" size={16} />{p.nudged}</span> : null}
        {streak.me && !streak.they && !streak.nudged ? (
          <button
            type="button"
            class="btn-ghost btn-sm"
            disabled={busy}
            onClick={() => void send("nudge", (reached) => (reached ? cue("sent") : toast(fmt(p.nudgedQuietly, { name: who.name }))))}
          >
            {p.nudge}
          </button>
        ) : null}
      </div>
    </section>
  );
}

/** At the foot of the profile: a shared streak can be ended at any time, by either of the two. */
export function StreakEnd({ who, days, ui, labels: l }: { who: Who; days: number; ui: Dict["ui"]; labels: StreakLabels }) {
  const [asking, setAsking] = useState(false);
  const { busy, send } = useStreak(who, l.p);
  return (
    <>
      <button type="button" class="btn-quiet btn-quiet-start" disabled={busy} onClick={() => setAsking(true)}>{l.p.end}</button>
      <ConfirmSheet
        open={asking}
        onClose={() => setAsking(false)}
        onConfirm={() => void send("end", () => toast(l.p.ended))}
        title={fmt(l.p.endTitle, { name: who.name })}
        consequence={<p>{days > 0 ? fmt(l.p.endBody, { days: plural(l.days, days) }) : l.p.endBodyNew}</p>}
        confirmLabel={l.p.endConfirm}
        labels={ui}
      />
    </>
  );
}
