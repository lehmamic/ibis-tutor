import type { Mediator } from '../../application/abstractions/Mediator.ts';
import { AddKidCommand } from '../../application/kids/commands/AddKid.ts';
import { CancelAvatarDrawingCommand } from '../../application/kids/commands/CancelAvatarDrawing.ts';
import { DrawAvatarCommand } from '../../application/kids/commands/DrawAvatar.ts';
import { KeepAvatarCommand } from '../../application/kids/commands/KeepAvatar.ts';
import { RemoveAvatarCommand } from '../../application/kids/commands/RemoveAvatar.ts';
import { RemoveKidCommand } from '../../application/kids/commands/RemoveKid.ts';
import { UpdateProfileCommand } from '../../application/kids/commands/UpdateProfile.ts';
import { ListKidsQuery } from '../../application/kids/queries/ListKids.ts';
import { ListSessionsQuery } from '../../application/kids/queries/ListSessions.ts';
import { ReadKidFileQuery } from '../../application/kids/queries/ReadKidFile.ts';
import { AddSubjectCommand } from '../../application/subjects/commands/AddSubject.ts';
import { ChooseVoiceCommand } from '../../application/subjects/commands/ChooseVoice.ts';
import { SetListeningCommand } from '../../application/subjects/commands/SetListening.ts';
import { SetSubjectLanguagesCommand } from '../../application/subjects/commands/SetSubjectLanguages.ts';
import { fields, id, type Register } from './channels.ts';

export function registerKidChannels(register: Register, mediator: Mediator, kidAdded: (kidId: string) => void): void {
  register('kids:list', () => mediator.send(ListKidsQuery, {}));
  register('kids:create', async (kid) => {
    const profile = await mediator.send(AddKidCommand, fields(kid));
    kidAdded(profile.id);
    return profile;
  });
  register('kids:update', (kidId, change) =>
    mediator.send(UpdateProfileCommand, { ...fields(change), kidId: id(kidId) }),
  );
  register('kids:keepAvatar', (kidId, avatar) => mediator.send(KeepAvatarCommand, { kidId: id(kidId), avatar }));
  register('kids:removeAvatar', (kidId, avatarId) =>
    mediator.send(RemoveAvatarCommand, { kidId: id(kidId), avatarId: avatarId as string }),
  );
  register('kids:delete', (kidId) => mediator.send(RemoveKidCommand, { kidId: id(kidId) }));
  register('data:read', (kidId, name, fallback) =>
    mediator.send(ReadKidFileQuery, { kidId: id(kidId), name: name as 'profile.json', fallback }),
  );
  register('session:list', (kidId) => mediator.send(ListSessionsQuery, { kidId: id(kidId) }));
  register('subjects:add', (kidId, subject) =>
    mediator.send(AddSubjectCommand, { ...fields(subject), kidId: id(kidId) }),
  );
  register('subjects:setLanguages', (kidId, subjectId, tags) =>
    mediator.send(SetSubjectLanguagesCommand, { kidId: id(kidId), subjectId, tags: tags as string[] }),
  );
  register('subjects:setListening', (kidId, subjectId, on) =>
    mediator.send(SetListeningCommand, { kidId: id(kidId), subjectId, on: on === true }),
  );
  register('subjects:chooseVoice', (kidId, subjectId, choice) =>
    mediator.send(ChooseVoiceCommand, { ...fields(choice), kidId: id(kidId), subjectId, tag: fields(choice).tag }),
  );
  register('claude:avatar', (description) => mediator.send(DrawAvatarCommand, { description }));
  register('claude:avatarCancel', () => mediator.send(CancelAvatarDrawingCommand, {}));
}
