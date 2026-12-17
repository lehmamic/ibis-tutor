import type { Session, SessionTask } from '../kids/types.ts';
import { labelText } from '../practice/mathLabels.ts';
import type { Diagnosis } from '../practice/types.ts';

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
    this.add([task], stars);
  }

  // Why stars only with a right answer: a wrong answer adds no stars, like during practice.
  add(tasks: readonly SessionTask[], stars: number): void {
    const right = tasks.filter((t) => t.correct).length;
    this.#session.tasks.push(...tasks.map((t) => ({ ...t })));
    this.#session.total += tasks.length;
    this.#session.correct += right;
    if (right) this.#session.stars += stars;
    this.#changed = true;
  }

  diagnose(found: readonly { n: number; diagnosis: Diagnosis }[]): void {
    for (const { n, diagnosis } of found) {
      const task = this.#session.tasks.find((t) => t.n === n && !t.correct);
      if (!task) continue;
      task.diagnosis = diagnosis;
      task.tag = labelText(diagnosis.label) ?? task.tag;
      this.#changed = true;
    }
  }

  toFile(): Session {
    return { ...this.#session, tasks: this.#session.tasks.map((t) => ({ ...t })) };
  }
}
