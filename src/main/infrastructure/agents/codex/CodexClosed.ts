export class CodexClosed extends Error {
  constructor() {
    super('Codex ended before it answered');
  }
}
