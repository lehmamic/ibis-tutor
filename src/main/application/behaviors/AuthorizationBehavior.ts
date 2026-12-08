// AuthorizationBehavior.ts – A request for the parents runs only from the window, while the parents' lock is open
// (or in the adults mode); each one keeps the lock open a while longer. Ibis and the app never get it.
import { KidError } from "../../domain/KidError.ts";
import type { ICurrentActor } from "../abstractions/ICurrentActor.ts";
import type { AnyRequestType } from "../abstractions/Mediator.ts";
import type { Behavior, Next } from "./Behavior.ts";

export const PARENTS_NEEDED = "Dafür braucht es das Eltern-Passwort.";

export class AuthorizationBehavior implements Behavior {
  private readonly actor: ICurrentActor;

  constructor(actor: ICurrentActor) {
    this.actor = actor;
  }

  handle(type: AnyRequestType, input: unknown, next: Next): Promise<unknown> {
    if (type.access === "parents") {
      if (this.actor.actor !== "kid" || !this.actor.parentsPresent()) return Promise.reject(new KidError(PARENTS_NEEDED));
      this.actor.keepParentsPresent();
    }
    return next(input);
  }
}
