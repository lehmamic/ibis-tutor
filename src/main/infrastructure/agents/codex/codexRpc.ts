import { type Fields, objectOf, textOf } from '../shared/jsonFields.ts';
import { CodexClosed } from './CodexClosed.ts';
import { CodexRpcError } from './CodexRpcError.ts';

export type CodexRpcEvents = {
  onNotification: (method: string, params: Fields) => void;
  onRequest: (method: string, params: Fields) => Promise<unknown>;
};

export type CodexRpc = {
  request(method: string, params?: object): Promise<Fields>;
  notify(method: string): void;
  take(message: Fields): void;
  close(): void;
};

const REFUSED_CODE = -32_601;

type Open = { resolve: (result: Fields) => void; reject: (error: Error) => void };

export function codexRpc(write: (line: string) => void, { onNotification, onRequest }: CodexRpcEvents): CodexRpc {
  const open = new Map<unknown, Open>();
  let nextId = 1;
  let closed = false;
  const send = (message: object) => {
    if (!closed) write(JSON.stringify(message) + '\n');
  };

  const answer = (id: unknown, method: string, params: Fields): void => {
    onRequest(method, params).then(
      (result) => send({ id, result }),
      () => send({ id, error: { code: REFUSED_CODE, message: `${method} is not available` } }),
    );
  };

  const settle = (message: Fields): void => {
    const waiting = open.get(message.id);
    open.delete(message.id);
    if (message.error === undefined) waiting?.resolve(objectOf(message.result));
    else waiting?.reject(new CodexRpcError(textOf(objectOf(message.error).message)));
  };

  return {
    request(method, params = {}) {
      if (closed) return Promise.reject(new CodexClosed());
      const id = nextId++;
      return new Promise((resolve, reject) => {
        open.set(id, { resolve, reject });
        send({ id, method, params });
      });
    },
    notify: (method) => send({ method }),
    take(message) {
      const method = textOf(message.method);
      if (!method) return settle(message);
      if (message.id === undefined) onNotification(method, objectOf(message.params));
      else answer(message.id, method, objectOf(message.params));
    },
    close() {
      closed = true;
      for (const { reject } of open.values()) reject(new CodexClosed());
      open.clear();
    },
  };
}
