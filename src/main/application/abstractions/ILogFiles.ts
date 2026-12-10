export interface ILogFiles {
  folder(): string;
  exportTo(file: string): Promise<void>;
  excerpt(now: Date): Promise<string>;
}
