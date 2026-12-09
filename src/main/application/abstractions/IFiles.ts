// IFiles.ts – Opening a file with the computer's own program (a worksheet PDF), and printing HTML to a PDF.
export interface IFileOpener {
  open(file: string): void;
}

export interface IPdfPrinter {
  print(html: string): Promise<Buffer>;
}
