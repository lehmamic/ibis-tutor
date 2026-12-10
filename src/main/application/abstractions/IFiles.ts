export interface IFileOpener {
  open(file: string): void;
}

export interface IPdfPrinter {
  print(html: string): Promise<Buffer>;
}
