// FileParentsPassword.ts – The parents' password in parents.json (password.ts: only a fingerprint is saved).
import type { IParentsPassword } from '../../application/abstractions/IParents.ts';
import * as password from './password.ts';

export const parentsPassword: IParentsPassword = {
  hasPassword: () => password.hasPassword(),
  set: (value) => password.setPassword(value),
  check: (value) => password.checkPassword(value),
  fingerprint: () => password.readFingerprint(),
  matches: (fingerprint, value) => password.matches(fingerprint, value),
};
