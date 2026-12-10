export interface IAccessContext {
  hasPassword(): Promise<boolean>;
  isFirstStart(): Promise<boolean>;
  updateReady(): boolean;
}
