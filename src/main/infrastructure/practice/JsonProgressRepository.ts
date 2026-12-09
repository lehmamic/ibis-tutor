// JsonProgressRepository.ts – The kid's progress in profile.json (the whole profile is kept and written back,
// atomically). Loaded only by commands that take the profile lock, like kids:update and storage.addStars.
import { readKidFile, writeKidFile } from "../persistence/storage.ts";
import type { IProgressRepository } from "../../application/abstractions/IProgressRepository.ts";
import { KidError } from "../../domain/KidError.ts";
import { Progress } from "../../domain/progress/Progress.ts";
import type { Profile } from "../../../shared/views/kids.ts";
import { AggregateSessions } from "../persistence/AggregateSessions.ts";

type ProfileFiles = { profile: Profile };

export class JsonProgressRepository extends AggregateSessions<ProfileFiles, Progress<Profile>> implements IProgressRepository<Profile> {
  protected readonly fileNames: readonly "profile"[] = ["profile"];

  protected async readFiles(kidId: string): Promise<ProfileFiles> {
    return { profile: await readKidFile(kidId, "profile.json", null as unknown as Profile) };
  }

  protected writeFile(kidId: string, _name: "profile", content: Profile): Promise<void> {
    return writeKidFile(kidId, "profile.json", content);
  }

  protected restore(kidId: string, files: ProfileFiles): Progress<Profile> {
    if (!files.profile) throw new KidError("Kind nicht gefunden");
    return Progress.restore(kidId, files.profile);
  }
}
