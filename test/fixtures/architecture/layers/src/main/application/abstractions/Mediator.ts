export interface Mediator {
  send(request: unknown): Promise<unknown>;
}
