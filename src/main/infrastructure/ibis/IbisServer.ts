import http from 'node:http';
import type { AddressInfo } from 'node:net';

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';

import type { AppToolAccess } from '../../application/abstractions/IAgent.ts';
import type { ILogger } from '../../application/abstractions/ILogger.ts';
import type { PracticeEpisode } from '../../application/conversation/PracticeEpisode.ts';
import type { TalkEpisode } from '../../application/conversation/TalkEpisode.ts';
import { appLogger } from '../system/SwitchableLogger.ts';
import type { JobEpisode } from './JobEpisode.ts';
import { ToolCallLog } from './ToolCallLog.ts';

type AnyEpisode = TalkEpisode | PracticeEpisode | JobEpisode;

export type ToolSession = { kind: 'talk' | 'practice' | 'job'; kidId: string; token: string };
export type RegisterTools = (mcp: McpServer, session: ToolSession) => void;

const MAX_BODY = 1_000_000;

const running = new Map<string, AnyEpisode>();

export function episodeFor(token: string): AnyEpisode | undefined {
  return running.get(token);
}

export class IbisServer {
  private http: http.Server | null = null;
  private starting: Promise<void> | null = null;
  private port = 0;
  private readonly tools: RegisterTools;
  private readonly logger: ILogger;

  constructor(tools: RegisterTools, logger: ILogger = appLogger) {
    this.tools = tools;
    this.logger = logger;
  }

  start(): Promise<void> {
    this.starting ??= this.listen();
    return this.starting;
  }

  private async listen(): Promise<void> {
    const server = http.createServer((req, res) => {
      this.handle(req, res).catch((e: unknown) => {
        this.logFailure(e);
        if (!res.headersSent) res.writeHead(500);
        res.end();
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    // Why: the server only serves running episodes; it must never keep the process alive on its own.
    server.unref();
    this.port = (server.address() as AddressInfo).port;
    this.http = server;
  }

  // Why a JSON error without its message: it quotes the text it could not read.
  private logFailure(e: unknown): void {
    if (e instanceof SyntaxError) this.logger.warn('ibis', 'mcp.request.failed', { reason: 'badJson' });
    else this.logger.warn('ibis', 'mcp.request.failed', { reason: 'error' }, e);
  }

  stop(): void {
    this.http?.close();
    this.http = null;
    this.starting = null;
  }

  add(episode: AnyEpisode): void {
    running.set(episode.token, episode);
  }
  remove(episode: AnyEpisode): void {
    running.delete(episode.token);
  }

  appTools(session: AnyEpisode): AppToolAccess {
    return { url: `http://127.0.0.1:${this.port}/mcp`, token: session.token, callId: session.id };
  }

  private async handle(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    // Why: every program on this computer can reach the port, so a request needs the secret token of a running episode.
    const token = /^Bearer (\w+)$/.exec(req.headers.authorization || '')?.[1];
    const session = token ? running.get(token) : undefined;
    if (!session || req.url !== '/mcp') {
      res.writeHead(401).end();
      return;
    }
    // Why: only POST, because no server-sent event stream is needed.
    if (req.method !== 'POST') {
      res.writeHead(405).end();
      return;
    }
    const body = await readBody(req);
    if (body === null) {
      res.writeHead(413).end();
      return;
    }
    // Why: stateless, a fresh MCP server for each request, because all state lives in the episode.
    const mcp = new McpServer({ name: 'ibis', version: '1.0.0' });
    this.tools(mcp, { kind: session.kind, kidId: session.kidId, token: session.token });
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    const log = new ToolCallLog(session, this.logger);
    logAnswers(transport, log);
    res.on('close', () => {
      log.ended();
      void transport.close();
      void mcp.close();
    });
    await mcp.connect(transport);
    await log.run(body, () => transport.handleRequest(req, res, body));
  }
}

function logAnswers(transport: Transport, log: ToolCallLog): void {
  const send = transport.send.bind(transport);
  transport.send = (message, options) => {
    log.answered(message);
    return send(message, options);
  };
}

function readBody(req: http.IncomingMessage): Promise<unknown | null> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > MAX_BODY) {
        resolve(null);
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}
