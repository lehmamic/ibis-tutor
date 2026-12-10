// FileWorksheets.ts – Worksheets in worksheets/ (worksheets.ts), printed to PDF by the printer it is given.
import { fallbackWorksheet, worksheetPdf } from "./worksheets.ts";
import { clarifyItem } from "./worksheetCheck.ts";
import { listWorksheets } from "./JsonWorksheetRepository.ts";
import type { IPdfPrinter } from "../../application/abstractions/IFiles.ts";
import type { IWorksheets } from "../../application/abstractions/IWorksheets.ts";

export function fileWorksheets(printer: IPdfPrinter): IWorksheets {
  return {
    fallback: (kidId, input) => fallbackWorksheet(kidId, input, (html) => printer.print(html)),
    list: (kidId) => listWorksheets(kidId),
    pdf: (kidId, sheetId) => worksheetPdf(kidId, sheetId),
    clarify: (kidId, sheetId, n, correct) => clarifyItem(kidId, sheetId, n, correct),
  };
}
