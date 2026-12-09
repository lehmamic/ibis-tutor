// UpdateProfile.ts – The kid or the parents change a profile. Only the parents may change age, grade, goal and daily
// time: then the whole change needs them (no silent half save). Runs under the profile lock, like the stars of a
// practice. Ibis plans with these fields: it hears what changed.
import { z } from "zod";
import { defineCommand, type RequestHandler } from "../../abstractions/Mediator.ts";
import type { Profile } from "../../../../shared/views/kids.ts";
import { KidError } from "../../../domain/KidError.ts";
import { checkAvatar } from "../avatar.ts";
import { clampMinutes } from "../profileRules.ts";
import type { ProfileChanged } from "../../../domain/kids/events.ts";
import type { KidDeps } from "../KidDeps.ts";
import { kidId, optionalText } from "../../schemas.ts";

const PARENTS_FIELDS = ["age", "grade", "goal", "maxMinutes"] as const;

const schema = z.object({ kidId, nickname: optionalText(20), avatar: z.unknown().optional(), age: z.unknown().optional(), grade: optionalText(30), goal: optionalText(60), maxMinutes: z.unknown().optional(), freeDays: z.unknown().optional() });
type Input = z.output<typeof schema>;

export const UpdateProfileCommand = defineCommand<Profile>()("UpdateProfile", schema, { profileLock: true, access: (input) => (PARENTS_FIELDS.some((f) => input[f] !== undefined) ? "parents" : undefined) });

export class UpdateProfileCommandHandler implements RequestHandler<Input, Profile> {
  private readonly deps: KidDeps;

  constructor(deps: KidDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<Profile> {
    const p = await this.deps.kids.read(input.kidId, "profile.json", null as unknown as Profile);
    if (!p) throw new KidError("Kind nicht gefunden");
    const old = { ...p };
    // adults may leave their name empty
    if (input.nickname !== undefined) p.nickname = input.nickname || (this.deps.mode.isAdults() && this.deps.mode.isAdultProfile(p.id) ? "" : p.nickname);
    if (input.avatar !== undefined) p.avatar = checkAvatar(input.avatar);
    if (Array.isArray(input.freeDays)) p.freeDays = input.freeDays.filter((x): x is number => Number.isInteger(x) && x >= 0 && x <= 6);
    const age = Number(input.age);
    if (input.age !== undefined && Number.isInteger(age) && age >= 6 && age <= 120) p.age = age;
    if (input.grade !== undefined) p.grade = input.grade;
    if (input.goal !== undefined) p.goal = input.goal;
    if (input.maxMinutes) p.maxMinutes = clampMinutes(Number(input.maxMinutes));
    await this.deps.kids.writeProfile(p);
    const changed: Omit<ProfileChanged, "type"> = {
      ...(old.nickname !== p.nickname ? { nickname: p.nickname } : {}), ...(old.grade !== p.grade ? { grade: p.grade } : {}), ...(old.goal !== p.goal ? { goal: p.goal } : {}),
      ...(old.maxMinutes !== p.maxMinutes ? { maxMinutes: p.maxMinutes } : {}), ...(old.age !== p.age ? { age: p.age } : {}),
    };
    if (Object.keys(changed).length) {
      const event: ProfileChanged = { type: "ProfileChanged", ...changed };
      await this.deps.events.write(p.id, [event]);
    }
    return p;
  }
}
