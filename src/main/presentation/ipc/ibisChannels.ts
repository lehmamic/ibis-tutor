// ibisChannels.ts – The ibis:* channels of the window: the panel on every page and a practice led by Ibis.
// Each one only sends its request.
import type { Mediator } from '../../application/abstractions/Mediator.ts';
import { ActInPracticeCommand } from '../../application/ibis/commands/ActInPractice.ts';
import { AnswerIbisFormCommand } from '../../application/ibis/commands/AnswerIbisForm.ts';
import { KidSaysCommand } from '../../application/ibis/commands/KidSays.ts';
import { OpenIbisCommand } from '../../application/ibis/commands/OpenIbis.ts';
import { SetIbisPageCommand } from '../../application/ibis/commands/SetIbisPage.ts';
import { StartIbisPracticeCommand } from '../../application/ibis/commands/StartIbisPractice.ts';
import { GetIbisViewQuery } from '../../application/ibis/queries/GetIbisView.ts';
import { id, type Register } from './channels.ts';

export function registerIbisChannels(register: Register, mediator: Mediator): void {
  register('ibis:open', (kidId, page) => mediator.send(OpenIbisCommand, { kidId: id(kidId), page }));
  register('ibis:view', (kidId) => mediator.send(GetIbisViewQuery, { kidId: id(kidId) }));
  register('ibis:say', (kidId, text, page) => mediator.send(KidSaysCommand, { kidId: id(kidId), text, page }));
  register('ibis:form', (kidId, answer) => mediator.send(AnswerIbisFormCommand, { kidId: id(kidId), answer }));
  register('ibis:page', (kidId, page) => mediator.send(SetIbisPageCommand, { kidId: id(kidId), page }));
  register('ibis:practiceStart', (kidId, start) =>
    mediator.send(StartIbisPracticeCommand, { kidId: id(kidId), start }),
  );
  register('ibis:practiceAct', (kidId, action) => mediator.send(ActInPracticeCommand, { kidId: id(kidId), action }));
}
