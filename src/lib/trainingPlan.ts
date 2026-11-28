export interface TrainingPhase {
  week: number;
  phase: number;
  title: string;
  subtitle: string;
  description: string;
  mission: string;
}

export const TRAINING_PLAN: TrainingPhase[] = [
  {
    week: 1,
    phase: 1,
    title: 'The Foundation',
    subtitle: 'Building Your Focus Baseline',
    description: 'Understand your starting point by completing focus blocks and noticing what interrupts them.',
    mission: 'Complete three focus blocks this week. Use Weekly Review to record your biggest distraction and your 30-day goal.'
  },
  {
    week: 2,
    phase: 2,
    title: 'Distraction Defense',
    subtitle: 'Architecting Your Environment',
    description: 'Now we build your fortress. This week focuses on proactively designing your physical and digital environments to eliminate friction and minimize distraction triggers.',
    mission: 'Remove or relocate three common distractions before your next focus session.'
  },
  {
    week: 3,
    phase: 3,
    title: 'The Time Block',
    subtitle: 'Mastering Your Calendar',
    description: 'Take control of your time by planning with intention. This week is dedicated to mastering the art of time-blocking to protect your deep work sessions.',
    mission: 'Use Planner to schedule one focus block on each workday this week.'
  },
  {
    week: 4,
    phase: 4,
    title: 'Boundary Building',
    subtitle: 'Protecting Your Focus',
    description: 'Focus is not just about what you do, but what you don\'t do. This week, you will practice setting and enforcing boundaries to protect your time and energy.',
    mission: 'Use three different scripts from the Boundary Vault to decline a meeting, delegate a task, or protect a scheduled Focus Block.'
  },
  {
    week: 5,
    phase: 5,
    title: 'Energy Management',
    subtitle: 'Fueling Your Deep Work',
    description: 'Sustained focus requires managing your energy, not just your time. This week focuses on productive downtime, strategic breaks, and aligning your work with your natural energy cycles.',
    mission: 'Schedule and take a "Productive Downtime" break of at least 30 minutes every day this week, completely disconnected from work.'
  },
  {
    week: 6,
    phase: 6,
    title: 'The Focus Ritual',
    subtitle: 'Automating Your Performance',
    description: 'Make focus a habit by choosing one priority before work and reflecting at the end of the day.',
    mission: 'Complete Morning Lock-In and a Quick Review on five days this week.'
  },
];
