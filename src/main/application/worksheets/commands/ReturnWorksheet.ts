// ReturnWorksheet.ts – The filled-in sheet comes back as a photo. Claude checks it in the background (a job that survives a crash).
import { z } from "zod";
import { defineCommand, type RequestHandler } from "../../abstractions/Mediator.ts";
import { KidError } from "../../../domain/KidError.ts";
import type { MaterialDeps } from "../../material/MaterialDeps.ts";
import { kidId } from "../../schemas.ts";

const MAX_PHOTO_BYTES = 25_000_000;

const schema = z.object({ kidId, sheetId: z.string().regex(/^ws-[a-z0-9-]+$/, "a worksheet id looks like ws-…"), file: z.unknown() });
type Input = z.output<typeof schema>;

export const ReturnWorksheetCommand = defineCommand<true>()("ReturnWorksheet", schema, { unitOfWork: false });

export class ReturnWorksheetCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: MaterialDeps;

  constructor(deps: MaterialDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<true> {
    const file = input.file as { name?: unknown; bytes?: unknown } | null;
    if (!(file?.bytes instanceof ArrayBuffer) || file.bytes.byteLength > MAX_PHOTO_BYTES) throw new KidError("Das Foto ist zu gross.");
    const name = String(file.name ?? "").trim().slice(0, 80);
    await this.deps.jobs.returnWorksheet(input.kidId, input.sheetId, { name, bytes: file.bytes }, () => this.deps.window.news("worksheets"));
    return true;
  }
}
