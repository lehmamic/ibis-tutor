// SetModel.ts – The Claude model Ibis uses (a name Claude Code knows).
import { z } from "zod";
import { defineCommand, type RequestHandler } from "../../abstractions/Mediator.ts";
import type { SettingsView } from "../../../../shared/views/settings.ts";
import { settingsView } from "../settingsView.ts";
import { KidError } from "../../../domain/KidError.ts";
import { validModel } from "../rules.ts";
import type { SettingsDeps } from "../SettingsDeps.ts";

const schema = z.object({ model: z.unknown() });
type Input = z.output<typeof schema>;

export const SetModelCommand = defineCommand<SettingsView>()("SetModel", schema, { access: "parents" });

export class SetModelCommandHandler implements RequestHandler<Input, SettingsView> {
  private readonly deps: SettingsDeps;

  constructor(deps: SettingsDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<SettingsView> {
    if (!validModel(input.model)) throw new KidError("Diesen Modellnamen kennt Claude Code nicht.");
    await this.deps.settings.save({ model: input.model });
    return settingsView(this.deps);
  }
}
