import type { LucideIcon } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

import { failed, type Maybe } from '../../../shared/contracts/api.ts';
import { MATERIAL_ACCEPT, uploadedName } from '../../../shared/contracts/material.ts';
import type { BatchFileView, FileState, InboxJob } from '../../../shared/views/material.ts';
import {
  countOf,
  FILE_STATE_TEXT,
  FILES_SHOWN_OPEN,
  filesStartOpen,
  fileSummary,
  isFixable,
  pinnedFile,
} from '../lib/inboxCard.ts';
import { ibis, useKid } from '../store.tsx';
import {
  FileGrid,
  FileList,
  FileName,
  FileRow,
  Files,
  FilesBody,
  FilesHead,
  FilesToggle,
  FileTile,
  HiddenInput,
  StateMark,
  Thumb,
  TileThumb,
} from './BatchFiles.styled.tsx';
import {
  ChevronDown,
  CircleCheck,
  CircleDashed,
  FileText,
  Icon,
  Images,
  ImageUp,
  LoaderCircle,
  Trash2,
  TriangleAlert,
} from './Icon.tsx';
import { Button, Pill, Row } from './ui.styled.tsx';

const STATE: Record<FileState, { tone?: 'warn' | 'good' | 'bad' | 'past'; icon: LucideIcon }> = {
  waiting: { tone: 'past', icon: CircleDashed },
  reading: { tone: 'warn', icon: LoaderCircle },
  read: { tone: 'good', icon: CircleCheck },
  problem: { tone: 'bad', icon: TriangleAlert },
};

export type FileAction = (run: () => Promise<Maybe<unknown>>) => void;

export function BatchFiles({ job, files, act }: { job: InboxJob; files: BatchFileView[]; act: FileAction }) {
  const [open, setOpen] = useState(() => filesStartOpen(files));
  const listId = useId();
  const pinned = files.filter((f) => pinnedFile(job, f));
  const tiles = files.filter((f) => !pinnedFile(job, f));
  const foldable = files.length > FILES_SHOWN_OPEN && tiles.length > 0;
  const showRest = !foldable || open;
  return (
    <Files aria-label="Dateien">
      <FilesHead>
        <span>
          <Icon of={Images} size={16} />
          <b>{fileSummary(files)}</b>
        </span>
        {foldable && (
          <FilesToggle
            type="button"
            aria-expanded={open}
            aria-controls={open ? listId : undefined}
            onClick={() => setOpen(!open)}
          >
            {open ? 'Weniger' : 'Alle zeigen'}
            <Icon of={ChevronDown} size={16} />
          </FilesToggle>
        )}
      </FilesHead>
      {pinned.length > 0 && (
        <FileList aria-label="Dateien zum Prüfen">
          {pinned.map((f) => (
            <ProblemFile key={f.file} job={job} view={f} act={act} />
          ))}
        </FileList>
      )}
      {showRest && (
        <FilesBody id={listId}>
          {tiles.length > 0 && (
            <FileGrid>
              {tiles.map((f) => (
                <Tile key={f.file} job={job} view={f} />
              ))}
            </FileGrid>
          )}
        </FilesBody>
      )}
    </Files>
  );
}

function counts(job: InboxJob, view: BatchFileView): string {
  if (!(job.result ?? job.homework?.reading) || !(view.state === 'read' || view.state === 'problem')) return '';
  return [
    view.words ? countOf(view.words, 'Wort', 'Wörter') : '',
    view.tasks ? countOf(view.tasks, 'Aufgabe', 'Aufgaben') : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

function Tile({ job, view }: { job: InboxJob; view: BatchFileView }) {
  const { profile } = useKid();
  const preview = usePreview(profile.id, job.materialId, view.file);
  const state = view.state && { ...STATE[view.state], label: FILE_STATE_TEXT[view.state] };
  const name = uploadedName(view.file);
  const note = view.reason || counts(job, view) || (state && view.state !== 'read' ? state.label : '');
  return (
    <FileTile title={name}>
      <TileThumb>{preview ? <img src={preview} alt="" /> : <Icon of={FileText} size={22} />}</TileThumb>
      {state && (
        <StateMark data-state={view.state}>
          <Icon
            of={state.icon}
            size={14}
            label={state.label}
            className={view.state === 'reading' ? 'spin' : undefined}
          />
        </StateMark>
      )}
      <b>{name}</b>
      {note && <small>{note}</small>}
    </FileTile>
  );
}

function ProblemFile({ job, view, act }: { job: InboxJob; view: BatchFileView; act: FileAction }) {
  const { profile } = useKid();
  const input = useRef<HTMLInputElement>(null);
  const preview = usePreview(profile.id, job.materialId, view.file);
  const fixable = isFixable(job, view);
  const materialId = job.materialId ?? '';
  const note = counts(job, view);
  const replace = async (file: File | undefined) => {
    if (!file) return;
    const upload = [{ name: file.name, bytes: await file.arrayBuffer() }];
    act(() => ibis.replaceMaterialFile(profile.id, materialId, view.file, upload));
  };
  return (
    <FileRow>
      <Thumb>{preview ? <img src={preview} alt="" /> : <Icon of={FileText} size={18} />}</Thumb>
      <FileName>
        <b title={uploadedName(view.file)}>{uploadedName(view.file)}</b>
        {view.reason && <small>{view.reason}</small>}
        {note && <small>{note}</small>}
        {fixable && (
          <Row>
            <Button $small $variant="ghost" onClick={() => input.current?.click()}>
              <Icon of={ImageUp} size={14} /> Neu hochladen
            </Button>
            <HiddenInput
              ref={input}
              type="file"
              accept={MATERIAL_ACCEPT}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                void replace(file);
              }}
            />
            <Button
              $small
              $variant="quiet"
              onClick={() => act(() => ibis.removeMaterialFile(profile.id, materialId, view.file))}
            >
              <Icon of={Trash2} size={14} /> Aus dem Material nehmen
            </Button>
          </Row>
        )}
      </FileName>
      {view.state && <Pill $tone={STATE[view.state].tone}>{FILE_STATE_TEXT[view.state]}</Pill>}
    </FileRow>
  );
}

function usePreview(kidId: string, materialId: string | undefined, file: string): string | null {
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    if (!materialId) return;
    let alive = true;
    void ibis.materialPreview(kidId, materialId, file).then((r) => {
      if (alive && !failed(r)) setPreview(r);
    });
    return () => {
      alive = false;
    };
  }, [kidId, materialId, file]);
  return preview;
}
