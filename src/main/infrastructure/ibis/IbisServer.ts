// server.ts – The MCP server "ibis" inside the engine room.
//
// Claude Code connects to it over HTTP, but only from this computer (127.0.0.1) and only with the
// secret token of a running session. Because the server lives in the engine room, a tool call
// changes the screen directly, with nothing in between. Which tools there are comes from the composition root
// (presentation/mcp): they send requests to the mediator, which finds the episode again by its token (episodeFor).

import http from 'node:http';
import type { AddressInfo } from 'node:net';

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';

import type { PracticeEpisode } from './PracticeEpisode.ts';
import type { TalkEpisode } from './TalkEpisode.ts';

type AnyEpisode = TalkEpisode | PracticeEpisode;

// The tools of one request: talk or practice, for the kid and token of the episode.
export type ToolSession = { kind: 'talk' | 'practice'; kidId: string; token: string };
export type RegisterTools = (mcp: McpServer, session: ToolSession) => void;

const MAX_BODY = 1_000_000;

// token → episode, over every server (the app has one; tests make their own).
const running = new Map<string, AnyEpisode>();

export function episodeFor(token: string): AnyEpisode | undefined {
  return running.get(token);
}

export class IbisServer {
  private http: http.Server | null = null;
  private starting: Promise<void> | null = null;
  private port = 0;
  private readonly tools: RegisterTools;

  constructor(tools: RegisterTools) {
    this.tools = tools;
  }

  start(): Promise<void> {
    this.starting ??= this.listen(); // started once, even when two callers ask at the same time
    return this.starting;
  }

  private async listen(): Promise<void> {
    const server = http.createServer((req, res) => {
      this.handle(req, res).catch(() => {
        if (!res.headersSent) res.writeHead(500);
        res.end();
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    this.port = (server.address() as AddressInfo).port;
    this.http = server;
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

  // What Claude Code gets with --mcp-config: only this one server.
  mcpConfig(session: AnyEpisode): object {
    return {
      mcpServers: {
        ibis: {
          type: 'http',
          url: `http://127.0.0.1:${this.port}/mcp`,
          headers: { Authorization: 'Bearer ' + session.token },
        },
      },
    };
  }

  private async handle(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    const token = /^Bearer (\w+)$/.exec(req.headers.authorization || '')?.[1];
    const session = token ? running.get(token) : undefined;
    if (!session || req.url !== '/mcp') {
      res.writeHead(401).end();
      return;
    }
    if (req.method !== 'POST') {
      res.writeHead(405).end();
      return;
    } // no server-sent event stream needed
    const body = await readBody(req);
    if (body === null) {
      res.writeHead(413).end();
      return;
    }
    // Stateless: a fresh MCP server for each request. All state lives in the episode.
    const mcp = new McpServer({ name: 'ibis', version: '1.0.0' });
    this.tools(mcp, { kind: session.kind, kidId: session.kidId, token: session.token });
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on('close', () => {
      void transport.close();
      void mcp.close();
    });
    await mcp.connect(transport);
    await transport.handleRequest(req, res, body);
  }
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
