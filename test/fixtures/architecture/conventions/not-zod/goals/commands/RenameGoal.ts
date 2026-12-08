export const RenameGoalCommand = { kind: "command", name: "RenameGoal", schema: { parse: (input: unknown) => input } };

export class RenameGoalCommandHandler {
  async handle(): Promise<void> {}
}
