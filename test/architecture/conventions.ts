// conventions.ts – Naming rules for use cases (ADR-001): application/<aggregate>/commands/<X> exports
// XCommand and XCommandHandler, queries/<X> exports XQuery and XQueryHandler, and the request type carries
// a zod schema for the Validation behavior (ADR-002).
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { z } from "zod";

export type UseCase = { aggregate: string; kind: "command" | "query"; name: string; file?: string; at: string };

const KINDS = { commands: "command", queries: "query" } as const;

const dirs = (dir: string) =>
  fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name) : [];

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
          const file = [`${entry.name}.ts`, "index.ts"].map((f) => path.join(base, entry.name, f)).find((f) => fs.existsSync(f));
          found.push({ aggregate, kind, name: entry.name, file, at });
        } else if (/\.ts$/.test(entry.name) && !entry.name.endsWith(".d.ts")) {
          found.push({ aggregate, kind, name: entry.name.replace(/\.ts$/, ""), file: path.join(base, entry.name), at });
        }
      }
    }
  }
  return found;
}

const isHandler = (value: unknown) =>
  (typeof value === "function" && typeof value.prototype?.handle === "function") ||
  (typeof value === "object" && value !== null && typeof (value as { handle?: unknown }).handle === "function");

export async function checkUseCase(useCase: UseCase): Promise<string[]> {
  if (!useCase.file) return [`${useCase.at}: the folder needs ${useCase.name}.ts or index.ts`];
  const suffix = useCase.kind === "command" ? "Command" : "Query";
  const requestName = `${useCase.name}${suffix}`;
  const handlerName = `${requestName}Handler`;
  const exports = (await import(pathToFileURL(useCase.file).href)) as Record<string, unknown>;
  const problems: string[] = [];
  const request = exports[requestName] as { kind?: unknown; name?: unknown; schema?: unknown } | undefined;
  if (!request) problems.push(`${useCase.at}: exports no ${requestName}`);
  else {
    if (!(request.schema instanceof z.ZodType)) problems.push(`${useCase.at}: ${requestName}.schema is not a zod schema`);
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
