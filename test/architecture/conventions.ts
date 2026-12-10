// conventions.ts – Naming rules for use cases (ADR-001): application/<aggregate>/commands/<X> exports
// XCommand and XCommandHandler, queries/<X> exports XQuery and XQueryHandler, and the request type carries
// a zod schema for the Validation behavior (ADR-002). Domain event handlers live in
// application/<aggregate>/eventHandlers/ (ADR-003). A file with a class is named like the class (ADR-007).
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { z } from 'zod';

export type UseCase = { aggregate: string; kind: 'command' | 'query'; name: string; file?: string; at: string };

const KINDS = { commands: 'command', queries: 'query' } as const;

// A use case's test (`AddGoal.test.ts`) sits next to it and is neither a use case nor app code.
const TEST = /\.test\.ts$/;

const dirs = (dir: string) =>
  fs.existsSync(dir)
    ? fs
        .readdirSync(dir, { withFileTypes: true })
        .filter((e) => e.isDirectory())
        .map((e) => e.name)
    : [];

// A use case is a file `<X>.ts` or a folder `<X>/` with `<X>.ts` or `index.ts`.
export function findUseCases(applicationDir: string): UseCase[] {
  const found: UseCase[] = [];
  for (const aggregate of dirs(applicationDir)) {
    for (const [folder, kind] of Object.entries(KINDS)) {
      const base = path.join(applicationDir, aggregate, folder);
      if (!fs.existsSync(base)) continue;
      for (const entry of fs.readdirSync(base, { withFileTypes: true })) {
        const at = path.posix.join(aggregate, folder, entry.name);
        if (entry.isDirectory()) {
          const file = [`${entry.name}.ts`, 'index.ts']
            .map((f) => path.join(base, entry.name, f))
            .find((f) => fs.existsSync(f));
          found.push({ aggregate, kind, name: entry.name, file, at });
        } else if (/\.ts$/.test(entry.name) && !entry.name.endsWith('.d.ts') && !TEST.test(entry.name)) {
          found.push({ aggregate, kind, name: entry.name.replace(/\.ts$/, ''), file: path.join(base, entry.name), at });
        }
      }
    }
  }
  return found;
}

const isHandler = (value: unknown) =>
  (typeof value === 'function' && typeof value.prototype?.handle === 'function') ||
  (typeof value === 'object' && value !== null && typeof (value as { handle?: unknown }).handle === 'function');

export async function checkUseCase(useCase: UseCase): Promise<string[]> {
  if (!useCase.file) return [`${useCase.at}: the folder needs ${useCase.name}.ts or index.ts`];
  const suffix = useCase.kind === 'command' ? 'Command' : 'Query';
  const requestName = `${useCase.name}${suffix}`;
  const handlerName = `${requestName}Handler`;
  const exports = (await import(pathToFileURL(useCase.file).href)) as Record<string, unknown>;
  const problems: string[] = [];
  const request = exports[requestName] as { kind?: unknown; name?: unknown; schema?: unknown } | undefined;
  if (!request) problems.push(`${useCase.at}: exports no ${requestName}`);
  else {
    if (!(request.schema instanceof z.ZodType))
      problems.push(`${useCase.at}: ${requestName}.schema is not a zod schema`);
    if (request.kind !== useCase.kind) problems.push(`${useCase.at}: ${requestName}.kind must be "${useCase.kind}"`);
    if (request.name !== useCase.name) problems.push(`${useCase.at}: ${requestName}.name must be "${useCase.name}"`);
  }
  if (!isHandler(exports[handlerName])) problems.push(`${useCase.at}: exports no ${handlerName} with a handle method`);
  return problems;
}

export async function checkConventions(applicationDir: string): Promise<string[]> {
  const problems = await Promise.all(findUseCases(applicationDir).map(checkUseCase));
  return problems.flat();
}

const HANDLER_CLASS = /\bclass\s+(\w+)[^{]*\bimplements\b[^{]*\bIDomainEventHandler\b/g;
const HANDLER_PLACE = /^application\/[^/]+\/eventHandlers\/[^/]+\.ts$/;

function tsFiles(dir: string, root = dir): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return tsFiles(full, root);
    return e.name.endsWith('.ts') && !e.name.endsWith('.d.ts') && !TEST.test(e.name)
      ? [path.relative(root, full).split(path.sep).join('/')]
      : [];
  });
}

export function checkEventHandlers(mainDir: string): { handlers: string[]; problems: string[] } {
  const handlers: string[] = [];
  const problems: string[] = [];
  for (const file of tsFiles(mainDir)) {
    const names = [...fs.readFileSync(path.join(mainDir, file), 'utf8').matchAll(HANDLER_CLASS)].map((m) => m[1]);
    for (const name of names) {
      handlers.push(name);
      if (!HANDLER_PLACE.test(file))
        problems.push(
          `${file}: ${name} implements IDomainEventHandler but is not in application/<aggregate>/eventHandlers/`,
        );
    }
    if (!names.length && file.split('/').includes('eventHandlers'))
      problems.push(`${file}: lives in eventHandlers/ but implements no IDomainEventHandler`);
  }
  return { handlers, problems };
}

// The unit of work (ADR 002, ADR 003): commands save through it and raise their events through it.
//  • only the behaviors write events: no other file in application/ imports IEventLog or calls events.write
//  • only Ibis' own commands (application/ibis/commands/) skip it, each with a comment above that says why
//  • each aggregate file has one writer, its repository (migrations aside: they run before the app)
const SKIPS_UNIT_OF_WORK = /unitOfWork:\s*false/;
const OWN_FILES: Record<string, string> = {
  'subjects.json': 'infrastructure/persistence/JsonSubjectRepository.ts',
  'material.json': 'infrastructure/material/JsonMaterialRepository.ts',
};

export function checkUnitOfWork(mainDir: string): string[] {
  const problems: string[] = [];
  for (const file of tsFiles(mainDir)) {
    const source = fs.readFileSync(path.join(mainDir, file), 'utf8');
    if (
      file.startsWith('application/') &&
      !file.startsWith('application/behaviors/') &&
      file !== 'application/abstractions/IEventLog.ts'
    ) {
      if (/\bIEventLog\b/.test(source.replace(/^\s*\/\/.*$/gm, '')))
        problems.push(`${file}: uses IEventLog; events go through the unit of work (raise them on an aggregate)`);
      if (/\bevents\.write\(/.test(source)) problems.push(`${file}: writes events by hand; raise them on an aggregate`);
    }
    const lines = source.split('\n');
    lines.forEach((line, i) => {
      if (!SKIPS_UNIT_OF_WORK.test(line)) return;
      if (!file.startsWith('application/ibis/commands/'))
        return problems.push(
          `${file}: skips the unit of work; only Ibis' own commands may (application/ibis/commands/)`,
        );
      // The comment sits above the whole statement: go up to its first line (the one that is not indented).
      let start = i;
      while (start > 0 && /^\s/.test(lines[start])) start--;
      let at = start - 1;
      const comment: string[] = [];
      while (at >= 0 && lines[at].trimStart().startsWith('//')) comment.unshift(lines[at--]);
      if (!/UnitOfWork/.test(comment.join(' ')))
        problems.push(`${file}: skips the unit of work without a comment above that says why ("No UnitOfWork: …")`);
    });
    if (file.startsWith('infrastructure/persistence/migrations/')) continue;
    for (const [name, owner] of Object.entries(OWN_FILES)) {
      if (file !== owner && new RegExp(`writeKidFile\\([^)]*["']${name.replace('.', '\\.')}["']`).test(source))
        problems.push(`${file}: writes ${name}; only ${owner} may`);
    }
  }
  return problems;
}

// One class per file, and the file is named like its class (ADR-007): whoever looks for a class finds its file
// by name, and a second class cannot hide in a file named after the first one. ESLint (max-classes-per-file)
// counts the classes; this check reads the names. A use case file is named after the use case and holds its
// handler: application/<aggregate>/commands/AddGoal.ts holds AddGoalCommandHandler (ADR-001).
const CLASS = /^\s*(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+(\w+)/gm;
// commands/AddGoal.ts, or the entry of a use case folder: commands/AddGoal/AddGoal.ts or commands/AddGoal/index.ts
const USE_CASE_FILE = /^main\/application\/[^/]+\/(commands|queries)\/([^/.]+)(?:\.ts|\/(?:\2|index)\.ts)$/;

function sourceFiles(dir: string, root = dir): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return sourceFiles(full, root);
    return /\.tsx?$/.test(e.name) && !e.name.endsWith('.d.ts') && !/\.test\.tsx?$/.test(e.name)
      ? [path.relative(root, full).split(path.sep).join('/')]
      : [];
  });
}

export function checkClassFiles(srcDir: string): string[] {
  const problems: string[] = [];
  for (const file of sourceFiles(srcDir)) {
    const names = [...fs.readFileSync(path.join(srcDir, file), 'utf8').matchAll(CLASS)].map((m) => m[1]);
    if (names.length !== 1) continue; // none, or several: max-classes-per-file reports those
    const [name] = names;
    const useCase = file.match(USE_CASE_FILE);
    if (useCase) {
      const handler = `${useCase[2]}${useCase[1] === 'commands' ? 'Command' : 'Query'}Handler`;
      if (name !== handler)
        problems.push(
          `${file}: a use case file holds its handler, so its class must be called ${handler}, not ${name} (one class per file, named like the use case: ADR-007, ADR-001)`,
        );
      continue;
    }
    const base = path.basename(file).replace(/\.tsx?$/, '');
    if (base !== name)
      problems.push(
        `${file}: holds the class ${name}, so the file must be called ${name}${path.extname(file)} (one class per file, named like the class, so it is found by its name: ADR-007)`,
      );
  }
  return problems;
}
