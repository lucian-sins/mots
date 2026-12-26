import { useEffect, useRef, useState } from "preact/hooks";
import { fmt, formatDate, plural, translateMessage, type Dict, type Locale } from "../i18n";
import type { StudentTest } from "../lib/class-tests";
import { gradeText } from "../lib/grade-text";
import { sfx } from "../lib/sfx";
import { postTeacher as post } from "./teacher/post";
import { ConfirmSheet } from "./ui/ConfirmSheet";
import { Icon } from "./ui/icons";

interface Props {
  test: StudentTest;
  labels: Dict["classWork"];
  ui: Dict["ui"];
  locale: Locale;
  networkError: string;
}

/** Answers not handed in yet, so that a reload or a closed tab loses nothing. */
const draftKey = (id: string) => `mots-test-${id}`;

function readDraft(id: string): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(draftKey(id)) ?? "[]");
    return Array.isArray(value) ? value.map((v) => (typeof v === "string" ? v : "")) : [];
  } catch {
    return [];
  }
}

function keepDraft(id: string, answers: string[] | null) {
  try {
    if (answers) localStorage.setItem(draftKey(id), JSON.stringify(answers));
    else localStorage.removeItem(draftKey(id));
  } catch {
    // private mode: the test still works, it only cannot survive a reload
  }
}

/** A class test for its student: start, one question at a time, hand in, mark and corrections. */
export default function ClassTest({ test: initial, labels, ui, locale, networkError }: Props) {
  const [test, setTest] = useState(initial);
  const [answers, setAnswers] = useState<string[]>(() => initial.questions.map(() => ""));
  const [draft, setDraft] = useState(false);
  const [at, setAt] = useState(-1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [asking, setAsking] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const total = test.questions.length;
  const question = test.questions[at];
  const blank = answers.filter((a) => !a.trim()).length;
  const exit = `/app/groups/${test.classId}`;

  useEffect(() => {
    const kept = readDraft(initial.id);
    if (initial.state !== "open") return keepDraft(initial.id, null);
    if (kept.some(Boolean)) {
      setAnswers(initial.questions.map((_, i) => kept[i] ?? ""));
      setDraft(true);
    }
  }, []);
  useEffect(() => {
    if (test.kind === "write") field.current?.focus();
  }, [at]);

  function answer(text: string) {
    const next = answers.map((a, i) => (i === at ? text : a));
    setAnswers(next);
    keepDraft(test.id, next);
  }

  async function start() {
    if (busy) return;
    setBusy(true);
    setError("");
    const result = await post("/api/classes/work", { op: "test-start", id: test.id }, networkError);
    setBusy(false);
    if (!result.ok) return setError(translateMessage(result.error, locale));
    const first = answers.findIndex((a) => !a);
    setAt(first < 0 ? total - 1 : first);
  }

  async function finish() {
    if (busy) return;
    setBusy(true);
    setError("");
    const result = await post<{ test: StudentTest }>("/api/classes/work", { op: "test-submit", id: test.id, answers }, networkError);
    setBusy(false);
    if (!result.ok) return setError(translateMessage(result.error, locale));
    keepDraft(test.id, null);
    setTest(result.data.test);
    if ((result.data.test.grade ?? 0) >= 5) sfx.fanfare();
    scrollTo(0, 0);
  }

  const top = (
    <header class="work-top">
      <a href={exit} class="work-exit" aria-label={labels.exit}><Icon name="close" size={26} /></a>
      {question ? (
        <span class="work-bar" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={at + 1}><span style={{ width: `${((at + 1) / total) * 100}%` }}></span></span>
      ) : (
        <span class="flex-1"></span>
      )}
      {question && <span class="tabular-nums text-sm text-ink-soft">{at + 1}/{total}</span>}
    </header>
  );

  if (test.state === "done") {
    return (
      <div class="work">
        {top}
        <h1 class="font-display text-3xl">{test.title}</h1>
        <p class="work-grade" data-test-grade><span>{labels.testGrade}</span><strong>{gradeText(test.grade ?? 0, locale)}</strong><span>/ 10</span></p>
        <h2 class="mt-6 font-display text-2xl">{labels.testCorrections}</h2>
        <ul class="mt-2 divide-y divide-line">
          {test.corrected.map((c, i) => (
            <li key={i} class="flex items-start gap-3 py-3">
              <span class={`work-mark ${c.points === 1 ? "is-right" : c.points > 0 ? "is-half" : "is-wrong"}`} aria-hidden="true">{c.points === 1 ? <Icon name="check" size={16} /> : c.points > 0 ? "½" : <Icon name="close" size={16} />}</span>
              <span class="min-w-0">
                <span class="block"><span lang={c.lang}>{c.prompt}</span> → <strong lang={c.learnt}>{c.answer}</strong></span>
                {c.points < 1 && <span class="block text-sm text-ink-soft">{fmt(labels.testYours, { given: c.given || labels.testEmpty })}{c.points > 0 ? ` · ${labels.testHalf}` : ""}</span>}
              </span>
            </li>
          ))}
        </ul>
        <a class="btn-primary mt-6 w-full" href={exit}>{labels.backToClass}</a>
      </div>
    );
  }
  if (!question) {
    return (
      <div class="work">
        {top}
        <div class="work-center">
          <h1 class="font-display text-4xl">{test.title}</h1>
          {test.state === "closed" ? (
            <p class="text-ink-soft">{labels.testClosed}</p>
          ) : (
            <>
              <p class="text-ink-soft">
                {[labels.test, plural(labels.testCount, total), labels.testOnce].join(" · ")}
                {test.dueAt && <span class="block first-letter:uppercase">{fmt(labels.due, { date: formatDate(test.dueAt, locale) })}</span>}
              </p>
              <p>{test.kind === "write" ? labels.testIntroWrite : labels.testIntroChoice}</p>
              {error && <p class="admin-error" role="alert">{error}</p>}
              <button type="button" class="btn-primary" disabled={busy} onClick={() => void start()}>{draft ? labels.testContinue : labels.testStart}</button>
            </>
          )}
        </div>
      </div>
    );
  }
  const last = at === total - 1;
  const forward = () => (last ? setAsking(true) : setAt(at + 1));
  return (
    <div class="work">
      {top}
      <form class="work-question" onSubmit={(event) => { event.preventDefault(); forward(); }}>
        <p class="text-ink-soft">{labels.testAsk}</p>
        <h1 class="work-prompt" lang={question.lang}>{question.prompt}</h1>
        {test.kind === "write" ? (
          <input
            ref={field}
            class="input work-input"
            lang={question.learnt}
            value={answers[at]}
            maxLength={200}
            placeholder={labels.testPlaceholder}
            aria-label={labels.testPlaceholder}
            autocomplete="off"
            autocapitalize="off"
            autocorrect="off"
            spellcheck={false}
            onInput={(e) => answer((e.currentTarget as HTMLInputElement).value)}
          />
        ) : (
          <div class="work-options" role="radiogroup" aria-label={labels.testAsk}>
            {question.options.map((option) => (
              <button type="button" key={option} role="radio" aria-checked={answers[at] === option} class="work-option" lang={question.learnt} onClick={() => answer(option)}>{option}</button>
            ))}
          </div>
        )}
        {error && <p class="admin-error" role="alert">{error}</p>}
        <div class="work-steps">
          <button type="button" class="btn-ghost" disabled={at === 0} onClick={() => setAt(at - 1)}>{labels.testBack}</button>
          <button type="submit" class="btn-primary" disabled={busy}>{last ? labels.testFinish : labels.testNext}</button>
        </div>
      </form>
      <ConfirmSheet
        open={asking}
        onClose={() => setAsking(false)}
        onConfirm={() => void finish()}
        title={labels.testFinishTitle}
        consequence={<p>{blank > 0 ? `${plural(labels.testBlank, blank)} ` : ""}{labels.testFinishBody}</p>}
        confirmLabel={labels.testFinish}
        labels={ui}
      />
    </div>
  );
}
