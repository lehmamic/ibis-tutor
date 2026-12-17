import { useEffect, useRef, useState } from 'react';

import { failed, type Maybe } from '../../../shared/contracts/api.ts';
import { MATERIAL_ACCEPT, uploadedName } from '../../../shared/contracts/material.ts';
import type { BatchFileView, FileState, InboxJob } from '../../../shared/views/material.ts';
import { ibis, useKid } from '../store.tsx';
import { FileList, FileName, FileRow, HiddenInput, Thumb } from './BatchFiles.styled.tsx';
import { FileText, Icon, ImageUp, Trash2 } from './Icon.tsx';
import { Button, Pill, Row } from './ui.styled.tsx';

const STATE: Record<FileState, { label: string; tone?: 'warn' | 'good' | 'bad' | 'past' }> = {
  waiting: { label: 'wartet', tone: 'past' },
  reading: { label: 'wird gelesen', tone: 'warn' },
  read: { label: 'gelesen', tone: 'good' },
  problem: { label: 'Problem', tone: 'bad' },
};

export type FileAction = (run: () => Promise<Maybe<unknown>>) => void;

export function BatchFiles({ job, files, act }: { job: InboxJob; files: BatchFileView[]; act: FileAction }) {
  return (
    <FileList aria-label="Dateien">
      {files.map((f) => (
        <BatchFile key={f.file} job={job} view={f} act={act} />
      ))}
    </FileList>
  );
}

function BatchFile({ job, view, act }: { job: InboxJob; view: BatchFileView; act: FileAction }) {
  const { profile } = useKid();
  const input = useRef<HTMLInputElement>(null);
  const preview = usePreview(profile.id, job.materialId, view.file);
  const state = view.state && STATE[view.state];
  // Why every file of a failed batch: the run and its file states are gone, so any file may be the broken one.
  const fixable = job.actions.fixFiles && (view.state === 'problem' || job.status === 'failed') && job.materialId;
  const showCounts = !!job.result && (view.state === 'read' || view.state === 'problem');
  const materialId = job.materialId ?? '';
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
        {showCounts && (
          <small>
            {view.words} Wörter · {view.tasks} Aufgaben
          </small>
        )}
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
      {state && <Pill $tone={state.tone}>{state.label}</Pill>}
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
