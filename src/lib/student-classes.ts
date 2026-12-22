/**
 * Student-facing class list: a thin layer over `listMyClassesAsStudent` (classes.ts), plus a cheap
 * membership check for the navigation (run on every app page, so one small query).
 */
import { ensureSchema, getDb } from "./db";
import { listMyClassesAsStudent, type StudentClass } from "./classes";

export type StudentClassSummary = StudentClass;

export function listStudentClasses(userId: string): Promise<StudentClassSummary[]> {
  return listMyClassesAsStudent(userId);
}

/** True when the user is a student in at least one active class (shows the Classes tab). */
export async function hasStudentClasses(userId: string): Promise<boolean> {
  const client = getDb();
  await ensureSchema(client);
  const result = await client.execute({
    sql: `SELECT 1 FROM group_members m JOIN groups g ON g.id = m.group_id
          WHERE m.user_id = ? AND m.role = 'member' AND g.kind = 'class' AND g.archived_at = '' LIMIT 1`,
    args: [userId],
  });
  return result.rows.length > 0;
}
