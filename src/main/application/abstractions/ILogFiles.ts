export interface ILogFiles {
  folder(): string;
  exportTo(file: string): Promise<void>;
}
