import { useState } from 'react';
import { ToolLabel, toolField, toolPanel } from './PremiumPersonalTools';

const levels = [
  { label: 'Routine task', multiplier: 3, minutes: 5 },
  { label: 'Moderate task', multiplier: 5, minutes: 10 },
  { label: 'Deep work', multiplier: 7, minutes: 15 },
];

function timeLabel(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return minutes > 0 ? `${minutes}m ${remainder}s` : `${seconds}s`;
}

export function DistractionDebtCalculator() {
  const [seconds, setSeconds] = useState(30);
  const [levelIndex, setLevelIndex] = useState(2);
  const level = levels[levelIndex];
  const recovery = seconds * level.multiplier;
  const attention = level.minutes * 60;
  const debt = recovery + attention;
  return <div className="grid gap-4 sm:grid-cols-2">
    <div className={`${toolPanel} space-y-4`}>
      <ToolLabel label={`Interruption length · ${timeLabel(seconds)}`}><input type="range" min={5} max={300} step={5}
        className="block min-h-11 w-full accent-gold" value={seconds} onChange={event => setSeconds(Number(event.target.value))} /></ToolLabel>
      <ToolLabel label="Type of work"><select className={toolField} value={levelIndex} onChange={event => setLevelIndex(Number(event.target.value))}>
        {levels.map((entry, index) => <option key={entry.label} value={index}>{entry.label}</option>)}
      </select></ToolLabel>
      <p className="text-sm text-white/65">This is a planning estimate. The time it takes to refocus varies by person and task.</p>
    </div>
    <div className={`${toolPanel} space-y-3`} aria-live="polite">
      <p className="text-sm text-white/70">Estimated distraction debt</p>
      <p className="text-4xl font-semibold tabular-nums text-gold">{timeLabel(debt)}</p>
      <dl className="space-y-2 text-sm">
        <div className="flex justify-between gap-2"><dt>Refocus estimate</dt><dd>{timeLabel(recovery)}</dd></div>
        <div className="flex justify-between gap-2"><dt>Additional attention cost</dt><dd>{timeLabel(attention)}</dd></div>
        <div className="flex justify-between gap-2 border-t border-white/10 pt-2"><dt>Relative to the interruption</dt><dd>{(debt / seconds).toFixed(1)}×</dd></div>
      </dl>
    </div>
  </div>;
}
