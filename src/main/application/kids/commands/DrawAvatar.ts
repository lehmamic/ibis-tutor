import { z } from 'zod';

import type { AvatarAnswer } from '../../../../shared/views/setup.ts';
import type { AvatarOrder } from '../../abstractions/IClaudeWork.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { text } from '../../schemas.ts';
import type { KidDeps } from '../KidDeps.ts';

export const AVATAR_DESCRIPTION_CHARS = 300;

const schema = z.object({ description: text(AVATAR_DESCRIPTION_CHARS) });

export const AVATAR_INSTRUCTIONS =
  'Du zeichnest Profilbilder für Kinder als SVG. Antworte NUR mit einem einzigen <svg>-Element, ohne Erklärung. ' +
  'viewBox="0 0 160 160", einfache flache Formen, kräftige Farben, kein Text, keine Bilder, keine Skripte, keine Links. ' +
  'Zeichne keine Figuren aus Filmen, Animes, Comics oder Spielen nach, sondern eine eigene Figur im gewünschten Stil.';

export const avatarOrder = (description: string): AvatarOrder => ({
  instructions: AVATAR_INSTRUCTIONS,
  prompt: 'Beschreibung: ' + String(description).slice(0, AVATAR_DESCRIPTION_CHARS),
});
type Input = z.output<typeof schema>;

export const DrawAvatarCommand = defineCommand<AvatarAnswer>()('DrawAvatar', schema);

export class DrawAvatarCommandHandler implements RequestHandler<Input, AvatarAnswer> {
  private readonly deps: KidDeps;

  constructor(deps: KidDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<AvatarAnswer> {
    return this.deps.claude.drawAvatar(avatarOrder(input.description), this.deps.location.home);
  }
}
