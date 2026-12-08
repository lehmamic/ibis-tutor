// GoalBookSessions.ts – The unit of work part of a goal repository: inside a command the same book every time,
// saved when the command succeeds (only the files that changed). Where the files live is up to the subclass.
import type { IGoalRepository } from "../../application/abstractions/IGoalRepository.ts";
import type { DomainEvent } from "../../domain/DomainEvent.ts";
import { GoalBook, type GoalFiles } from "../../domain/goals/GoalBook.ts";

export type GoalFileName = keyof GoalFiles;
const FILES: GoalFileName[] = ["appointments", "goals", "plan"]; // an appointment before the goal that points to it

type Session = { book: GoalBook; saved: Record<GoalFileName, string> } | null;

const snapshot = (files: GoalFiles): Record<GoalFileName, string> =>
  ({ goals: JSON.stringify(files.goals), plan: JSON.stringify(files.plan), appointments: JSON.stringify(files.appointments) });

export abstract class GoalBookSessions implements IGoalRepository {
  readonly #sessions = new Map<string, Session>();

  protected abstract readFiles(kidId: string): Promise<GoalFiles>;
  protected abstract writeFile<N extends GoalFileName>(kidId: string, name: N, content: GoalFiles[N]): Promise<void>;

  begin(kidId: string): void {
    if (this.#sessions.has(kidId)) throw new Error(`A unit of work for ${kidId} is open already`);
    this.#sessions.set(kidId, null);
  }

  async load(kidId: string): Promise<GoalBook> {
    if (!this.#sessions.has(kidId)) throw new Error("Goals are loaded for a change only inside a command (UnitOfWork)");
    const open = this.#sessions.get(kidId);
    if (open) return open.book;
    const files = await this.readFiles(kidId);
    const session = { saved: snapshot(files), book: GoalBook.restore(kidId, files) };
    this.#sessions.set(kidId, session);
    return session.book;
  }

  async read(kidId: string): Promise<GoalBook> {
    return GoalBook.restore(kidId, await this.readFiles(kidId));
  }

  async commit(kidId: string): Promise<DomainEvent[]> {
    const session = this.#sessions.get(kidId);
    if (!session) return [];
    const files = session.book.toFiles();
    const now = snapshot(files);
    for (const name of FILES) if (now[name] !== session.saved[name]) await this.writeFile(kidId, name, files[name]);
    session.saved = now;
    return session.book.takeEvents();
  }

  end(kidId: string): void {
    this.#sessions.delete(kidId);
  }
}
