// IAccessContext.ts – What a request's access rule may ask: is there a parents' password yet, is this the very
// first start (nobody chose kids or adults yet). Some actions are open until then (AuthorizationBehavior).
export interface IAccessContext {
  hasPassword(): Promise<boolean>;
  isFirstStart(): Promise<boolean>;
}
