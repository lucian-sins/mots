/**
 * Delayed delete with undo (proposal §f.2): deleting cards hides them at once
 * and the request waits until the snackbar ends. This is the pure bookkeeping:
 * which batches are waiting, what is hidden, and what to send (exactly once).
 */
export class PendingDeletes {
  private batches = new Map<number, string[]>();
  private next = 1;

  /** Hide `ids` until the batch is undone or taken. Returns the batch token. */
  stage(ids: readonly string[]): number {
    const token = this.next++;
    this.batches.set(token, [...new Set(ids)]);
    return token;
  }

  /** Cancel a batch (Deshacer). Returns the ids to show again. */
  undo(token: number): string[] {
    const ids = this.batches.get(token) ?? [];
    this.batches.delete(token);
    return ids;
  }

  /** The batch's time is up: returns the ids to send, once. Empty if undone or already taken. */
  take(token: number): string[] {
    return this.undo(token);
  }

  /** Page is closing: every waiting batch is sent now. */
  takeAll(): string[] {
    const ids = [...this.batches.values()].flat();
    this.batches.clear();
    return ids;
  }

  /** Ids currently hidden because their delete is waiting. */
  hidden(): Set<string> {
    return new Set([...this.batches.values()].flat());
  }
}
