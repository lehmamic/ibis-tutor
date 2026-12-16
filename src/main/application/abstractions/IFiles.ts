export interface IFileOpener {
  open(file: string): void;
}

export type PrintOptions = { onePage?: boolean };

export interface IPdfPrinter {
  print(html: string, options?: PrintOptions): Promise<Buffer>;
}
