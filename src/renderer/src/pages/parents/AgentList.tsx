import { useLayoutEffect, useRef, useState } from 'react';

import { ChevronDown, ChevronUp, Icon } from '../../components/Icon.tsx';
import { Button, Muted, Row } from '../../components/ui.styled.tsx';
import type { AgentRow } from '../../lib/agentList.ts';
import {
  AgentButton,
  AgentFacts,
  AgentItem,
  AgentItems,
  AgentName,
  DefaultPill,
  OrderBar,
  Position,
  SwitchHit,
} from './agents.styled.tsx';
import { AgentStateText } from './AgentStateText.tsx';
import { Switch } from './parents.styled.tsx';

export function AgentList({
  rows,
  selected,
  panelId,
  loading,
  onSelect,
  onEnable,
}: {
  rows: AgentRow[];
  selected: string;
  panelId: (id: string) => string;
  loading: boolean;
  onSelect: (id: string) => void;
  onEnable: (id: string, enabled: boolean) => void;
}) {
  return (
    <AgentItems aria-label="Agents in ihrer Reihenfolge">
      {rows.map((row) => (
        <AgentItem key={row.id} data-selected={row.id === selected || undefined}>
          <AgentButton
            type="button"
            aria-current={row.id === selected}
            aria-controls={panelId(row.id)}
            onClick={() => onSelect(row.id)}
          >
            <Position>{row.position}</Position>
            <AgentFacts>
              <AgentName>
                <b>{row.label}</b>
                {row.version && <small>{row.version}</small>}
                {row.isDefault && <DefaultPill>Standard</DefaultPill>}
              </AgentName>
              <AgentStateText state={row.state} />
            </AgentFacts>
          </AgentButton>
          <SwitchHit>
            <Switch>
              <input
                type="checkbox"
                role="switch"
                aria-label={`${row.label} eingeschaltet`}
                checked={row.enabled}
                disabled={loading || !row.runnable}
                onChange={(e) => onEnable(row.id, e.target.checked)}
              />
            </Switch>
          </SwitchHit>
        </AgentItem>
      ))}
    </AgentItems>
  );
}

export function AgentOrder({
  row,
  count,
  onMove,
}: {
  row: AgentRow;
  count: number;
  onMove: (step: -1 | 1) => Promise<boolean>;
}) {
  const up = useRef<HTMLButtonElement>(null);
  const down = useRef<HTMLButtonElement>(null);
  const pendingMove = useRef<{ id: string; step: -1 | 1 } | null>(null);
  const [movedId, setMovedId] = useState<string | null>(null);

  // Why: at an end the pressed button gets disabled and would lose the keyboard focus.
  useLayoutEffect(() => {
    const move = pendingMove.current;
    pendingMove.current = null;
    if (move?.id !== row.id) return;
    const [pressed, other] = move.step < 0 ? [up.current, down.current] : [down.current, up.current];
    if (pressed?.disabled) other?.focus();
  }, [row.id, row.position]);

  async function move(step: -1 | 1) {
    pendingMove.current = { id: row.id, step };
    if (await onMove(step)) setMovedId(row.id);
    else pendingMove.current = null;
  }

  return (
    <OrderBar role="group" aria-label={`Reihenfolge von ${row.label}`}>
      <Row>
        <Button
          ref={up}
          type="button"
          $variant="quiet"
          $small
          disabled={!row.runnable || row.position === 1}
          onClick={() => void move(-1)}
        >
          <Icon of={ChevronUp} size={16} /> Nach oben
        </Button>
        <Button
          ref={down}
          type="button"
          $variant="quiet"
          $small
          disabled={!row.runnable || row.position === count}
          onClick={() => void move(1)}
        >
          <Icon of={ChevronDown} size={16} /> Nach unten
        </Button>
      </Row>
      <Muted $small>Verschiebt {row.label}. Der erste eingeschaltete Agent ist der Standard.</Muted>
      <Muted $small role="status">
        {movedId === row.id && `${row.label} ist jetzt an Position ${row.position} von ${count}.`}
      </Muted>
    </OrderBar>
  );
}
