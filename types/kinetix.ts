
export enum Goal { 
  LOSE_FAT = 'Bajar Grasa', 
  GAIN_MUSCLE = 'Subir Músculo', 
  PERFORMANCE = 'Rendimiento' 
}

export enum UserLevel { 
  BEGINNER = 'Principiante', 
  INTERMEDIATE = 'Intermedio', 
  ADVANCED = 'Avanzado' 
}

export type UserRole = 'coach' | 'client' | 'admin' | 'owner';

export type TrainingMethod = 
  | 'standard' 
  | 'biserie' 
  | 'triserie'
  | 'giant_set'
  | 'ahap' 
  | 'dropset' 
  | 'tabata' 
  | 'emom' 
  | 'superset'
  | 'restpause'
  | 'topset_backoff'
  | 'clusters';

export type SetType =
  | 'straight'
  | 'top_set'
  | 'back_off'
  | 'warmup'
  | 'amrap'
  | 'rest_pause'
  | 'drop_set'
  | 'eccentric'
  | 'concentric'
  | 'isometric'
  | 'custom';

export interface Exercise {
  id: string;
  name: string;
  muscleGroup: string;
  videoUrl: string;
  technique: string;
  commonErrors: string[];
}

export interface PRRecord {
  id?: string;
  exerciseId: string;
  exerciseName: string;
  weight: number;
  reps: number;
  estimated1RM: number; // Formula Epley: weight * (1 + reps / 30)
  date: string;
}

export interface User {
  id: string; 
  name: string; 
  username?: string;
  email: string; 
  phone?: string;
  goal: Goal; 
  level: UserLevel; 
  role: UserRole;
  daysPerWeek: number; 
  equipment: string[]; 
  injuries?: string; 
  streak: number;
  createdAt: string; 
  isActive?: boolean; 
  isUnlimited?: boolean; // Perfiles sin corte (Familia, Amigos, VIP, Coaches)
  accessTier?: 'regular' | 'personalizado' | 'vacaciones' | 'vip_sin_corte' | 'coach' | 'owner';
  coachId?: string;
  lastPrDate?: string;
  complianceRate?: number; 
  lastWorkoutDate?: string;
  emergencyWorkoutId?: string; 
  cycleEndDate?: string;
  password?: string;
  age?: number;
  weight?: number;
  medicalConditions?: string;
  coachNote?: string;
  prHistory?: PRRecord[];
  preferredUnit?: 'kg' | 'lbs';
}

export interface CalendarEvent {
  id: string;
  type: 'workout' | 'rest' | 'event';
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  coachId: string;
  athleteIds: string[];
  workoutTemplateId?: string;
  location?: string; 
  venueSessionId?: string; 
}

export interface SessionFeedback {
    rpe: number; // 1-10 (Rate of Perceived Exertion)
    fatigue: number; // 1-5
    notes: string;
}

export interface WorkoutLog {
  exerciseId: string;
  setIndex: number;
  weight: number;
  reps: number;
  timestamp: string; 
  isPR: boolean;
  executionMode?: 'Venue' | 'Remote' | 'Emergency_Home'; 
  feedback?: SessionFeedback;
  athleteId?: string;
  workoutId?: string;
  workoutName?: string;
  notes?: string;
}

export interface BodyMetric {
    date: string; 
    weight: number;
    bodyFat?: number;
    chest?: number;
    waist?: number;
    arm?: number;
    thigh?: number;
    notes?: string;
}

export interface IntervalItem {
  exerciseId: string;
  name: string;
  targetReps?: string; 
  targetLoad?: string; 
  videoUrl?: string;
}

export interface TabataConfig {
  workTimeSec: number; 
  restTimeSec: number; 
  rounds: number; 
  sequence?: IntervalItem[]; 
}

export interface EmomConfig {
  durationMin: number; 
  sequence?: IntervalItem[]; 
}

export interface DropSetNode {
  weight: string; 
  reps: string; 
}

export interface ProgressionRule {
    type: 'weight' | 'reps';
    increment: number;
}

export type LoadUnit = 'kg' | 'lbs' | 'placas';

export interface WarmupItem {
  name: string;
  duration?: string;
  notes?: string;
  videoUrl?: string;
}

export interface WarmupConfig {
  enabled?: boolean;
  mode?: string;
  durationMin?: number;
  notes?: string;
  videoUrl?: string;
  items?: WarmupItem[];
}

export interface WorkoutExercise {
  exerciseId: string; 
  name: string; 
  targetSets: number; 
  targetReps: string;
  targetLoad?: string; 
  loadUnit?: LoadUnit; // Unidad por bloque: kg (default), lbs o placas
  targetRest?: number; 
  targetRir?: string; // Reps In Reserve (ej: "2", "2, 1, 0")
  targetRpe?: string; // Rating of Perceived Exertion (ej: "8", "@8.5")
  tempo?: string; // Cadencia excéntrico-isometría-concéntrico (ej: "3-0-1-0")
  intensityPercent?: string; // % 1RM objetivo (ej: "75%", "80%")
  setType?: SetType; // Tipo fisiológico de serie
  customSetType?: string; // Nombre editable por el coach cuando setType === 'custom'
  coachCue?: string; 
  technicalCues?: string;
  videoUrl?: string;
  isUnavailable?: boolean;
  method?: TrainingMethod;
  progression?: ProgressionRule;
  pair?: { 
    exerciseId: string; 
    name: string; 
    targetReps: string; 
    targetLoad?: string; 
    loadUnit?: LoadUnit;
    videoUrl?: string;
  };
  supersetChain?: { 
    exerciseId: string; 
    name: string; 
    targetReps: string; 
    targetLoad?: string;
    loadUnit?: LoadUnit;
    videoUrl?: string;
  }[];
  ahapConfig?: { 
    notes?: string;
  };
  tabataConfig?: TabataConfig; 
  emomConfig?: EmomConfig;
  dropsetConfig?: {
    drops: DropSetNode[];
    strategy?: 'fixed' | 'progressive'; 
  };
  _tplTags?: string[];
  _tplDuration?: number;
  _tplWarmup?: WarmupConfig;
  _tplCooldown?: WarmupConfig;
}

export interface Workout {
  id: string; 
  name: string; 
  publicTitle?: string; 
  category?: 'general' | 'travel' | 'personalizado'; 
  day: number; 
  exercises: WorkoutExercise[];
  isCompleted?: boolean; 
  scheduledDate?: string;
  isTemplate?: boolean; 
  assignedTo?: string; 
  location?: string; 
  tags?: string[];
  estimatedDurationMin?: number;
  warmup?: WarmupConfig;
  cooldown?: WarmupConfig;
}

export interface ProgressState {
  currentExerciseIndex: number;
  completedSets: number;
  isPairTurn: boolean; 
  subIndex: number; 
  performanceData: { [exerciseId: string]: { weights: number[]; reps: number[] } };
  workoutLogs: WorkoutLog[]; 
  emomCurrentMin: number;
  tabataCurrentRound: number;
  tabataCurrentSet: number;
  sessionFeedback?: SessionFeedback;
}
