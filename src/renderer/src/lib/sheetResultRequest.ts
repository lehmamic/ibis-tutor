export type SheetResultRequest = { sheetId: string } | { jobId: string };

const SHEET_RESULT_REQUEST = 'ibis:sheet-result';

export const openSheetResult = (request: SheetResultRequest) =>
  window.dispatchEvent(new CustomEvent<SheetResultRequest>(SHEET_RESULT_REQUEST, { detail: request }));

export function onSheetResultRequest(listener: (request: SheetResultRequest) => void): () => void {
  const handle = (e: Event) => listener((e as CustomEvent<SheetResultRequest>).detail);
  window.addEventListener(SHEET_RESULT_REQUEST, handle);
  return () => window.removeEventListener(SHEET_RESULT_REQUEST, handle);
}
