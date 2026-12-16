import { z } from 'zod';

import type { IbisFormAnswer } from '../../../../shared/contracts/inputs.ts';
import type { IbisForm } from '../../../../shared/views/ibis.ts';
import { canonical } from '../../../domain/topics/Topic.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { saveDayTimes } from '../../goals/dayTimes.ts';
import { kidId } from '../../schemas.ts';
import { daysReply, type FormReply, missionReply, topicsReply } from '../forms.ts';
import type { IbisDeps } from '../IbisDeps.ts';
import { formAnswer } from '../ibisSchemas.ts';

const schema = z.object({ kidId, answer: formAnswer });
type Input = z.output<typeof schema>;

export const AnswerIbisFormCommand = defineCommand<true>()('AnswerIbisForm', schema);

type Saved = FormReply & { answered: NonNullable<IbisForm['answered']> };

export class AnswerIbisFormCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  async handle({ kidId, answer }: Input): Promise<true> {
    const host = await this.deps.ibis.host(kidId);
    const form = host.openForm(answer.kind);
    if (!form) throw new Error('No open form.');
    const { answered, text, shown } = await this.save(kidId, form, answer);
    await this.deps.afterCommit.run(kidId, () => host.formAnswered(form, answered, text, shown));
    return true;
  }

  private async save(kidId: string, form: IbisForm, answer: IbisFormAnswer): Promise<Saved> {
    if (answer.kind === 'days' && form.kind === 'days') {
      const allowed = new Set(form.days.filter((d) => !d.free).map((d) => d.date));
      const onlyAllowed = <T>(days: Record<string, T>) =>
        Object.fromEntries(Object.entries(days).filter(([d]) => allowed.has(d)));
      const saved = await saveDayTimes(this.deps, kidId, onlyAllowed(answer.days));
      const answered = onlyAllowed(saved);
      return { answered, ...daysReply(form, answered) };
    }
    if (answer.kind === 'topics' && form.kind === 'topics') {
      const all = (await this.deps.topics.read(kidId)).list();
      const asked = form.topics.map((t) => canonical(all, t.topic)?.id ?? t.topic);
      const ratings = await this.deps.ratings.load(kidId);
      const saved = ratings.rate(answer.levels, this.deps.clock.today(), all, asked);
      return { answered: saved, ...topicsReply(form, saved, all) };
    }
    if (answer.kind === 'mission' && form.kind === 'mission') {
      const book = await this.deps.workspace.missions.load(kidId);
      const { clock } = this.deps;
      if (answer.choice === 'yes')
        book.confirm(form.subjectId, form.mission, 'kid', { today: clock.today(), now: clock.now() });
      else book.postpone(form.subjectId, clock.today());
      return { answered: { choice: answer.choice }, ...missionReply(form, answer.choice) };
    }
    throw new Error('Wrong form.');
  }
}
