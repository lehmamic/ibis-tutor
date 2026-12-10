import type { LogLevelView } from '../../../shared/views/log.ts';
import { Bug, Copy, Icon, Radio, Search, TriangleAlert } from '../components/Icon.tsx';
import { Select } from '../components/Select.tsx';
import { Button } from '../components/ui.styled.tsx';
import { LOG_LEVELS, onlyProblems, PROBLEM_LEVELS, TIME_RANGES, type TimeRange } from '../lib/logView.ts';
import { Bar, BarRow, Grow, SearchBox, Status, Toggle } from './logViewer.styled.tsx';

export type ToolbarState = {
  text: string;
  levels: LogLevelView[];
  areas: string[];
  range: TimeRange;
  live: boolean;
};

type Props = {
  state: ToolbarState;
  onChange: (change: Partial<ToolbarState>) => void;
  areas: string[];
  status: string;
  canCopy: boolean;
  onCopy: () => void;
  onReport: () => void;
};

const toggled = <T,>(list: T[], value: T) =>
  list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

export function LogToolbar({ state, onChange, areas, status, canCopy, onCopy, onReport }: Props) {
  const problems = onlyProblems(state.levels);
  return (
    <Bar>
      <BarRow>
        <SearchBox>
          <Icon of={Search} size={16} />
          <input
            type="search"
            aria-label="Im Protokoll suchen"
            placeholder="Suchen: Ereignis, Bereich, Felder, Fehler"
            value={state.text}
            maxLength={200}
            onChange={(e) => onChange({ text: e.target.value })}
          />
        </SearchBox>
        <Select
          small
          auto
          aria-label="Zeitraum"
          value={state.range}
          options={TIME_RANGES.map(({ value, label }) => ({ value, label }))}
          onChange={(range) => onChange({ range: range as TimeRange })}
        />
        <Toggle
          type="button"
          aria-pressed={state.live}
          title="Neue Einträge zeigen, während die App läuft"
          onClick={() => onChange({ live: !state.live })}
        >
          <Icon of={Radio} size={16} />
          Live mitlesen
        </Toggle>
        <Grow />
        <Button type="button" $variant="ghost" $small disabled={!canCopy} onClick={onCopy}>
          <Icon of={Copy} size={16} />
          Kopieren
        </Button>
        <Button type="button" $small onClick={onReport}>
          <Icon of={Bug} size={16} />
          Fehler melden
        </Button>
      </BarRow>
      <BarRow role="group" aria-label="Ebene">
        <Toggle
          type="button"
          aria-pressed={problems}
          onClick={() => onChange({ levels: problems ? [] : PROBLEM_LEVELS })}
        >
          <Icon of={TriangleAlert} size={16} />
          Nur Fehler und Warnungen
        </Toggle>
        {LOG_LEVELS.map((level) => (
          <Toggle
            key={level}
            type="button"
            $level={level}
            aria-pressed={state.levels.includes(level)}
            onClick={() => onChange({ levels: toggled(state.levels, level) })}
          >
            {level}
          </Toggle>
        ))}
        <Grow />
        <Status role="status" aria-atomic="true">
          {status}
        </Status>
      </BarRow>
      {areas.length > 0 && (
        <BarRow role="group" aria-label="Bereich">
          {areas.map((area) => (
            <Toggle
              key={area}
              type="button"
              aria-pressed={state.areas.includes(area)}
              onClick={() => onChange({ areas: toggled(state.areas, area) })}
            >
              {area}
            </Toggle>
          ))}
        </BarRow>
      )}
    </Bar>
  );
}
