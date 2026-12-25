/** The "Estado" tab of the admin panel: a copy of the database by hand, problems marked as solved, an alert to try. */

import type { Client } from "@libsql/client";
import { logAdmin, type Outcome } from "./admin";
import { type BackupDeps, copyNow, copyStatus } from "./backup";
import { openProblems, sendTestAlert, solveProblem } from "./problems";
import type { Actor } from "./roles";

export async function runStatus(client: Client, actor: Actor, data: Record<string, unknown>, deps: Omit<BackupDeps, "client"> = {}): Promise<Outcome> {
  const all = { ...deps, client };
  switch (data.op) {
    case "copy": {
      const made = await copyNow(all);
      if (!made.ok) return made;
      await logAdmin(client, actor.email, "backup.make");
      return { ok: true, result: { copy: await copyStatus(all) } };
    }
    case "solve": {
      if (await solveProblem(client, String(data.id ?? ""), deps.now)) await logAdmin(client, actor.email, "problem.solve");
      return { ok: true, result: { problems: await openProblems(client) } };
    }
    case "test":
      return (await sendTestAlert(all)) ? { ok: true, result: { ok: true } } : { ok: false, status: 502, error: "The email could not be sent. Try again in a moment." };
    default:
      return { ok: false, status: 400, error: "Unknown action." };
  }
}
