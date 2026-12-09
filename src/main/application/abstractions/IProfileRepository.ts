// IProfileRepository.ts – A kid's profile (profile.json) as one KidProfile, for commands that change it.
import type { KidProfile } from "../../domain/kids/KidProfile.ts";
import type { IUnitOfWorkParticipant } from "./IUnitOfWork.ts";

export interface IProfileRepository extends IUnitOfWorkParticipant {
  // Inside a command that takes the profile lock: the same profile every time, saved when the command succeeds.
  load(kidId: string): Promise<KidProfile>;
}
