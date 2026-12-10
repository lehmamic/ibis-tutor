import type { Session, SessionTask } from '../kids/types.ts';

export class SessionRecord {
  readonly file: string;
  #session: Session;
  #changed = false;

  private constructor(file: string, session: Session) {
    this.file = file;
    this.#session = { ...session, tasks: session.tasks.map((t) => ({ ...t })) };
  }

  static restore(file: string, session: Session): SessionRecord {
    return new SessionRecord(file, session);
  }

  get changed(): boolean {
    return this.#changed;
  }

  clarify(task: SessionTask, stars: number): void {
    this.#session.tasks.push({ ...task });
    this.#session.total++;
    if (task.correct) {
      this.#session.correct++;
      this.#session.stars += stars;
    }
    this.#changed = true;
  }

  toFile(): Session {
    return { ...this.#session, tasks: this.#session.tasks.map((t) => ({ ...t })) };
  }
}
