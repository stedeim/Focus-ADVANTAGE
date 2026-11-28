import { useState } from 'react';
import { ArrowLeft, ArrowRight, CalendarDays, Calculator, ChartNoAxesColumnIncreasing, ClipboardList, GraduationCap, NotebookPen, Shield, Sparkles, Users } from 'lucide-react';
import { createFocusId, type CompletedFocusSession } from '../lib/focusSession';
import { readPremiumWorkspace, updatePremiumWorkspace, type PremiumWorkspace } from '../lib/premiumWorkspace';
import { DistractionDebtCalculator } from './DistractionDebtCalculator';
import { PremiumAnalytics, PremiumBoundaryVault, PremiumLockIn, PremiumPlanner, PremiumTraining, PremiumWeeklyReview, toolLink } from './PremiumPersonalTools';
import { PremiumCircle, PremiumCoach } from './PremiumNetworkTools';

const tools = [
  { id: 'calculator', label: 'Distraction Debt Calculator', detail: 'Estimate the time an interruption can cost.', icon: Calculator },
  { id: 'planner', label: 'Planner', detail: 'Schedule focus, learning, and breaks.', icon: CalendarDays },
  { id: 'lock-in', label: 'Morning Lock-In', detail: 'Choose today’s priority and prepare your space.', icon: ClipboardList },
  { id: 'review', label: 'Weekly Review', detail: 'Reflect on what worked and plan next week.', icon: NotebookPen },
  { id: 'training', label: 'Six-Week Training Plan', detail: 'Build one focus habit each week.', icon: GraduationCap },
  { id: 'analytics', label: 'Focus Analytics', detail: 'See time, sessions, and completion by day.', icon: ChartNoAxesColumnIncreasing },
  { id: 'vault', label: 'Boundary Vault', detail: 'Copy boundary scripts and keep distraction notes.', icon: Shield },
  { id: 'coach', label: 'AI Coach', detail: 'Get help choosing a practical next step.', icon: Sparkles },
  { id: 'circle', label: 'Accountability Circle', detail: 'Share check-ins with your invited group.', icon: Users },
] as const;
type ToolId = typeof tools[number]['id'];
type Props = {
  owner: string;
  userId: string;
  history: CompletedFocusSession[];
  back: () => void;
  openFocus: (mission: string) => void;
  setMission: (mission: string) => void;
};

export default function PremiumTools({ owner, userId, history, back, openFocus, setMission }: Props) {
  const [selected, setSelected] = useState<ToolId | null>(null);
  const [workspace, setWorkspace] = useState(() => {
    try { return readPremiumWorkspace(owner); }
    catch { return null; }
  });
  const [notice, setNotice] = useState('');
  const [failed, setFailed] = useState(false);
  const tool = tools.find(candidate => candidate.id === selected);

  function change(edit: (current: PremiumWorkspace) => PremiumWorkspace, success = 'Saved on this device.') {
    try {
      setWorkspace(updatePremiumWorkspace(owner, edit));
      setFailed(false);
      setNotice(success);
      return true;
    } catch {
      setNotice('Could not save these changes on this device. Check your storage and try again.');
      setFailed(true);
      return false;
    }
  }

  function content() {
    if (!tool) return <ul className="grid gap-2 sm:grid-cols-2">
      {tools.map(({ id, icon: Icon, label, detail }) => <li key={id}>
        <button className="flex h-full w-full items-center gap-3 rounded-xl border border-white/10 bg-navy-medium p-4 text-left transition-colors hover:border-gold/40"
          onClick={() => { setSelected(id); setNotice(''); }}>
          <Icon size={21} className="shrink-0 text-gold" aria-hidden="true" />
          <span className="min-w-0 flex-1"><span className="block font-semibold">{label}</span><span className="mt-0.5 block text-sm text-white/65">{detail}</span></span>
          <ArrowRight size={15} className="shrink-0 text-gold" aria-hidden="true" />
        </button>
      </li>)}
    </ul>;

    switch (tool.id) {
      case 'calculator': return <DistractionDebtCalculator />;
      case 'analytics': return <PremiumAnalytics history={history} />;
      case 'coach': return <PremiumCoach userId={userId} />;
      case 'circle': return <PremiumCircle userId={userId} />;
    }
    if (!workspace) return <div className="space-y-2">
      <p role="alert" className="text-amber-200">Your saved Premium workspace could not load.</p>
      <button className={toolLink} onClick={() => { try { setWorkspace(readPremiumWorkspace(owner)); } catch { setNotice('Storage is still unavailable.'); setFailed(true); } }}>Retry storage</button>
    </div>;

    switch (tool.id) {
      case 'planner': return <PremiumPlanner blocks={workspace.blocks} focus={openFocus}
        save={block => change(current => ({ ...current, blocks: [...current.blocks.filter(entry => entry.id !== block.id), block] }))}
        remove={id => change(current => ({ ...current, blocks: current.blocks.filter(block => block.id !== id) }), 'Time block removed.')} />;
      case 'lock-in': return <PremiumLockIn entry={workspace.lockIn} useMission={setMission}
        save={entry => change(current => ({ ...current, lockIn: entry }), 'Lock-in saved and today’s mission updated.')} />;
      case 'review': return <PremiumWeeklyReview entries={workspace.reviews} history={history}
        save={entry => change(current => ({ ...current, reviews: [entry, ...current.reviews.filter(review => review.week !== entry.week)].sort((a, b) => b.week.localeCompare(a.week)) }))} />;
      case 'training': return <PremiumTraining completed={workspace.weeks}
        toggle={week => change(current => ({ ...current, weeks: current.weeks.includes(week) ? current.weeks.filter(value => value !== week) : [...current.weeks, week] }))} />;
      case 'vault': return <PremiumBoundaryVault notes={workspace.notes}
        add={text => change(current => ({ ...current, notes: [{ id: createFocusId(), text }, ...current.notes] }))}
        remove={id => change(current => ({ ...current, notes: current.notes.filter(note => note.id !== id) }), 'Note removed.')} />;
    }
  }

  return <section className="mx-auto max-w-4xl space-y-4" aria-labelledby="premium-tools-heading">
    <button className={`${toolLink} -ml-2 gap-2`} onClick={() => {
      if (!tool) back();
      else { setSelected(null); setNotice(''); }
    }}><ArrowLeft size={16} aria-hidden="true" />{tool ? 'All Premium tools' : 'Home'}</button>
    <div>
      <h2 id="premium-tools-heading" className="text-2xl font-semibold tracking-tight sm:text-4xl">{tool?.label ?? 'Premium tools'}</h2>
      <p className="mt-2 text-sm text-white/70">{tool?.detail ?? 'Plan your focus, review your progress, or get support for your next session.'}</p>
    </div>
    {notice && <p role={failed ? 'alert' : 'status'} className={failed ? 'text-sm text-amber-200' : 'text-sm text-white/75'}>{notice}</p>}
    {content()}
  </section>;
}
