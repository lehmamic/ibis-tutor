import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import type { Mediator } from '../../application/abstractions/Mediator.ts';
import {
  drawRepresentationArgs,
  DrawRepresentationQuery,
} from '../../application/representations/queries/DrawRepresentation.ts';
import {
  findRepresentationsArgs,
  FindRepresentationsQuery,
} from '../../application/representations/queries/FindRepresentations.ts';
import { registerSkillTools } from './skillTools.ts';
import { toolMaker, type ToolSession } from './toolMaker.ts';

export function registerJobTools(server: McpServer, session: ToolSession, ibis: Mediator): void {
  const tool = toolMaker(server);
  const own = { kidId: session.kidId, token: session.token };
  registerSkillTools(server, session, ibis);

  tool(
    'find_representations',
    'Search the library of approved representation templates (shared by all kids). Call it before you build a figure. Returns up to 5 templates with id, version, name, description, keywords and the template. Use one with representation: {use: {id, version}, values}; build a new one only when none fits.',
    findRepresentationsArgs,
    (args) => ibis.send(FindRepresentationsQuery, { ...own, ...args }),
  );

  tool(
    'draw_representation',
    'Draw a template with values as a picture. With original (the material file and the box of the exercise on the page, in fractions; only the exercise, never the head of the sheet) you get the exercise cut from the photo as a second picture. Compare both with the fidelity checklist and correct the template; at most 3 drawings per template.',
    drawRepresentationArgs,
    (args) => ibis.send(DrawRepresentationQuery, { ...own, ...args }),
  );
}
