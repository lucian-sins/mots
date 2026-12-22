/**
 * Student-facing class list. Uses the Builder's `listMyClassesAsStudent`
 * contract when present (standalone export or ClassRepo method) and falls back
 * to filtering the user's groups by kind === "class" until that lands.
 */
import * as classesModule from "./classes";
import { getClasses } from "./classes";
import { getGroups } from "./groups";

export interface StudentClassNextDue {
  deckId: string;
  deckName: string;
  dueAt: string;
}

export interface StudentClassSummary {
  id: string;
  name: string;
  emoji: string;
  color: string;
  level: string;
  schedule: string;
  term: string;
  teacherName: string;
  memberCount: number;
  nextDue: StudentClassNextDue | null;
  weekXp: number;
  weeklyGoal: number;
}

type LoaderResult =
  | StudentClassSummary[]
  | { ok: true; value: StudentClassSummary[] }
  | { ok: false; error: string };
type Loader = (userId: string) => Promise<LoaderResult> | LoaderResult;

function toSummary(raw: Partial<StudentClassSummary>): StudentClassSummary | null {
  if (!raw || typeof raw.id !== "string" || typeof raw.name !== "string") return null;
  const due = raw.nextDue;
  return {
    id: raw.id,
    name: raw.name,
    emoji: String(raw.emoji ?? ""),
    color: String(raw.color ?? ""),
    level: String(raw.level ?? ""),
    schedule: String(raw.schedule ?? ""),
    term: String(raw.term ?? ""),
    teacherName: String(raw.teacherName ?? ""),
    memberCount: Number(raw.memberCount ?? 0),
    nextDue:
      due && typeof due.deckName === "string"
        ? { deckId: String(due.deckId ?? ""), deckName: due.deckName, dueAt: String(due.dueAt ?? "") }
        : null,
    weekXp: Number(raw.weekXp ?? 0),
    weeklyGoal: Number(raw.weeklyGoal ?? 0),
  };
}

function toList(result: LoaderResult): StudentClassSummary[] {
  const raw = Array.isArray(result)
    ? result
    : result && typeof result === "object" && "ok" in result && result.ok
      ? result.value
      : [];
  if (!Array.isArray(raw)) return [];
  return raw.map(toSummary).filter((item): item is StudentClassSummary => item !== null);
}

export async function listStudentClasses(userId: string): Promise<StudentClassSummary[]> {
  // Lookup by entries keeps the build clean until the Builder's export exists.
  const exported = Object.entries(classesModule).find(
    ([key, value]) => key === "listMyClassesAsStudent" && typeof value === "function",
  )?.[1];
  if (typeof exported === "function") {
    return toList(await (exported as Loader)(userId));
  }
  const repo = getClasses() as unknown as Record<string, unknown>;
  const method = repo["listMyClassesAsStudent"];
  if (typeof method === "function") {
    return toList(await (method as Loader).call(repo, userId));
  }
  // Local fallback until the Builder's student loader is merged.
  const groups = await getGroups().listGroups(userId);
  return groups
    .filter((group) => group.kind === "class")
    .map((group) => ({
      id: group.id,
      name: group.name,
      emoji: group.emoji,
      color: group.color,
      level: group.level,
      schedule: group.schedule,
      term: group.term,
      teacherName: "",
      memberCount: group.memberCount,
      nextDue: null,
      weekXp: 0,
      weeklyGoal: group.weeklyGoal,
    }));
}
