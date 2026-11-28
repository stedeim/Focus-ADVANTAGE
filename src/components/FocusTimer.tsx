import React from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { MascotSlot } from './mascot/MascotSlot';

interface FocusTimerProps {
  mission?: string | null;
  streak?: number;
  timeLeft: number;
  isActive: boolean;
  hasSession: boolean;
  onStart: () => void;
  onPause: () => void;
  onReset: () => void;
  onFinish: () => void;
  saveFailed?: boolean;
}

const DEFAULT_MINUTES = 25;
const TOTAL_SECONDS = DEFAULT_MINUTES * 60;

export const FocusTimer: React.FC<FocusTimerProps> = ({
  mission,
  streak = 0,
  timeLeft, isActive, hasSession, onStart, onPause, onReset, onFinish, saveFailed,
}) => {
  const progress = Math.max(0, Math.min(1, 1 - timeLeft / TOTAL_SECONDS));
  const minutes = Math.floor(timeLeft / 60);
  const seconds = String(timeLeft % 60).padStart(2, '0');
  const time = `${String(minutes).padStart(2, '0')}:${seconds}`;
  const status = isActive ? 'Focusing' : hasSession ? 'Paused' : 'Ready to focus';
  const action = isActive ? 'Pause timer' : hasSession ? 'Resume timer' : 'Start timer';
  const circumference = 2 * Math.PI * 105;
  const trackLength = circumference * (320 / 360);
  const mascotState = !hasSession ? 'idle' : isActive ? 'focus' : 'paused';
  const mascotSize = !hasSession ? 96 : isActive ? 120 : 104;

  return (
    <section aria-labelledby="focus-title" className="mx-auto max-w-lg py-2 text-center sm:py-8">
      <p className="text-sm font-medium text-gold">Focus session</p>
      <h2 id="focus-title" className="mt-2 break-words text-3xl font-semibold tracking-tight sm:text-4xl">{mission || 'Focus timer'}</h2>
      <p className="mt-2 text-sm text-white/70">{DEFAULT_MINUTES} minutes for one task</p>

      <div className="relative mx-auto my-6 aspect-square w-full max-w-[15rem] sm:my-8 sm:max-w-[19rem]">
        <svg viewBox="0 0 250 250" className="size-full" aria-hidden="true">
          <circle cx="125" cy="125" r="105" fill="none" stroke="currentColor" strokeWidth="8"
            strokeLinecap="round" strokeDasharray={`${trackLength} ${circumference}`}
            transform="rotate(65 125 125)" className="text-white/15" />
          {progress > 0 && <circle cx="125" cy="125" r="105" fill="none" stroke="currentColor" strokeWidth="8"
            strokeLinecap="round" strokeDasharray={`${progress * trackLength} ${circumference}`}
            transform="rotate(65 125 125)" className="text-gold motion-safe:transition-[stroke-dasharray] motion-safe:duration-1000 motion-safe:ease-linear" />}
          <circle cx="199.25" cy="199.25" r="6" fill="currentColor" className="text-gold" />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
          <span role="timer" className="text-5xl font-semibold leading-none tracking-tighter tabular-nums sm:text-7xl">{time}</span>
          <span role="status" className="text-sm text-white/75">{status}</span>
        </div>
      </div>

      <div className="mx-auto mb-4 flex justify-center" aria-hidden="true" style={{ minHeight: 120 }}>
        <MascotSlot state={mascotState} size={mascotSize} />
      </div>

      <div className="mx-auto flex w-full max-w-xs items-center gap-3">
        <button onClick={onReset} className="grid min-h-12 min-w-12 place-items-center rounded-xl border border-white/15 bg-navy-medium text-white/75 hover:text-gold" aria-label="Reset timer">
          <RotateCcw size={19} aria-hidden="true" />
        </button>
        <button onClick={isActive ? onPause : onStart} className="gold-button flex-1">
          {isActive ? <Pause size={17} fill="currentColor" aria-hidden="true" /> : <Play size={17} fill="currentColor" aria-hidden="true" />}
          {action}
        </button>
      </div>

      {hasSession && timeLeft < TOTAL_SECONDS && (
        <button onClick={onFinish} className="mt-2 min-h-11 rounded-lg px-3 text-sm font-medium text-white/75 hover:text-white">
          Finish session early
        </button>
      )}
      {saveFailed && <p role="alert" className="mt-4 text-sm text-amber-300">This device could not save progress. Keep this page open until you finish.</p>}
      <p className="mt-4 text-sm text-white/65">{streak} full focus {streak === 1 ? 'block' : 'blocks'} completed</p>
    </section>
  );
};
