import React from 'react';
import { Pause, Play, RotateCcw, Flame } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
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
  const progress = 1 - timeLeft / TOTAL_SECONDS;
  const reduceMotion = useReducedMotion();

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const statusLabel = isActive ? 'Deep Work' : !hasSession ? 'Ready' : 'Paused';
  const mascotState = !hasSession ? 'idle' : isActive ? 'focus' : 'paused';
  const mascotSize = !hasSession ? 96 : isActive ? 140 : 120;

  return (
    <div className="flex flex-col items-center justify-center min-h-[70vh] space-y-10 py-8 text-center">
      <div className="space-y-3">
        <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-gold/70">Focus Session</p>
        <h2 className="text-3xl font-bold text-white break-words max-w-full">{mission || "Set today's mission first"}</h2>
        <p className="text-sm text-white/40">One 25-minute block. Your timer keeps time when you leave this screen.</p>
      </div>

      <div className="relative w-full max-w-72 aspect-square flex items-center justify-center">
        <svg viewBox="0 0 288 288" className="w-full h-full -rotate-90" aria-hidden="true">
          <circle
            cx="144"
            cy="144"
            r="130"
            fill="none"
            stroke="rgba(255,255,255,0.05)"
            strokeWidth="4"
          />
          <motion.circle
            cx="144"
            cy="144"
            r="130"
            fill="none"
            stroke="#EAB308"
            strokeWidth="4"
            strokeDasharray={2 * Math.PI * 130}
            animate={{ strokeDashoffset: 2 * Math.PI * 130 * (1 - progress) }}
            transition={reduceMotion ? { duration: 0 } : { duration: 1, ease: 'linear' }}
            strokeLinecap="round"
            className="drop-shadow-[0_0_10px_rgba(234,179,8,0.5)]"
          />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <motion.span
            key={reduceMotion ? 'clock' : timeLeft}
            initial={reduceMotion ? false : { opacity: 0.8 }}
            animate={{ opacity: 1 }}
            transition={reduceMotion ? { duration: 0 } : undefined}
            className="text-7xl font-bold tracking-tighter text-white"
          >
            {formatTime(timeLeft)}
          </motion.span>
          <span className="text-[10px] font-bold text-gold uppercase tracking-[0.3em] mt-4">
            {statusLabel}
          </span>
        </div>
      </div>

      <div className="w-[140px] h-[140px] flex items-center justify-center" aria-hidden>
        <MascotSlot state={mascotState} size={mascotSize} />
      </div>

      <div className="flex items-center gap-5">
        <button
          onClick={onReset}
          className="w-12 h-12 rounded-full bg-navy-medium border border-white/5 text-white/40 flex items-center justify-center hover:text-gold transition-all shadow-sm"
          aria-label="Reset timer"
        >
          <RotateCcw size={20} />
        </button>

        <button
          onClick={isActive ? onPause : onStart}
          className="w-20 h-20 rounded-full bg-gold text-navy-dark flex items-center justify-center hover:scale-105 transition-all motion-reduce:hover:scale-100 motion-reduce:transition-none shadow-xl"
          aria-label={isActive ? 'Pause timer' : hasSession ? 'Resume timer' : 'Start timer'}
        >
          {isActive ? <Pause size={32} fill="currentColor" /> : <Play size={32} fill="currentColor" className="ml-1" />}
        </button>

        <div className="w-12 h-12 flex flex-col items-center justify-center" title="Completed focus blocks">
          <Flame
            size={20}
            className={streak > 0 ? 'text-gold' : 'text-white/10'}
            fill={streak > 0 ? 'currentColor' : 'none'}
          />
          <span className="text-[8px] font-bold text-white/20 uppercase tracking-tighter mt-1">{streak || 0}</span>
        </div>
      </div>

      {hasSession && timeLeft < TOTAL_SECONDS && (
        <button onClick={onFinish} className="rounded-xl border border-white/20 px-5 py-3 text-sm text-white/80 hover:border-gold">
          Finish session early
        </button>
      )}
      {saveFailed && <p role="alert" className="text-sm text-amber-300">This device could not save progress. Keep this page open until you finish.</p>}
      <div className="text-xs text-white/30 uppercase tracking-[0.25em]">{DEFAULT_MINUTES}-minute session</div>
    </div>
  );
};
