import { useState, type FormEvent, type ReactNode } from 'react';
import { createFocusId, type CompletedFocusSession } from '../lib/focusSession';
import { localDay, minutesLabel, summarizeSessions, weekStart, type BoundaryNote, type LockIn, type PlanBlock, type WeeklyReview } from '../lib/premiumWorkspace';
import { TRAINING_PLAN } from '../lib/trainingPlan';

export const toolField = 'block w-full min-h-12 rounded-xl border border-white/15 bg-navy-dark px-3 py-2.5 text-white';
export const toolPanel = 'rounded-2xl border border-white/10 bg-navy-medium p-4 sm:p-6';
export const toolLink = 'inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-semibold text-gold hover:bg-gold/10';

const blockKinds = ['Deep work', 'Routine work', 'Learning', 'Break'];
const durations = [15, 25, 30, 45, 60, 90, 120];
const setupItems = ['Silence notifications', 'Clear your workspace', 'Get water', 'Put your phone away'];

export function ToolLabel({ children, label }: { children: ReactNode; label: string }) {
  return <label className="block space-y-1.5 text-sm font-medium"><span>{label}</span>{children}</label>;
}

export function PremiumPlanner({ blocks, save, remove, focus }: {
  blocks: PlanBlock[];
  save: (block: PlanBlock) => boolean;
  remove: (id: string) => void;
  focus: (mission: string) => void;
}) {
  const [date, setDate] = useState(() => localDay(new Date()));
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('09:00');
  const [duration, setDuration] = useState(25);
  const [kind, setKind] = useState(blockKinds[0]);
  const [editing, setEditing] = useState('');
  const shown = blocks.filter(block => block.date === date).sort((a, b) => a.time.localeCompare(b.time));

  function submit(event: FormEvent) {
    event.preventDefault();
    const [hours, minutes] = time.split(':').map(Number);
    if (!title.trim() || !date || !time) return;
    if (hours * 60 + minutes + duration > 1440) return;
    if (save({ id: editing || createFocusId(), date, time, duration, title: title.trim(), kind })) {
      setTitle('');
      setEditing('');
    }
  }

  return <div className="space-y-4">
    <form className={`${toolPanel} space-y-4`} onSubmit={submit}>
      <ToolLabel label="Date"><input className={toolField} type="date" required value={date} onChange={event => { setDate(event.target.value); setEditing(''); }} /></ToolLabel>
      <ToolLabel label="What are you planning?"><input className={toolField} required maxLength={120} value={title} onChange={event => setTitle(event.target.value)} /></ToolLabel>
      <div className="grid gap-3 sm:grid-cols-3">
        <ToolLabel label="Start time"><input className={toolField} type="time" required value={time} onChange={event => setTime(event.target.value)} /></ToolLabel>
        <ToolLabel label="Duration"><select className={toolField} value={duration} onChange={event => setDuration(Number(event.target.value))}>{durations.map(value => <option key={value} value={value}>{value} minutes</option>)}</select></ToolLabel>
        <ToolLabel label="Type"><select className={toolField} value={kind} onChange={event => setKind(event.target.value)}>{blockKinds.map(value => <option key={value}>{value}</option>)}</select></ToolLabel>
      </div>
      {time.split(':').map(Number).reduce((total, value, index) => total + value * (index === 0 ? 60 : 1), duration) > 1440 &&
        <p role="alert" className="text-sm text-amber-200">Choose a block that ends by midnight.</p>}
      <div className="flex flex-wrap gap-2">
        <button className="gold-button">{editing ? 'Save changes' : 'Add time block'}</button>
        {editing && <button className={toolLink} type="button" onClick={() => { setEditing(''); setTitle(''); }}>Cancel edit</button>}
      </div>
    </form>
    <ul className="divide-y divide-white/10">
      {shown.map(block => <li key={block.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
        <div className="min-w-0"><p className="break-words font-semibold">{block.title}</p><p className="text-sm text-white/65">{block.time} · {block.duration} min · {block.kind}</p></div>
        <div className="flex flex-wrap">
          {block.kind !== 'Break' && <button className={toolLink} onClick={() => focus(block.title)}>Use in Focus</button>}
          <button className={toolLink} onClick={() => { setEditing(block.id); setTitle(block.title); setTime(block.time); setDuration(block.duration); setKind(block.kind); }}>Edit</button>
          <button className={toolLink} onClick={() => { remove(block.id); if (editing === block.id) { setEditing(''); setTitle(''); } }}>Remove</button>
        </div>
      </li>)}
    </ul>
    {!shown.length && <p className="text-sm text-white/65">No time blocks planned for this date.</p>}
  </div>;
}

export function PremiumLockIn({ entry, save, useMission }: {
  entry: LockIn | null; save: (entry: LockIn) => boolean; useMission: (mission: string) => void;
}) {
  const date = localDay(new Date());
  const current = entry?.date === date ? entry : null;
  const [priority, setPriority] = useState(current?.priority ?? '');
  const [barrier, setBarrier] = useState(current?.barrier ?? '');
  const [setup, setSetup] = useState(current?.setup ?? []);
  return <form className={`${toolPanel} space-y-4`} onSubmit={event => {
    event.preventDefault();
    if (priority.trim() && save({ date, priority: priority.trim(), barrier: barrier.trim(), setup })) useMission(priority.trim());
  }}>
    <ToolLabel label="Your main priority"><input className={toolField} required maxLength={200} value={priority} onChange={event => setPriority(event.target.value)} /></ToolLabel>
    <ToolLabel label="What might interrupt you?"><textarea className={toolField} maxLength={800} value={barrier} onChange={event => setBarrier(event.target.value)} /></ToolLabel>
    <fieldset className="space-y-2">
      <legend className="mb-2 font-semibold">Set up your workspace</legend>
      {setupItems.map(item => <label key={item} className="flex min-h-10 items-center gap-3 text-sm"><input type="checkbox" className="size-5 accent-gold" checked={setup.includes(item)}
        onChange={event => setSetup(items => event.target.checked ? [...items, item] : items.filter(value => value !== item))} />{item}</label>)}
    </fieldset>
    <button className="gold-button">Save and set today’s mission</button>
  </form>;
}

export function PremiumWeeklyReview({ entries, history, save }: {
  entries: WeeklyReview[]; history: CompletedFocusSession[]; save: (entry: WeeklyReview) => boolean;
}) {
  const now = new Date();
  const week = weekStart(now);
  const [selectedWeek, setSelectedWeek] = useState(week);
  const [draft, setDraft] = useState(() => entries.find(entry => entry.week === week) ?? { week, win: '', obstacle: '', next: '' });
  const [year, month, day] = selectedWeek.split('-').map(Number);
  const weekEnd = new Date(year, month - 1, day + 7);
  const summaryDate = new Date(Math.min(now.getTime(), weekEnd.getTime() - 1));
  const recent = summarizeSessions(history.filter(session => weekStart(new Date(session.completedAt)) === selectedWeek), 7, summaryDate);
  const through = selectedWeek === week ? 'so far this week' : 'in the available history for this week';
  return <div className="space-y-4">
    <ToolLabel label="Week of"><select className={toolField} value={selectedWeek} onChange={event => {
      const value = event.target.value;
      setSelectedWeek(value);
      setDraft(entries.find(entry => entry.week === value) ?? { week: value, win: '', obstacle: '', next: '' });
    }}>{[week, ...entries.map(entry => entry.week).filter(value => value !== week)].map(value => <option key={value}>{value}</option>)}</select></ToolLabel>
    <p className="text-sm text-white/70">{recent.sessions} sessions · {minutesLabel(recent.seconds)} of focus {through}.</p>
    <form className={`${toolPanel} space-y-4`} onSubmit={event => {
      event.preventDefault();
      const next = { week: selectedWeek, win: draft.win.trim(), obstacle: draft.obstacle.trim(), next: draft.next.trim() };
      if (next.next) save(next);
    }}>
      <ToolLabel label="What worked?"><textarea className={toolField} rows={2} maxLength={1600} value={draft.win} onChange={event => setDraft({ ...draft, win: event.target.value })} /></ToolLabel>
      <ToolLabel label="What interrupted your focus?"><textarea className={toolField} rows={2} maxLength={1600} value={draft.obstacle} onChange={event => setDraft({ ...draft, obstacle: event.target.value })} /></ToolLabel>
      <ToolLabel label="What will you change next week?"><textarea className={toolField} rows={2} required maxLength={1600} value={draft.next} onChange={event => setDraft({ ...draft, next: event.target.value })} /></ToolLabel>
      <button className="gold-button">Save weekly review</button>
    </form>
  </div>;
}

export function PremiumAnalytics({ history }: { history: CompletedFocusSession[] }) {
  const [days, setDays] = useState(7);
  const totals = summarizeSessions(history, days);
  const high = Math.max(1, ...totals.buckets.map(bucket => bucket.seconds));
  return <div className="space-y-4">
    <ToolLabel label="Date range"><select className={toolField} value={days} onChange={event => setDays(Number(event.target.value))}><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option></select></ToolLabel>
    <p className="text-sm text-white/65">Based on up to 50 of your most recent sessions.</p>
    <dl className={`${toolPanel} grid grid-cols-2 gap-4 sm:grid-cols-4`}>
      <div><dt>Time focused</dt><dd className="text-gold">{minutesLabel(totals.seconds)}</dd></div>
      <div><dt>Sessions</dt><dd className="text-gold">{totals.sessions}</dd></div>
      <div><dt>Full blocks</dt><dd className="text-gold">{totals.fullBlocks}</dd></div>
      <div><dt>Days active</dt><dd className="text-gold">{totals.activeDays}</dd></div>
    </dl>
    {totals.sessions === 0 ? <p className="text-sm text-white/65">Complete a focus session to see your activity here.</p> : <ol aria-label="Daily focus time" className={`${toolPanel} space-y-2`}>
      {totals.buckets.map(bucket => <li key={bucket.date} className="grid grid-cols-[5.5rem_1fr_4rem] items-center gap-3 text-sm">
        <time dateTime={bucket.date}>{new Date(`${bucket.date}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</time>
        <div aria-hidden="true" className="h-2 rounded-full bg-white/10"><div className="h-full rounded-full bg-gold" style={{ width: `${bucket.seconds / high * 100}%` }} /></div>
        <span className="text-right tabular-nums">{minutesLabel(bucket.seconds)}</span>
      </li>)}
    </ol>}
  </div>;
}

export function PremiumTraining({ completed, toggle }: { completed: number[]; toggle: (week: number) => void }) {
  return <div className="space-y-3">
    <p className="text-sm text-white/70">{completed.length} of {TRAINING_PLAN.length} weeks completed.</p>
    {TRAINING_PLAN.map(phase => <details key={phase.week} className={toolPanel} open={phase.week === 1 ? true : undefined}>
      <summary className="cursor-pointer font-semibold">Week {phase.week} · {phase.title}{completed.includes(phase.week) && ' · Complete'}</summary>
      <p className="my-3 text-sm text-white/70">{phase.description}</p>
      <p className="text-sm">{phase.mission}</p>
      <label className="mt-3 flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" className="size-5 accent-gold" checked={completed.includes(phase.week)} onChange={() => toggle(phase.week)} />Mark week complete</label>
    </details>)}
  </div>;
}

const scripts = [
  { name: 'Protect a focus block', text: 'I’m focusing on a deadline right now. I’ll be available again at [time] and can respond then.' },
  { name: 'Decline a meeting', text: 'Thanks for the invite. Could we handle this by email? If a conversation would help, I’m available at [time].' },
  { name: 'Set an away message', text: 'I’m away from messages until [time]. If this is urgent, please say what you need and when.' },
];

export function PremiumBoundaryVault({ notes, add, remove }: { notes: BoundaryNote[]; add: (text: string) => boolean; remove: (id: string) => void }) {
  const [draft, setDraft] = useState('');
  const [copy, setCopy] = useState('');
  return <div className="space-y-4">
    {scripts.map(script => <section key={script.name} className={toolPanel}>
      <h3 className="font-semibold">{script.name}</h3><p className="mt-2 text-sm text-white/75">{script.text}</p>
      <button className={toolLink} onClick={async () => {
        try { await navigator.clipboard.writeText(script.text); setCopy(`Copied ${script.name.toLowerCase()}.`); }
        catch { setCopy('Could not copy. Select the script text to copy it manually.'); }
      }}>Copy script</button>
    </section>)}
    {copy && <p role="status" className="text-sm text-white/70">{copy}</p>}
    <form className={`${toolPanel} space-y-3`} onSubmit={event => {
      event.preventDefault();
      if (draft.trim() && add(draft.trim())) setDraft('');
    }}>
      <ToolLabel label="Log a distraction"><textarea className={toolField} required rows={2} maxLength={500} value={draft} onChange={event => setDraft(event.target.value)} /></ToolLabel>
      <p className="text-sm text-white/65">Notes stay in this account’s workspace on this device. Keep sensitive details out.</p>
      <button className="gold-button">Save note</button>
    </form>
    <ul className="divide-y divide-white/10">{notes.map(note => <li className="flex items-center justify-between gap-3 py-2" key={note.id}>
      <span className="min-w-0 break-words">{note.text}</span><button className={toolLink} onClick={() => remove(note.id)}>Remove</button>
    </li>)}</ul>
  </div>;
}
