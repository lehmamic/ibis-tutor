import { useState } from 'react';

import type { FieldAnswer, FigureAnswers, KidField, KidScene } from '../../../../shared/views/representations.ts';
import { Button, Muted, Row, Stack } from '../ui.styled.tsx';
import { Representation } from './Representation.tsx';

type Props = {
  scene: KidScene;
  locked: boolean;
  busy?: boolean;
  wrong?: readonly string[];
  onSubmit: (answer: string) => void;
};

const isBlank = (f: KidField, v: FieldAnswer | undefined) =>
  v === undefined ||
  v === null ||
  (typeof v === 'string' && !v.trim()) ||
  (Array.isArray(v) && v.length < (f.shape.kind === 'segment' ? 2 : 1));

export function FigureForm({ scene, locked, busy = false, wrong = [], onSubmit }: Props) {
  const [answers, setAnswers] = useState<FigureAnswers>({});
  const [checked, setChecked] = useState(false);
  const set = (id: string, value: FieldAnswer) => setAnswers((a) => ({ ...a, [id]: value }));
  const missing = scene.fields.filter((f) => f.required && isBlank(f, answers[f.id])).map((f) => f.label);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (locked) return;
        setChecked(true);
        if (!missing.length) onSubmit(JSON.stringify(answers));
      }}
    >
      <Stack $gap="8px">
        <Representation scene={scene} answers={answers} onChange={set} locked={locked} wrong={wrong} />
        {!locked && checked && missing.length > 0 && (
          <Muted role="status">Es fehlt noch etwas in der Darstellung: {missing.join(', ')}.</Muted>
        )}
        {!locked && (
          <Row>
            <Button type="submit" disabled={busy}>
              Prüfen
            </Button>
          </Row>
        )}
      </Stack>
    </form>
  );
}
