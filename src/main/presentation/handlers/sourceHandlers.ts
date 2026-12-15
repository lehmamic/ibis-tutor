import { register, type Registration } from '../../application/behaviors/createMediator.ts';
import {
  AddMaterialLinkCommand,
  AddMaterialLinkCommandHandler,
} from '../../application/sources/commands/AddMaterialLink.ts';
import { OpenFindCommand, OpenFindCommandHandler } from '../../application/sources/commands/OpenFind.ts';
import {
  RecordSourceFindsCommand,
  RecordSourceFindsCommandHandler,
} from '../../application/sources/commands/RecordSourceFinds.ts';
import {
  RequestSourceSearchCommand,
  RequestSourceSearchCommandHandler,
} from '../../application/sources/commands/RequestSourceSearch.ts';
import {
  GetSourceSearchPromptQuery,
  GetSourceSearchPromptQueryHandler,
} from '../../application/sources/queries/GetSourceSearchPrompt.ts';
import type { SourceDeps } from '../../application/sources/SourceDeps.ts';

export function sourceHandlers(deps: SourceDeps): Registration[] {
  return [
    register(RequestSourceSearchCommand, new RequestSourceSearchCommandHandler(deps)),
    register(AddMaterialLinkCommand, new AddMaterialLinkCommandHandler(deps)),
    register(RecordSourceFindsCommand, new RecordSourceFindsCommandHandler(deps)),
    register(OpenFindCommand, new OpenFindCommandHandler(deps)),
    register(GetSourceSearchPromptQuery, new GetSourceSearchPromptQueryHandler(deps)),
  ];
}
