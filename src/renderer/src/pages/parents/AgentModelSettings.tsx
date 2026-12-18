import { useState } from 'react';

import type { AgentChange, AgentEffortView, AgentView } from '../../../../shared/views/settings.ts';
import { Select } from '../../components/Select.tsx';
import { Button, ErrorText, Field, Row } from '../../components/ui.styled.tsx';
import { Fixed, Setting } from './SettingParts.tsx';

const OTHER = '__other__';
const AUTOMATIC = '__auto__';
const EFFORT_LABELS: Record<AgentEffortView, string> = { low: 'Wenig', normal: 'Normal', high: 'Viel' };

export function AgentModelSettings({
  agent,
  error,
  onChange,
}: {
  agent: AgentView;
  error?: string;
  onChange: (change: Partial<AgentChange>) => void;
}) {
  const fixed = agent.fixedModel !== null;
  const known = agent.models.some((m) => m.id === agent.model);
  const [other, setOther] = useState(!known);
  const [custom, setCustom] = useState(known ? '' : agent.model);

  return (
    <>
      <Setting
        name="Modell"
        hint={
          agent.runnable
            ? 'Für das Gespräch, das Üben, Material und Arbeitsblätter. Ein Wechsel gilt ab dem nächsten Auftrag.'
            : `Gilt, sobald Ibis mit ${agent.label} arbeiten kann.`
        }
        control={() => (
          <Select
            aria-label={`Modell von ${agent.label}`}
            disabled={fixed}
            value={other ? OTHER : agent.model}
            auto
            onChange={(v) => {
              if (v === OTHER) return setOther(true);
              setOther(false);
              onChange({ model: v });
            }}
            options={[
              ...agent.models.map((m) => ({ value: m.id, label: m.hint ? `${m.label} (${m.hint})` : m.label })),
              { value: OTHER, label: 'Anderes Modell …' },
            ]}
          />
        )}
        detail={
          (other || fixed || error) && (
            <>
              {other && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (custom.trim()) onChange({ model: custom.trim() });
                  }}
                >
                  <Row>
                    <Field>
                      Name des Modells
                      <input
                        value={custom}
                        disabled={fixed}
                        onChange={(e) => setCustom(e.target.value)}
                        placeholder={`z.B. ${agent.models[0]?.id ?? agent.model}`}
                        maxLength={60}
                      />
                    </Field>
                    <Button
                      type="submit"
                      $variant="ghost"
                      disabled={fixed || !custom.trim() || custom.trim() === agent.model}
                    >
                      Verwenden
                    </Button>
                  </Row>
                </form>
              )}
              {fixed && <Fixed>Das Modell ist mit IBIS_TUTOR_MODEL fest eingestellt ({agent.fixedModel}).</Fixed>}
              {error && <ErrorText role="alert">{error}</ErrorText>}
            </>
          )
        }
      />
      {agent.efforts.length > 0 && (
        <Setting
          name="Aufwand"
          hint={`Wie gründlich ${agent.label} nachdenkt. Mehr Aufwand dauert länger.`}
          control={() => (
            <Select
              aria-label={`Aufwand von ${agent.label}`}
              value={agent.effort ?? AUTOMATIC}
              auto
              onChange={(v) => onChange({ effort: v === AUTOMATIC ? undefined : (v as AgentEffortView) })}
              options={[
                { value: AUTOMATIC, label: 'Automatisch (je nach Auftrag)' },
                ...agent.efforts.map((e) => ({ value: e, label: EFFORT_LABELS[e] })),
              ]}
            />
          )}
        />
      )}
    </>
  );
}
