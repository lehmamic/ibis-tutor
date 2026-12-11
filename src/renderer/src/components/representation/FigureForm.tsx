import { useState } from 'react';

import type { FieldAnswer, FigureAnswers, KidScene } from '../../../../shared/views/representations.ts';
import { Button, Row, Stack } from '../ui.styled.tsx';
import { Representation } from './Representation.tsx';

type Props = {
  scene: KidScene;
  locked: boolean;
  busy?: boolean;
  wrong?: readonly string[];
  onSubmit: (answer: string) => void;
};

export function FigureForm({ scene, locked, busy = false, wrong = [], onSubmit }: Props) {
  const [answers, setAnswers] = useState<FigureAnswers>({});
  const set = (id: string, value: FieldAnswer) => setAnswers((a) => ({ ...a, [id]: value }));
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!locked) onSubmit(JSON.stringify(answers));
      }}
    >
      <Stack $gap="8px">
        <Representation scene={scene} answers={answers} onChange={set} locked={locked} wrong={wrong} />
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
