export type TranscriptFrom = 'kid' | 'ibis' | 'app';
export type TranscriptLine = { at: string; n?: number; talk: string; from: TranscriptFrom; text: string };

export type TranscriptChange = (lines: TranscriptLine[]) => Promise<TranscriptLine[] | null>;

export interface ITranscript {
  record(kidId: string, talk: string, from: TranscriptFrom, text: string): Promise<void>;
  lastNumber(): number;
  change(kidId: string, change: TranscriptChange): Promise<void>;
  settled(kidId: string): Promise<void>;
}
