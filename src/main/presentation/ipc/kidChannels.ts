// kidChannels.ts – The kids:*, data:read, session:list, subjects:add and claude:avatar channels of the window.
// Each one only sends its request; the parents' lock, checks, locks and events are the behaviors' (ADR-002).
import type { Mediator } from '../../application/abstractions/Mediator.ts';
import { AddKidCommand } from '../../application/kids/commands/AddKid.ts';
import { DrawAvatarCommand } from '../../application/kids/commands/DrawAvatar.ts';
import { RemoveKidCommand } from '../../application/kids/commands/RemoveKid.ts';
import { UpdateProfileCommand } from '../../application/kids/commands/UpdateProfile.ts';
import { ListKidsQuery } from '../../application/kids/queries/ListKids.ts';
import { ListSessionsQuery } from '../../application/kids/queries/ListSessions.ts';
import { ReadKidFileQuery } from '../../application/kids/queries/ReadKidFile.ts';
import { AddSubjectCommand } from '../../application/subjects/commands/AddSubject.ts';
import { fields, id, type Register } from './channels.ts';

export function registerKidChannels(register: Register, mediator: Mediator): void {
  register('kids:list', () => mediator.send(ListKidsQuery, {}));
  register('kids:create', (kid) => mediator.send(AddKidCommand, fields(kid)));
  register('kids:update', (kidId, change) =>
    mediator.send(UpdateProfileCommand, { ...fields(change), kidId: id(kidId) }),
  );
  register('kids:delete', (kidId) => mediator.send(RemoveKidCommand, { kidId: id(kidId) }));
  register('data:read', (kidId, name, fallback) =>
    mediator.send(ReadKidFileQuery, { kidId: id(kidId), name: name as 'profile.json', fallback }),
  );
  register('session:list', (kidId) => mediator.send(ListSessionsQuery, { kidId: id(kidId) }));
  register('subjects:add', (kidId, subject) =>
    mediator.send(AddSubjectCommand, { ...fields(subject), kidId: id(kidId) }),
  );
  register('claude:avatar', (description) => mediator.send(DrawAvatarCommand, { description }));
}
