import React from 'react';
import type { SaveStatus } from '../hooks/useWorkspace';
import type { CompletedFocusSession } from '../lib/focusSession';
import { ArrowRight, Play } from 'lucide-react';
import { MascotSlot } from './mascot/MascotSlot';
import type { LighthouseState } from './mascot/lighthouse/palette';

interface DashboardProps {
  mission: string;
  reviewNote: string;
  setMission: (mission: string) => void;
  onMissionStart: (mission: string) => void;
  onSaveReview: (note: string) => void;
  onOpenPaywall: () => void;
  onOpenPremiumTools?: () => void;
  isPremium: boolean;
  missionSaveStatus: SaveStatus;
  reviewSaveStatus: SaveStatus;
  storageFailed?: boolean;
  onRetrySave: () => void;
  showPremiumOffer?: boolean;
  activeSession?: boolean;
  history?: CompletedFocusSession[];
  mascotState?: LighthouseState;
  onCelebrateEnd?: () => void;
}

export const Dashboard: React.FC<DashboardProps> = ({
  mission,
  reviewNote,
  setMission,
  onMissionStart,
  onSaveReview,
  onOpenPaywall,
  onOpenPremiumTools,
  isPremium,
  missionSaveStatus, reviewSaveStatus, storageFailed = false, onRetrySave,
  showPremiumOffer = true,
  activeSession = false,
  history = [],
  mascotState = 'idle',
  onCelebrateEnd,
}) => {
  const [draftReview, setDraftReview] = React.useState(reviewNote);

  React.useEffect(() => {
    setDraftReview(reviewNote);
  }, [reviewNote]);

  const handleSaveReview = () => {
    onSaveReview(draftReview.trim());
  };

  const saveLabel = (status: SaveStatus) => status === 'saving' ? 'Saving to cloud…' : status === 'cloud' ? 'Saved to cloud' : status === 'error' ? (storageFailed ? 'Cloud save failed; device storage is unavailable.' : 'Cloud save failed. Your device draft is kept.') : storageFailed ? 'Not saved on this device' : 'Saved on this device';

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:gap-12">
      <div className="space-y-8">
        <section aria-labelledby="mission-heading" className="rounded-3xl border border-white/10 bg-navy-medium px-5 py-6 sm:p-8">
          <div className="flex items-start gap-4">
            <MascotSlot state={mascotState} size={56} onCelebrateEnd={onCelebrateEnd} />
            <div className="min-w-0">
              <h2 id="mission-heading" className="text-3xl font-semibold tracking-tight sm:text-4xl">Today’s mission</h2>
              <p className="mt-2 text-sm text-white/70 sm:text-base">What’s the one thing you want to move forward?</p>
            </div>
          </div>
          <div className="mt-6 space-y-3">
            <label htmlFor="focus-mission" className="sr-only">Mission</label>
            <input
              id="focus-mission"
              value={mission}
              onChange={(e) => setMission(e.target.value)}
              placeholder="Write one task"
              className="w-full rounded-xl border border-white/15 bg-navy-dark px-4 py-3.5 text-base text-white placeholder:text-white/55 focus:border-gold"
            />
            <p role="status" className="text-xs text-white/65">{saveLabel(missionSaveStatus)}</p>
            <button onClick={() => onMissionStart(mission.trim() || 'Deep Work Session')} className="gold-button mt-4 w-full sm:w-fit">
              <Play size={16} fill="currentColor" aria-hidden="true" />
              {activeSession ? 'Return to Focus Session' : 'Start Focus Session'}
            </button>
          </div>
        </section>

        <section aria-labelledby="review-heading" className="space-y-3 px-1 sm:px-2">
          <h3 id="review-heading" className="text-lg font-semibold">Quick review</h3>
          <label htmlFor="focus-review" className="sr-only">What moved forward?</label>
          <textarea
            id="focus-review"
            value={draftReview}
            onChange={(e) => setDraftReview(e.target.value)}
            placeholder="What moved forward?"
            rows={3}
            className="w-full rounded-xl border border-white/15 bg-navy-medium px-4 py-3 text-base text-white placeholder:text-white/55 focus:border-gold"
          />
          <div className="flex items-center justify-between gap-3">
            <span role="status" className="text-xs text-white/65">
              {draftReview.trim() !== reviewNote ? 'Unsaved review' : saveLabel(reviewSaveStatus)}
            </span>
            <button onClick={handleSaveReview} className="min-h-11 shrink-0 rounded-lg px-3 text-sm font-semibold text-gold hover:bg-gold/10">
              {reviewSaveStatus === 'saving' ? 'Saving…' : 'Save Review'}
            </button>
          </div>
          {(missionSaveStatus === 'error' || reviewSaveStatus === 'error') && <button onClick={onRetrySave} className="min-h-11 rounded-lg border border-gold/30 px-4 text-gold">Retry cloud save</button>}
        </section>
      </div>

      <div className="space-y-7 px-1 sm:px-2 lg:pt-3">
        {isPremium && onOpenPremiumTools && <button onClick={onOpenPremiumTools}
          className="flex w-full min-h-12 items-center justify-between gap-3 rounded-xl border border-gold/25 bg-gold/10 px-4 py-3 text-left font-semibold text-gold hover:border-gold/50">
          Premium tools <ArrowRight size={17} aria-hidden="true" />
        </button>}
        {isPremium && <FocusInsights history={history} />}
        <section className="space-y-3" aria-labelledby="recent-sessions">
          <h3 id="recent-sessions" className="text-lg font-semibold">Recent sessions</h3>
          {history.length === 0 ? <p className="text-sm text-white/65">Your completed focus sessions will appear here.</p> : (
            <ol className="divide-y divide-white/10">
              {history.slice(0, 10).map((session) => (
                <li key={session.id} className="py-3">
                  <p className="font-medium break-words">{session.mission}</p>
                  <p className="text-sm text-white/65">
                    {Math.floor(session.durationSeconds / 60)}m {session.durationSeconds % 60}s · {session.fullBlock ? 'Full focus block' : 'Finished early'}
                  </p>
                  <time className="text-xs text-white/60" dateTime={new Date(session.completedAt).toISOString()}>{new Date(session.completedAt).toLocaleString()}</time>
                </li>
              ))}
            </ol>
          )}
        </section>
        {!isPremium && showPremiumOffer && (
          <section aria-labelledby="premium-preview" className="border-t border-white/10 pt-5">
            <h3 id="premium-preview" className="font-semibold">Premium</h3>
            <p className="mt-1 text-sm text-white/65">Get a planner, weekly review, focus analytics, and more.</p>
            <button onClick={onOpenPaywall} className="mt-1 inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-semibold text-gold hover:text-gold-light">
              See Premium <ArrowRight size={15} aria-hidden="true" />
            </button>
          </section>
        )}
      </div>
    </div>
  );
};


function FocusInsights({ history }: { history: CompletedFocusSession[] }) {
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6).getTime();
  const recent = history.filter(session => session.completedAt >= start && session.completedAt <= today.getTime());
  const total = recent.reduce((seconds, session) => seconds + session.durationSeconds, 0);
  const fullBlocks = recent.filter(session => session.fullBlock).length;
  return <section className="rounded-2xl border border-white/10 bg-navy-medium p-4 space-y-3" aria-labelledby="focus-insights">
    <h3 id="focus-insights" className="text-lg font-bold">Focus insights</h3>
    <p className="text-sm text-white/60">Last 7 days, based on your recent session history.</p>
    <dl className="grid grid-cols-3 gap-3 text-sm">
      <div><dt className="text-white/60">Focus time</dt><dd>{Math.floor(total / 60)}m {total % 60}s</dd></div>
      <div><dt className="text-white/60">Sessions</dt><dd>{recent.length}</dd></div>
      <div><dt className="text-white/60">Full blocks</dt><dd>{fullBlocks}</dd></div>
    </dl>
  </section>;
}
