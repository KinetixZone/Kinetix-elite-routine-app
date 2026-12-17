
import { User, Workout, WorkoutLog, Exercise, BodyMetric, Goal, UserLevel, WorkoutExercise, PRRecord, CalendarEvent, SessionFeedback } from '../types/kinetix';
import { EXERCISES_DB } from '../constants/exercises';
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient';

const KEYS = {
  USER: 'kinetix_user',
  WORKOUT_TEMPLATES: 'kinetix_templates', 
  CURRENT_WORKOUT: 'kinetix_current_active',
  CALENDAR: 'kinetix_calendar',
  SETTINGS: 'kinetix_settings',
  PRS: 'kinetix_personal_records',
  LOG_HISTORY: 'kinetix_workout_history',
  CUSTOM_WORKOUTS: 'kinetix_custom_workouts',
  COMPLETED_SESSIONS: 'kinetix_completed_sessions_ids',
  EXERCISE_LIBRARY: 'kinetix_exercise_library_v3',
  ATHLETES_DB: 'kinetix_athletes_db',
  STAFF_DB: 'kinetix_staff_db',
  BODY_METRICS: 'kinetix_body_metrics',
  AI_PROMPT_HISTORY: 'kinetix_ai_prompts',
  AI_BLUEPRINTS: 'kinetix_ai_blueprints',
  SYSTEM_CONFIG: 'kinetix_system_config',
  BRANDING: 'kinetix_branding',
  DELETED_EXERCISES: 'kinetix_deleted_exercises',
  SECURITY_AUDIT: 'kinetix_security_audit_v1',
  DEVICE_ID: 'kinetix_device_id_v1'
};

const SYS_BRANDING_ROW_ID = '__kinetix_sys_branding__';
const SYS_EXERCISES_ROW_ID = '__kinetix_sys_exercises__';
const SYS_AUDIT_ROW_PREFIX = '__kinetix_audit_';
const isSystemTemplateRow = (id?: string): boolean => !!id && id.startsWith('__kinetix_');

export const LEGACY_EXERCISE_ID_MAP: Record<string, string> = {
  'ch-1': 'ch-01',
  'ch-2': 'ch-02',
  'ch-3': 'ch-03',
  'ch-5': 'ch-06',
  'ch-6': 'ch-06',
  'bk-1': 'bk-01',
  'bk-2': 'bk-04',
  'bk-3': 'bk-12',
  'bk-5': 'bk-13',
  'sh-1': 'sh-01',
  'sh-2': 'sh-03',
  'sh-3': 'sh-06',
  'arm-1': 'bi-01',
  'arm-2': 'tri-01',
  'arm-4': 'tri-03',
  'leg-1': 'qd-01',
  'leg-3': 'gl-05',
  'leg-7': 'hm-01',
  'leg-8': 'hm-04',
  'gl-1': 'gl-01',
  'hal-1': 'hal-01',
  'hal-3': 'fn-17',
  'fun-1': 'fn-01',
  'fun-2': 'fn-06',
  'ex-1': 'ch-01'
};

const LEGACY_EXERCISE_NAME_MAP: Record<string, string> = {
  'press horizontal': 'ch-01',
  'press de banca': 'ch-01',
  'crossover polea': 'ch-06',
  'crossover en polea': 'ch-06',
  'cruce en poleas': 'ch-06',
  'press inclinado': 'ch-02',
  'peck fly': 'ch-03',
  'remo supino': 'bk-01',
  'jalon abierto': 'bk-04',
  'dominadas': 'bk-12',
  'remo unilateral': 'bk-13',
  'press militar': 'sh-01',
  'elevacion lateral': 'sh-03',
  'face pull': 'sh-06',
  'curl predicador': 'bi-01',
  'extension cuerda': 'tri-01',
  'fondos (dips)': 'tri-03',
  'fondos': 'tri-03',
  'sentadilla (squat)': 'qd-01',
  'sentadilla bulgara': 'gl-05',
  'peso muerto rumano': 'hm-01',
  'curl femoral acostado': 'hm-04',
  'hip thrust': 'gl-01',
  'thruster': 'fn-17',
  'burpees': 'fn-01',
  'battle rope slams': 'fn-06'
};

// IDs de YouTube duplicados que estaban asignados erróneamente por defecto en ejercicios secundarios
const LEGACY_DUPLICATED_VIDEO_IDS: Record<string, string> = {
  'tri-03': 'GOPjlaRVxcU',
  'fn-07': 'mw6iqu9K8DY',
  'fn-08': 'yTDROg8zZsU',
  'fn-09': 'ROAhRv5x-Ow',
  'fn-10': 'mw6iqu9K8DY',
  'fn-11': 'cd2A4tYBLDs',
  'fn-12': 'ROAhRv5x-Ow',
  'fn-13': 'lJoKi3-XYuw',
  'fn-14': 'J9QSqLq4L6U',
  'fn-15': 'EkK3oVBA__Q',
  'fn-16': '1ItKDquJcEU',
  'ch-10': 'g8oG_jaAxvs',
  'ch-11': 'TNmeGZp9ols',
  'ch-12': 'QEW6RO0O-ak',
  'bk-10': 'sOij1orUmbk',
  'bk-11': 'Ks3yr_wl8WU',
  'sh-09': 'vwfaFckD1JI',
  'sh-10': '0ph4dQ4GOI4',
  'bi-06': 'XynAms-XSqs',
  'tr-07': 'tU8nos4EoDQ',
  'qd-11': 'CZrG20G5B1g',
  'qd-12': 'ODjwvOitOo0',
  'hm-09': '9z6AYqXkBbY',
  'gl-07': 'OK-PC9PVQWQ',
  'iso-04': '3AM7L2k7BEw',
  'iso-05': 'Hx99A39dEMU',
  'fn-19': '2DxpsLjRwZI',
  'fn-20': 'ROAhRv5x-Ow',
  'fn-21': 'EkK3oVBA__Q',
  'fn-22': 'Omk6XKk-BZg',
  'fn-23': '4o8scFhoDdE',
  'fn-24': 'Omk6XKk-BZg',
  'fn-25': 'FM7sTCeyOrk',
  'qd-13': 'HkT-b8oVoF4',
  'hm-10': '9z6AYqXkBbY',
  'gl-08': 'OK-PC9PVQWQ',
  'bk-14': '4o8scFhoDdE',
  'bk-15': 'sOij1orUmbk',
  'ch-13': 'g8oG_jaAxvs',
  'sh-11': 'nO-JNf2b3s8',
  'bi-07': 'ShWdDYEfgoU',
  'tri-08': 'JVc1KAB_HLY',
  'ab-11': 'lJoKi3-XYuw',
  'ab-12': '3AM7L2k7BEw',
  'flx-01': 'nO-JNf2b3s8',
  'flx-02': 'mw6iqu9K8DY',
  'flx-03': 'J9QSqLq4L6U',
  'flx-04': 'lJoKi3-XYuw',
  'flx-05': '3AM7L2k7BEw',
  'flx-06': 'Hx99A39dEMU',
  'flx-07': 'yTDROg8zZsU',
  'flx-08': 'cd2A4tYBLDs',
  'flx-09': 'g8oG_jaAxvs',
  'flx-10': 'ShWdDYEfgoU',
  'hal-03': 'J2YH8S6-Pss',
  'hal-04': 'J2YH8S6-Pss',
  'hal-05': 'J2YH8S6-Pss',
  'hal-06': 'Ms2RPgtPxl0',
  'hal-07': 'Ms2RPgtPxl0',
  'hal-08': 'J2YH8S6-Pss',
  'hal-09': 'J2YH8S6-Pss',
  'hal-10': 'J2YH8S6-Pss'
};

export interface AiBlueprint {
    id: string;
    title: string;
    prompt: string;
    tags: string[];
    dateCreated: string;
}

export interface BrandingConfig {
    logoUrl?: string;
    primaryColor?: string;
    secondaryColor?: string;
    brandName?: string;
    payPortalUrl?: string;
    bankName?: string;
    bankHolder?: string;
    bankClabe?: string;
    bankAccount?: string;
    bankConceptNote?: string;
    whatsappReceipts?: string;
    customMasterKey?: string;
}

export interface MuscleStatus {
  zone: string;
  status: 'fatigued' | 'recovering' | 'optimal';
  level: number;
}

export interface AthleteIntegritySummary {
  athleteId: string;
  orphanLogsCount: number;
  orphanRoutinesCount: number;
  emptyRoutinesCount: number;
  repairableCount: number;
  totalIssues: number;
  details: string[];
}

export interface AthleteOpenEntry {
  workoutId: string;
  workoutName: string;
  openedAt: string;
  dateIso: string;
  deviceId: string;
  deviceLabel: string;
  completed: boolean;
  completedAt?: string;
}

export interface SecurityAlertEntry {
  at: string;
  type: 'multi_device' | 'capture_attempt' | 'copy_shortcut';
  message: string;
  workoutId?: string;
  workoutName?: string;
  deviceLabel?: string;
}

export interface AthleteFeelingEntry {
  at: string;
  dateIso: string;
  workoutName: string;
  rpe: number;
  fatigue: number;
  notes?: string;
}

export interface AthleteSecurityAudit {
  athleteId: string;
  athleteName: string;
  activeDeviceId: string;
  activeDeviceLabel: string;
  activeSessionToken?: string;
  activeLockAt?: string;
  lastOpenedAt: string;
  lastWorkoutId: string;
  lastWorkoutName: string;
  lastSessionCompleted: boolean;
  recentOpens: AthleteOpenEntry[];
  recentAlerts: SecurityAlertEntry[];
  recentFeedbacks?: AthleteFeelingEntry[];
  totalMultiDeviceAlerts: number;
  totalCaptureAlerts: number;
  lastAlertAt?: string;
  lastAlertMessage?: string;
}

export interface AthleteInsight {
  athleteId?: string;
  athleteName: string;
  message: string;
  status: 'critical' | 'warning' | 'normal';
  compliance: number;
  lastRpe?: number;
  lastWorkoutDate?: string;
}

export interface IntegrityFinding {
  id: string;
  source: 'localStorage' | 'Supabase';
  category: 'trash_session' | 'orphan_exercise' | 'orphan_calendar' | 'stale_30d';
  label: string;
  detail: string;
  date?: string;
}

export interface IntegrityScanReport {
  scannedAt: string;
  cutoff30d: string;
  cloudChecked: boolean;
  localStats: {
    templatesCount: number;
    logsCount: number;
    calendarCount: number;
    exercisesCount: number;
    usedKB: number;
  };
  cloudStats?: {
    templatesCount: number;
    logsCount: number;
    calendarCount: number;
    athletesCount: number;
  };
  trashSessionsCount: number;
  orphanExercisesCount: number;
  unavailableExercisesCount: number;
  orphanCalendarCount: number;
  stale30dCount: number;
  findings: IntegrityFinding[];
  cleanableTemplateIds: string[];
  cleanableCalendarIds: string[];
  cleanableCloudLogIds: string[];
  cleanableLocalKeys: string[];
  repairableTemplates: Workout[];
  repairableCloudLogs: Array<{ id: string; exercise_id: string }>;
  repairableCount: number;
  autoRepairedOnScan?: number;
}

export interface IntegrityCleanResult {
  removedTemplates: number;
  removedCalendarEvents: number;
  removedCloudLogs: number;
  removedLocalLogs: number;
  removedLocalKeys: number;
  repairedTemplates: number;
  repairedCloudLogs: number;
  repairedLocalLogs: number;
  markedUnavailable?: number;
  cloudSynced: boolean;
}

export interface AutoRepairResult {
  repairedLocalTemplates: number;
  repairedCloudTemplates: number;
  repairedLocalLogs: number;
  repairedCloudLogs: number;
  markedUnavailable: number;
  totalRepaired: number;
  cloudSynced: boolean;
}

import { PRESET_WORKOUT_TEMPLATES } from '../constants/presetWorkouts';

export const generateUsernameFromName = (name: string): string => {
  const clean = (name || 'atleta')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .join('.');
  return clean || `atleta.${Math.floor(100 + Math.random() * 900)}`;
};

const DEFAULT_ATHLETES: User[] = [
  {
    id: 'ath-1',
    name: 'Carlos Rodríguez',
    username: 'carlos',
    email: 'carlos@kinetix.com',
    password: 'kinetix.atleta',
    role: 'client',
    accessTier: 'regular',
    isUnlimited: false,
    goal: Goal.PERFORMANCE,
    level: UserLevel.ADVANCED,
    daysPerWeek: 4,
    equipment: ['Barra', 'Mancuernas', 'Poleas', 'Banca'],
    streak: 12,
    createdAt: new Date(Date.now() - 30 * 86400000).toISOString(),
    isActive: true,
    cycleEndDate: new Date(Date.now() + 60 * 86400000).toISOString().split('T')[0],
    age: 27,
    weight: 78,
    medicalConditions: 'Kinetix Presencial'
  },
  {
    id: 'ath-2',
    name: 'Ana García (Personalizada Jorge)',
    username: 'ana',
    email: 'ana@kinetix.com',
    password: 'kinetix.atleta',
    role: 'client',
    accessTier: 'personalizado',
    isUnlimited: false,
    goal: Goal.GAIN_MUSCLE,
    level: UserLevel.INTERMEDIATE,
    daysPerWeek: 4,
    equipment: ['Barra', 'Mancuernas', 'Poleas'],
    streak: 8,
    createdAt: new Date(Date.now() - 15 * 86400000).toISOString(),
    isActive: true,
    cycleEndDate: new Date(Date.now() + 45 * 86400000).toISOString().split('T')[0],
    age: 24,
    weight: 62,
    medicalConditions: 'Personalizado Jorge Gonzalez'
  },
  {
    id: 'ath-3',
    name: 'Diego Morales (Modo Vacaciones / Hotel)',
    username: 'diego',
    email: 'diego@kinetix.com',
    password: 'kinetix.atleta',
    role: 'client',
    accessTier: 'vacaciones',
    isUnlimited: false,
    goal: Goal.PERFORMANCE,
    level: UserLevel.INTERMEDIATE,
    daysPerWeek: 3,
    equipment: ['Hotel Gym', 'Mancuernas'],
    streak: 5,
    createdAt: new Date(Date.now() - 40 * 86400000).toISOString(),
    isActive: true,
    cycleEndDate: new Date(Date.now() + 20 * 86400000).toISOString().split('T')[0],
    age: 31,
    weight: 81,
    medicalConditions: 'Remoto / Vacaciones'
  }
];

export const DEFAULT_OWNERS: User[] = [
  {
    id: 'owner-leslie',
    name: 'Leslie Barrera (Coach & Dueña)',
    username: 'leslie',
    email: 'leslie23tr@gmail.com',
    password: 'kinetix.leslie',
    role: 'owner',
    accessTier: 'owner',
    isUnlimited: true,
    goal: Goal.PERFORMANCE,
    level: UserLevel.ADVANCED,
    daysPerWeek: 7,
    equipment: ['Full Gym'],
    streak: 100,
    createdAt: new Date(Date.now() - 180 * 86400000).toISOString(),
    isActive: true,
    medicalConditions: 'Dueña & Coach Kinetix'
  },
  {
    id: 'owner-jorge',
    name: 'Jorge González (Head Coach & Dueño)',
    username: 'jorge',
    email: 'jorge02gonzalez@outlook.com',
    password: 'kinetix.jorge',
    role: 'owner',
    accessTier: 'owner',
    isUnlimited: true,
    goal: Goal.PERFORMANCE,
    level: UserLevel.ADVANCED,
    daysPerWeek: 7,
    equipment: ['Full Gym'],
    streak: 100,
    createdAt: new Date(Date.now() - 180 * 86400000).toISOString(),
    isActive: true,
    medicalConditions: 'Head Coach & Dueño Kinetix'
  }
];

class StorageService {
  getBranding(): BrandingConfig {
      const defaultBranding: BrandingConfig = {
          logoUrl: '/assets/aistudio/1759185151992_02f8a860.jpg',
          primaryColor: '#FF2A2A',
          secondaryColor: '#00F0FF',
          brandName: 'KINETIX FUNCTIONAL ZONE',
          payPortalUrl: 'https://kinetix-progress.vercel.app/',
          bankName: '',
          bankHolder: 'Leslie Barrera / Kinetix Functional Zone',
          bankClabe: '',
          bankAccount: '',
          bankConceptNote: 'Nombre Completo + Mensualidad Kinetix',
          whatsappReceipts: '525627303189'
      };
      try {
          const data = localStorage.getItem(KEYS.BRANDING);
          if (!data) return defaultBranding;
          const parsed = JSON.parse(data);
          return {
              ...defaultBranding,
              ...parsed,
              logoUrl: parsed.logoUrl || defaultBranding.logoUrl,
              payPortalUrl: defaultBranding.payPortalUrl
          };
      } catch (e) { return defaultBranding; }
  }

  async saveBranding(config: BrandingConfig): Promise<void> {
      localStorage.setItem(KEYS.BRANDING, JSON.stringify(config));
      if (isSupabaseConfigured) {
        try {
          await supabase.from('kinetix_templates').upsert({
            id: '__kinetix_sys_branding__',
            name: 'Kinetix Branding Config',
            publicTitle: config.brandName || 'KINETIX FUNCTIONAL ZONE',
            category: 'system_config',
            day: 0,
            exercises: [config] as any,
            isCompleted: true,
            scheduledDate: null,
            isTemplate: false,
            assignedTo: '__system__',
            location: 'system'
          });
        } catch {}
      }
  }

  async syncBrandingFromCloud(): Promise<BrandingConfig> {
      const local = this.getBranding();
      if (!isSupabaseConfigured) return local;
      try {
        const { data, error } = await supabase
          .from('kinetix_templates')
          .select('exercises')
          .eq('id', '__kinetix_sys_branding__')
          .maybeSingle();
        if (!error && data && Array.isArray((data as any).exercises) && (data as any).exercises[0]) {
          const cloudCfg = (data as any).exercises[0] as BrandingConfig;
          const merged = { ...local, ...cloudCfg };
          localStorage.setItem(KEYS.BRANDING, JSON.stringify(merged));
          return merged;
        }
      } catch {}
      return local;
  }

  private cachedServerDate: { date: string; fetchedAt: number } | null = null;
  private readonly TEMPLATES_META_KEY = 'kinetix_templates_meta_v1';
  private readonly PENDING_LOGS_KEY = 'kinetix_pending_logs_v1';
  private readonly PENDING_TPLS_KEY = 'kinetix_pending_tpls_v1';
  private readonly PENDING_DEL_TPLS_KEY = 'kinetix_pending_del_tpls_v1';
  private readonly TEMPLATES_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas
  private readonly BACKGROUND_REVALIDATE_COOLDOWN_MS = 2_000;
  private templatesInflight = new Map<string, Promise<Workout[]>>();
  private lastBgRevalidateAt = new Map<string, number>();
  private flushInflight: Promise<void> | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        void this.flushPendingCloudSync();
      });
      if (navigator.onLine) {
        setTimeout(() => { void this.flushPendingCloudSync(); }, 1500);
      }
    }
  }

  private queuePendingLogs(rows: any[]) {
    if (!rows.length) return;
    try {
      const prev: any[] = JSON.parse(localStorage.getItem(this.PENDING_LOGS_KEY) || '[]');
      const sig = (r: any) => `${r.athlete_id || ''}|${r.exercise_id}|${r.timestamp}|${r.weight}|${r.reps}`;
      const seen = new Set(prev.map(sig));
      const merged = [...prev];
      rows.forEach(r => { if (!seen.has(sig(r))) { seen.add(sig(r)); merged.push(r); } });
      localStorage.setItem(this.PENDING_LOGS_KEY, JSON.stringify(merged.slice(-250)));
    } catch {}
  }

  private getPendingTemplates(): Workout[] {
    try {
      const raw = JSON.parse(localStorage.getItem(this.PENDING_TPLS_KEY) || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  }

  private getPendingDeleteTemplateIds(): string[] {
    try {
      const raw = JSON.parse(localStorage.getItem(this.PENDING_DEL_TPLS_KEY) || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  }

  private queuePendingDeleteTemplate(id: string) {
    try {
      const next = Array.from(new Set([...this.getPendingDeleteTemplateIds(), id])).slice(-100);
      localStorage.setItem(this.PENDING_DEL_TPLS_KEY, JSON.stringify(next));
      this.dequeuePendingTemplate(id);
    } catch {}
  }

  private dequeuePendingDeleteTemplate(id: string) {
    try {
      const prev = this.getPendingDeleteTemplateIds();
      if (!prev.length) return;
      const next = prev.filter(x => x !== id);
      if (next.length === 0) localStorage.removeItem(this.PENDING_DEL_TPLS_KEY);
      else localStorage.setItem(this.PENDING_DEL_TPLS_KEY, JSON.stringify(next));
    } catch {}
  }

  private queuePendingTemplate(tpl: Workout) {
    try {
      this.dequeuePendingDeleteTemplate(tpl.id);
      const prev: Workout[] = this.getPendingTemplates();
      const next = [...prev.filter(t => t.id !== tpl.id), tpl].slice(-50);
      localStorage.setItem(this.PENDING_TPLS_KEY, JSON.stringify(next));
    } catch {}
  }

  private dequeuePendingTemplate(id: string) {
    try {
      const prev: Workout[] = this.getPendingTemplates();
      if (!prev.length) return;
      const next = prev.filter(t => t.id !== id);
      if (next.length === 0) localStorage.removeItem(this.PENDING_TPLS_KEY);
      else localStorage.setItem(this.PENDING_TPLS_KEY, JSON.stringify(next));
    } catch {}
  }

  async flushPendingCloudSync(): Promise<void> {
    if (!isSupabaseConfigured || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
    if (this.flushInflight) return this.flushInflight;

    this.flushInflight = (async () => {
      try {
        const pendingDelIds = this.getPendingDeleteTemplateIds();
        if (pendingDelIds.length > 0) {
          const { error } = await supabase.from('kinetix_templates').delete().in('id', pendingDelIds);
          if (!error) localStorage.removeItem(this.PENDING_DEL_TPLS_KEY);
        }
      } catch {}

      try {
        const pendingTpls = this.getPendingTemplates();
        if (pendingTpls.length > 0) {
          const remainingTpls: Workout[] = [];
          for (const tpl of pendingTpls) {
            const res = await this.upsertTemplateCloudPayload(tpl);
            if (!res.synced) remainingTpls.push(tpl);
          }
          if (remainingTpls.length === 0) localStorage.removeItem(this.PENDING_TPLS_KEY);
          else localStorage.setItem(this.PENDING_TPLS_KEY, JSON.stringify(remainingTpls));
        }
      } catch {}

      try {
        const rawLogs = localStorage.getItem(this.PENDING_LOGS_KEY);
        if (rawLogs) {
          const pendingLogs: any[] = JSON.parse(rawLogs);
          if (Array.isArray(pendingLogs) && pendingLogs.length > 0) {
            const { error } = await supabase.from('workout_logs').insert(pendingLogs);
            if (!error) {
              localStorage.removeItem(this.PENDING_LOGS_KEY);
            } else {
              const basicRows = pendingLogs.map(({ notes: _n, ...rest }) => rest);
              const { error: err2 } = await supabase.from('workout_logs').insert(basicRows);
              if (!err2) localStorage.removeItem(this.PENDING_LOGS_KEY);
            }
          }
        }
      } catch {}
    })().finally(() => {
      this.flushInflight = null;
    });

    return this.flushInflight;
  }

  getSystemConfig() {
      try {
          const data = localStorage.getItem(KEYS.SYSTEM_CONFIG);
          return data ? JSON.parse(data) : { enableAI: false, enableCloud: true };
      } catch {
          return { enableAI: false, enableCloud: true };
      }
  }

  saveUser(user: User) { localStorage.setItem(KEYS.USER, JSON.stringify(user)); }
  getUser(): User | null {
    try {
      const data = localStorage.getItem(KEYS.USER);
      return data ? JSON.parse(data) : null;
    } catch {
      return null;
    }
  }
  logout() {
    localStorage.removeItem(KEYS.USER);
    localStorage.removeItem(this.TEMPLATES_META_KEY);
    localStorage.removeItem(KEYS.CALENDAR);
  }

  getAthletes(): User[] {
    const data = localStorage.getItem(KEYS.ATHLETES_DB);
    if (!data) {
      localStorage.setItem(KEYS.ATHLETES_DB, JSON.stringify(DEFAULT_ATHLETES));
      return DEFAULT_ATHLETES;
    }
    try {
      const parsed = JSON.parse(data);
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_ATHLETES;
    } catch (e) {
      return DEFAULT_ATHLETES;
    }
  }

  saveAthletes(athletes: User[]) {
    localStorage.setItem(KEYS.ATHLETES_DB, JSON.stringify(athletes));
  }

  private mapRowToUser(row: any): User {
    return {
      id: row.id,
      name: row.name,
      username: row.username || generateUsernameFromName(row.name),
      email: row.email || `${row.username || row.id}@kinetix.local`,
      phone: row.phone || '',
      password: row.password || 'kinetix.atleta',
      goal: (row.goal as Goal) || Goal.PERFORMANCE,
      level: (row.level as UserLevel) || UserLevel.BEGINNER,
      role: row.role || 'client',
      daysPerWeek: row.days_per_week ?? 4,
      equipment: Array.isArray(row.equipment) ? row.equipment : [],
      isActive: row.is_active !== false,
      isUnlimited: !!row.is_unlimited || row.role === 'coach' || row.role === 'owner',
      accessTier: row.access_tier || (row.role === 'owner' ? 'owner' : row.role === 'coach' ? 'coach' : row.is_unlimited ? 'vip_sin_corte' : 'regular'),
      streak: row.streak ?? 0,
      cycleEndDate: row.cycle_end_date || undefined,
      age: row.age ?? undefined,
      weight: row.weight ?? undefined,
      medicalConditions: row.medical_conditions || '',
      coachNote: row.coach_notes || '',
      preferredUnit: row.preferred_unit || 'kg',
      createdAt: row.created_at || new Date().toISOString()
    };
  }

  getMatchingUserIds(user?: User | null): string[] {
    if (!user?.id) return [];
    const ids = new Set<string>([user.id]);
    const emailLower = (user.email || '').trim().toLowerCase();
    const unameLower = (user.username || '').trim().toLowerCase();
    const ownerAliases = new Set<string>();
    if (emailLower === 'leslie23tr@gmail.com' || emailLower === 'les_barrera@outlook.com' || unameLower === 'leslie') {
      ownerAliases.add('owner-leslie');
      ownerAliases.add('leslie23tr@gmail.com');
      ownerAliases.add('les_barrera@outlook.com');
    }
    if (emailLower === 'jorge02gonzalez@outlook.com' || unameLower === 'jorge') {
      ownerAliases.add('owner-jorge');
      ownerAliases.add('jorge02gonzalez@outlook.com');
    }
    ownerAliases.forEach(a => {
      if (a.startsWith('owner-')) ids.add(a);
    });
    for (const a of this.getAthletes()) {
      const aEmail = (a.email || '').trim().toLowerCase();
      const aUname = (a.username || '').trim().toLowerCase();
      if (
        (emailLower && aEmail === emailLower) ||
        (unameLower && aUname === unameLower) ||
        (aEmail && ownerAliases.has(aEmail))
      ) {
        ids.add(a.id);
      }
    }
    return Array.from(ids);
  }

  ensureOwnerProfilesLocal(): User[] {
    const list = this.getAthletes();
    let changed = false;
    const next = [...list];
    for (const defOwner of DEFAULT_OWNERS) {
      const idx = next.findIndex(
        u =>
          u.id === defOwner.id ||
          u.email.toLowerCase() === defOwner.email.toLowerCase() ||
          (u.username && defOwner.username && u.username.toLowerCase() === defOwner.username.toLowerCase())
      );
      if (idx < 0) {
        next.unshift(defOwner);
        changed = true;
      } else if (next[idx].role !== 'owner') {
        next[idx] = { ...next[idx], role: 'owner', accessTier: 'owner', isUnlimited: true };
        changed = true;
      }
    }
    if (changed) {
      this.saveAthletes(next);
    }
    return next;
  }

  async syncAthletesFromCloud(): Promise<User[]> {
    const localList = this.getAthletes();
    if (!isSupabaseConfigured) return localList;
    try {
      const { data, error } = await supabase.from('athletes').select('*');
      if (error || !data) return localList;
      const cloudUsers = data.map(row => this.mapRowToUser(row));

      const mergedMap = new Map<string, User>();
      localList.forEach(u => mergedMap.set(u.id, u));
      cloudUsers.forEach(cu => {
        const byId = mergedMap.get(cu.id);
        const byEmailKey = !byId
          ? Array.from(mergedMap.values()).find(u => u.email.toLowerCase() === cu.email.toLowerCase())?.id
          : undefined;
        const targetKey = byId ? cu.id : (byEmailKey || cu.id);
        const existing = mergedMap.get(targetKey);
        mergedMap.set(targetKey, existing ? { ...existing, ...cu, id: cu.id } : cu);
        if (byEmailKey && byEmailKey !== cu.id) {
          mergedMap.delete(byEmailKey);
        }
      });

      let merged = Array.from(mergedMap.values());
      this.saveAthletes(merged);
      merged = this.ensureOwnerProfilesLocal();

      const currentUser = this.getUser();
      if (currentUser && (currentUser.role === 'owner' || currentUser.role === 'coach')) {
        const missingOwners = DEFAULT_OWNERS.filter(
          defO => !cloudUsers.some(cu => cu.id === defO.id || cu.email.toLowerCase() === defO.email.toLowerCase())
        );
        for (const defO of missingOwners) {
          void this.upsertAthleteCloud(defO);
        }
      }
      return merged;
    } catch (e) {
      console.warn('Supabase syncAthletes fallback', e);
      return localList;
    }
  }

  async upsertAthleteCloud(user: User): Promise<{ ok: boolean; error?: string }> {
    const normalizedUser: User = {
      ...user,
      username: (user.username || generateUsernameFromName(user.name)).trim().toLowerCase(),
      email: (user.email || `${(user.username || generateUsernameFromName(user.name)).trim().toLowerCase()}@kinetix.local`).trim().toLowerCase(),
      password: (user.password || 'kinetix.atleta').trim()
    };

    const list = this.getAthletes();
    const exists = list.some(a => a.id === normalizedUser.id);
    const updatedList = exists
      ? list.map(a => a.id === normalizedUser.id ? normalizedUser : a)
      : [...list, normalizedUser];
    this.saveAthletes(updatedList);

    const currentUser = this.getUser();
    if (currentUser && currentUser.id === normalizedUser.id) {
      this.saveUser(normalizedUser);
    }

    if (!isSupabaseConfigured) return { ok: true };

    const fullPayload = {
      id: normalizedUser.id,
      name: normalizedUser.name,
      username: normalizedUser.username,
      email: normalizedUser.email,
      password: normalizedUser.password,
      goal: normalizedUser.goal,
      level: normalizedUser.level,
      role: normalizedUser.role,
      days_per_week: normalizedUser.daysPerWeek || 4,
      equipment: normalizedUser.equipment || [],
      is_active: normalizedUser.isActive !== false,
      is_unlimited: !!normalizedUser.isUnlimited,
      access_tier: normalizedUser.accessTier || (normalizedUser.isUnlimited ? 'vip_sin_corte' : 'regular'),
      streak: normalizedUser.streak || 0,
      cycle_end_date: normalizedUser.cycleEndDate || null,
      age: normalizedUser.age || null,
      weight: normalizedUser.weight || null,
      medical_conditions: normalizedUser.medicalConditions || '',
      coach_notes: normalizedUser.coachNote || '',
      preferred_unit: normalizedUser.preferredUnit || 'kg'
    };

    try {
      const { error } = await supabase.from('athletes').upsert(fullPayload);
      if (error) {
        // Fallback seguro si la columna coach_notes o v7.3 aún no se ejecuta en Supabase
        const v73Payload = {
          id: normalizedUser.id,
          name: normalizedUser.name,
          username: normalizedUser.username,
          email: normalizedUser.email,
          password: normalizedUser.password,
          goal: normalizedUser.goal,
          level: normalizedUser.level,
          role: normalizedUser.role,
          days_per_week: normalizedUser.daysPerWeek || 4,
          equipment: normalizedUser.equipment || [],
          is_active: normalizedUser.isActive !== false,
          is_unlimited: !!normalizedUser.isUnlimited,
          access_tier: normalizedUser.accessTier || (normalizedUser.isUnlimited ? 'vip_sin_corte' : 'regular'),
          streak: normalizedUser.streak || 0,
          cycle_end_date: normalizedUser.cycleEndDate || null,
          age: normalizedUser.age || null,
          weight: normalizedUser.weight || null,
          medical_conditions: normalizedUser.medicalConditions || '',
          preferred_unit: normalizedUser.preferredUnit || 'kg'
        };
        const retry73 = await supabase.from('athletes').upsert(v73Payload);
        if (!retry73.error) return { ok: true };

        const corePayload = {
          id: normalizedUser.id,
          name: normalizedUser.name,
          email: normalizedUser.email,
          goal: normalizedUser.goal,
          level: normalizedUser.level,
          role: normalizedUser.role,
          days_per_week: normalizedUser.daysPerWeek || 4,
          equipment: normalizedUser.equipment || [],
          is_active: normalizedUser.isActive !== false,
          streak: normalizedUser.streak || 0,
          cycle_end_date: normalizedUser.cycleEndDate || null
        };
        const retry = await supabase.from('athletes').upsert(corePayload);
        if (retry.error) return { ok: false, error: retry.error.message };
        return { ok: true, error: 'Actualiza el SQL en Sistema para sincronizar notas y claves en todos los dispositivos.' };
      }
      return { ok: true };
    } catch (e: any) {
      return { ok: false, error: e?.message || 'Error de red Supabase' };
    }
  }

  async deleteAthleteCloud(athleteId: string): Promise<void> {
    const filtered = this.getAthletes().filter(a => a.id !== athleteId);
    this.saveAthletes(filtered);
    try {
      const audits = this.getSecurityAudits();
      if (audits[athleteId]) {
        delete audits[athleteId];
        localStorage.setItem(KEYS.SECURITY_AUDIT, JSON.stringify(audits));
      }
    } catch {}
    if (isSupabaseConfigured) {
      try {
        await Promise.all([
          supabase.from('athletes').delete().eq('id', athleteId),
          supabase.from('kinetix_templates').delete().eq('id', `${SYS_AUDIT_ROW_PREFIX}${athleteId}`)
        ]);
      } catch (e) {
        console.warn('Error deleting athlete in cloud', e);
      }
    }
  }

  async updateUserPassword(userId: string, newPassword: string): Promise<{ ok: boolean; error?: string }> {
    const pwd = newPassword.trim();
    if (!pwd || pwd.length < 4) return { ok: false, error: 'La contraseña debe tener al menos 4 caracteres.' };
    const athletes = this.getAthletes();
    const target = athletes.find(a => a.id === userId);
    if (target) {
      return this.upsertAthleteCloud({ ...target, password: pwd });
    }
    const current = this.getUser();
    if (current && current.id === userId) {
      this.saveUser({ ...current, password: pwd });
      return { ok: true };
    }
    return { ok: false, error: 'Usuario no encontrado.' };
  }

  private normalizeExerciseLabel(text?: string): string {
    return (text || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  resolveExerciseId(exId?: string, exName?: string, catalog?: Exercise[]): string | undefined {
    const list = catalog || this.getExercises();
    const idSet = new Set(list.map(e => e.id));
    if (exId && idSet.has(exId)) return exId;

    let cleanName = this.normalizeExerciseLabel(exName);
    const unavailableWrapped = cleanName.match(/^ejercicio no disponible\s*\((.+)\)$/);
    if (unavailableWrapped) {
      cleanName = unavailableWrapped[1].trim();
    } else if (cleanName === 'ejercicio no disponible') {
      cleanName = '';
    }

    if (cleanName) {
      if (LEGACY_EXERCISE_NAME_MAP[cleanName] && idSet.has(LEGACY_EXERCISE_NAME_MAP[cleanName])) {
        return LEGACY_EXERCISE_NAME_MAP[cleanName];
      }
      const exact = list.find(e => this.normalizeExerciseLabel(e.name) === cleanName);
      if (exact) return exact.id;
      const partial = list.find(e => {
        const libName = this.normalizeExerciseLabel(e.name);
        return libName.length >= 4 && cleanName.length >= 4 && (libName.includes(cleanName) || cleanName.includes(libName));
      });
      if (partial) return partial.id;
    }

    if (exId && LEGACY_EXERCISE_ID_MAP[exId] && idSet.has(LEGACY_EXERCISE_ID_MAP[exId])) {
      return LEGACY_EXERCISE_ID_MAP[exId];
    }
    return undefined;
  }

  private getDeletedExerciseIds(): string[] {
    try {
      const parsed = JSON.parse(localStorage.getItem(KEYS.DELETED_EXERCISES) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private extractYoutubeId(url?: string): string | null {
    if (!url) return null;
    const match = url.match(/(?:v=|youtu\.be\/|youtube\.com\/shorts\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})(?:[?&]|$)/);
    return match ? match[1] : null;
  }

  private shouldUpgradeVideoUrl(exerciseId: string, currentUrl?: string, replacementUrl?: string): boolean {
    if (!replacementUrl || !replacementUrl.trim()) return false;
    if (!currentUrl || currentUrl.trim() === '') return true;
    const legacyBadId = LEGACY_DUPLICATED_VIDEO_IDS[exerciseId];
    if (!legacyBadId) return false;
    const currentId = this.extractYoutubeId(currentUrl);
    const replacementId = this.extractYoutubeId(replacementUrl);
    return !!currentId && currentId === legacyBadId && replacementId !== legacyBadId;
  }

  getExercises(): Exercise[] {
    const deletedSet = new Set(this.getDeletedExerciseIds());
    const data = localStorage.getItem(KEYS.EXERCISE_LIBRARY);
    if (!data) {
      const initial = EXERCISES_DB.filter(e => !deletedSet.has(e.id));
      localStorage.setItem(KEYS.EXERCISE_LIBRARY, JSON.stringify(initial));
      return initial;
    }
    try {
      const parsed: Exercise[] = JSON.parse(data);
      const existingMap = new Map(
        parsed.filter(e => e && e.id && !deletedSet.has(e.id)).map(e => [e.id, e])
      );
      let hasChanges = false;
      EXERCISES_DB.forEach(dbEx => {
        if (deletedSet.has(dbEx.id)) return;
        if (!existingMap.has(dbEx.id)) {
          existingMap.set(dbEx.id, dbEx);
          hasChanges = true;
        } else {
          const curr = existingMap.get(dbEx.id)!;
          if (this.shouldUpgradeVideoUrl(dbEx.id, curr.videoUrl, dbEx.videoUrl)) {
            curr.videoUrl = dbEx.videoUrl;
            hasChanges = true;
          }
        }
      });
      const merged = Array.from(existingMap.values());
      if (hasChanges) {
        localStorage.setItem(KEYS.EXERCISE_LIBRARY, JSON.stringify(merged));
      }
      return merged;
    } catch {
      return EXERCISES_DB.filter(e => !deletedSet.has(e.id));
    }
  }

  saveExercises(exercises: Exercise[], deletedIdsOverride?: string[]) {
    localStorage.setItem(KEYS.EXERCISE_LIBRARY, JSON.stringify(exercises));
    const deletedIds = deletedIdsOverride ?? this.getDeletedExerciseIds();
    if (deletedIdsOverride !== undefined) {
      localStorage.setItem(KEYS.DELETED_EXERCISES, JSON.stringify(deletedIds));
    }
    if (isSupabaseConfigured) {
      void Promise.resolve(
        supabase.from('kinetix_templates').upsert({
          id: SYS_EXERCISES_ROW_ID,
          name: '__SYS_EXERCISES__',
          publicTitle: '__SYS__',
          category: 'general',
          day: 1,
          isTemplate: false,
          exercises: [{ exercises, deletedIds }],
          assignedTo: null,
          scheduledDate: null
        })
      ).catch(() => {});
    }
  }

  async syncExercisesFromCloud(): Promise<Exercise[]> {
    const localList = this.getExercises();
    if (!isSupabaseConfigured) return localList;
    try {
      const { data, error } = await supabase
        .from('kinetix_templates')
        .select('exercises')
        .eq('id', SYS_EXERCISES_ROW_ID)
        .maybeSingle();
      const packet = !error && Array.isArray(data?.exercises) ? (data.exercises[0] as any) : null;
      if (!packet || !Array.isArray(packet.exercises)) return localList;

      const mergedDeleted = Array.from(
        new Set([
          ...this.getDeletedExerciseIds(),
          ...(Array.isArray(packet.deletedIds) ? packet.deletedIds : [])
        ])
      );
      const deletedSet = new Set(mergedDeleted);
      const mergedMap = new Map<string, Exercise>();
      EXERCISES_DB.forEach(e => {
        if (!deletedSet.has(e.id)) mergedMap.set(e.id, e);
      });
      localList.forEach(e => {
        if (!deletedSet.has(e.id)) mergedMap.set(e.id, e);
      });
      (packet.exercises as Exercise[]).forEach(e => {
        if (e?.id && !deletedSet.has(e.id)) mergedMap.set(e.id, e);
      });
      const dbById = new Map(EXERCISES_DB.map(e => [e.id, e]));
      mergedMap.forEach((ex, id) => {
        const dbEx = dbById.get(id);
        if (dbEx && this.shouldUpgradeVideoUrl(id, ex.videoUrl, dbEx.videoUrl)) {
          mergedMap.set(id, { ...ex, videoUrl: dbEx.videoUrl });
        }
      });
      const merged = Array.from(mergedMap.values());
      localStorage.setItem(KEYS.DELETED_EXERCISES, JSON.stringify(mergedDeleted));
      localStorage.setItem(KEYS.EXERCISE_LIBRARY, JSON.stringify(merged));
      return merged;
    } catch {
      return localList;
    }
  }

  restoreBaseExercises(): Exercise[] {
    localStorage.removeItem(KEYS.DELETED_EXERCISES);
    const current = this.getExercises();
    const map = new Map<string, Exercise>();
    EXERCISES_DB.forEach(e => map.set(e.id, e));
    current.forEach(e => map.set(e.id, e));
    const merged = Array.from(map.values());
    this.saveExercises(merged, []);
    return merged;
  }

  private getDeletedTemplateIds(): string[] {
    try {
      return JSON.parse(localStorage.getItem('kinetix_deleted_templates') || '[]');
    } catch { return []; }
  }

  async restorePresetTemplates(): Promise<Workout[]> {
    localStorage.removeItem('kinetix_deleted_templates');
    const current: Workout[] = JSON.parse(localStorage.getItem(KEYS.WORKOUT_TEMPLATES) || '[]');
    const map = new Map<string, Workout>();
    PRESET_WORKOUT_TEMPLATES.forEach(p => map.set(p.id, p));
    current.forEach(t => map.set(t.id, t));
    const merged = Array.from(map.values());
    localStorage.setItem(KEYS.WORKOUT_TEMPLATES, JSON.stringify(merged));
    if (isSupabaseConfigured) {
      for (const p of PRESET_WORKOUT_TEMPLATES) {
        try { await supabase.from('kinetix_templates').upsert(p); } catch {}
      }
    }
    return merged;
  }

  async getTemplateByIdCloud(id: string): Promise<Workout | undefined> {
    const isClient = this.getUser()?.role === 'client';
    const serverToday = this.getServerTodayIsoSync();
    const isFutureRestricted = (w?: Workout) =>
      !!(isClient && w?.scheduledDate && String(w.scheduledDate).slice(0, 10) > serverToday);

    const local = this.getWorkoutById(id);
    if (local) return isFutureRestricted(local) ? undefined : local;
    const preset = PRESET_WORKOUT_TEMPLATES.find(p => p.id === id);
    if (preset) return preset;
    if (!isSupabaseConfigured) return undefined;
    try {
      const { data, error } = await supabase.from('kinetix_templates').select('*').eq('id', id).maybeSingle();
      if (!error && data) {
        const w = data as Workout;
        if (isFutureRestricted(w)) return undefined;
        const user = this.getUser();
        const targetKey = this.getTemplatesStorageKey(user?.role === 'client' ? user.id : undefined);
        const current: Workout[] = JSON.parse(localStorage.getItem(targetKey) || '[]');
        const next = [...current.filter(t => t.id !== w.id), w];
        localStorage.setItem(targetKey, JSON.stringify(next));
        return w;
      }
    } catch {}
    return undefined;
  }

  private readTemplatesCacheMeta(): { scope: string; syncedAt: number } | null {
    try {
      const raw = localStorage.getItem(this.TEMPLATES_META_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  private writeTemplatesCacheMeta(scope: string) {
    try {
      localStorage.setItem(this.TEMPLATES_META_KEY, JSON.stringify({ scope, syncedAt: Date.now() }));
    } catch {}
  }

  private getTemplatesStorageKey(athleteId?: string): string {
    return athleteId ? `${KEYS.WORKOUT_TEMPLATES}_ath_${athleteId}` : KEYS.WORKOUT_TEMPLATES;
  }

  private getLocalTemplatesScoped(athleteId?: string): Workout[] {
    let localTemplates: Workout[] = [];
    const scopedKey = this.getTemplatesStorageKey(athleteId);
    try {
      const localData = localStorage.getItem(scopedKey) || (athleteId ? localStorage.getItem(KEYS.WORKOUT_TEMPLATES) : null);
      if (localData) localTemplates = JSON.parse(localData);
    } catch {
      localTemplates = [];
    }

    const catalog = this.getExercises();

    if (athleteId) {
      const serverToday = this.getServerTodayIsoSync();
      const user = this.getUser();
      const validIds = user && user.id === athleteId ? new Set(this.getMatchingUserIds(user)) : new Set([athleteId]);
      return localTemplates
        .filter(
          t =>
            !!t.assignedTo &&
            validIds.has(t.assignedTo) &&
            (!t.scheduledDate || String(t.scheduledDate).slice(0, 10) <= serverToday)
        )
        .map(t => this.repairTemplateExerciseRefs(t, catalog).workout);
    }

    const deletedIds = new Set(this.getDeletedTemplateIds());
    const cutoff30d = this.getLocalTodayIso(new Date(Date.now() - 30 * 86400000));
    const map = new Map<string, Workout>();
    PRESET_WORKOUT_TEMPLATES.forEach(p => {
      if (!deletedIds.has(p.id)) map.set(p.id, this.repairTemplateExerciseRefs(p, catalog).workout);
    });
    localTemplates.forEach(t => {
      if (isSystemTemplateRow(t.id) || deletedIds.has(t.id)) return;
      const keepInstance = t.isTemplate !== false || !t.scheduledDate || t.scheduledDate >= cutoff30d;
      if (keepInstance) map.set(t.id, this.repairTemplateExerciseRefs(t, catalog).workout);
    });
    return Array.from(map.values());
  }

  private async syncTemplatesFromCloud(athleteId?: string): Promise<Workout[]> {
    const scopeKey = athleteId || 'staff';
    const existing = this.templatesInflight.get(scopeKey);
    if (existing) return existing;

    const promise = (async (): Promise<Workout[]> => {
      let cloudTemplates: Workout[] = [];
      let cloudFetchOk = false;
      const cutoff30d = this.getLocalTodayIso(new Date(Date.now() - 30 * 86400000));
      const user = this.getUser();
      const athleteMatchIds = athleteId
        ? (user && user.id === athleteId ? this.getMatchingUserIds(user) : [athleteId])
        : [];

      if (isSupabaseConfigured) {
        await this.flushPendingCloudSync();
        try {
          let query = supabase.from('kinetix_templates').select('*');
          if (athleteId) {
            query = athleteMatchIds.length > 1
              ? query.in('assignedTo', athleteMatchIds)
              : query.eq('assignedTo', athleteId);
          } else {
            query = query.or(`isTemplate.eq.true,scheduledDate.gte.${cutoff30d},scheduledDate.is.null`);
          }
          const { data, error } = await query;
          if (!error && data) {
            cloudTemplates = data as Workout[];
            cloudFetchOk = true;
          } else if (error) {
            console.warn('kinetix_templates scoped query fallback:', error.message);
            const fallbackRes = await supabase.from('kinetix_templates').select('*');
            if (!fallbackRes.error && fallbackRes.data) {
              cloudTemplates = fallbackRes.data as Workout[];
              cloudFetchOk = true;
            }
          }
        } catch (e) {
          console.warn('Supabase Fetch Error, usando caché local', e);
        }
      }

      const localScoped = this.getLocalTemplatesScoped(athleteId);
      const catalog = this.getExercises();
      const pendingTpls = this.getPendingTemplates();
      const pendingDelSet = new Set(this.getPendingDeleteTemplateIds());

      if (athleteId) {
        const serverToday = this.getServerTodayIsoSync();
        const matchSet = new Set(athleteMatchIds);
        const isAllowedForAthlete = (t: Workout) =>
          !isSystemTemplateRow(t.id) &&
          !pendingDelSet.has(t.id) &&
          !!t.assignedTo &&
          matchSet.has(t.assignedTo) &&
          (!t.scheduledDate || String(t.scheduledDate).slice(0, 10) <= serverToday);
        const map = new Map<string, Workout>();
        if (cloudFetchOk) {
          cloudTemplates.filter(isAllowedForAthlete).forEach(t => map.set(t.id, this.repairTemplateExerciseRefs(t, catalog).workout));
          pendingTpls.filter(isAllowedForAthlete).forEach(t => map.set(t.id, this.repairTemplateExerciseRefs(t, catalog).workout));
        } else {
          localScoped.filter(isAllowedForAthlete).forEach(t => map.set(t.id, this.repairTemplateExerciseRefs(t, catalog).workout));
        }
        const athleteOnly = Array.from(map.values());
        localStorage.setItem(this.getTemplatesStorageKey(athleteId), JSON.stringify(athleteOnly));
        this.writeTemplatesCacheMeta(scopeKey);
        return athleteOnly;
      }

      const deletedIds = new Set([...this.getDeletedTemplateIds(), ...pendingDelSet]);
      const mergedMap = new Map<string, Workout>();
      PRESET_WORKOUT_TEMPLATES.forEach(p => {
        if (!deletedIds.has(p.id)) mergedMap.set(p.id, this.repairTemplateExerciseRefs(p, catalog).workout);
      });
      if (cloudFetchOk) {
        cloudTemplates.forEach(t => {
          if (isSystemTemplateRow(t.id) || deletedIds.has(t.id)) return;
          const keepInstance = t.isTemplate !== false || !t.scheduledDate || t.scheduledDate >= cutoff30d;
          if (keepInstance) mergedMap.set(t.id, this.repairTemplateExerciseRefs(t, catalog).workout);
        });
        pendingTpls.forEach(t => {
          if (isSystemTemplateRow(t.id) || deletedIds.has(t.id)) return;
          mergedMap.set(t.id, this.repairTemplateExerciseRefs(t, catalog).workout);
        });
      } else {
        localScoped.forEach(t => {
          if (!isSystemTemplateRow(t.id) && !deletedIds.has(t.id)) {
            mergedMap.set(t.id, this.repairTemplateExerciseRefs(t, catalog).workout);
          }
        });
      }

      const merged = Array.from(mergedMap.values());
      localStorage.setItem(KEYS.WORKOUT_TEMPLATES, JSON.stringify(merged));
      this.writeTemplatesCacheMeta(scopeKey);

      return merged;
    })().finally(() => {
      this.templatesInflight.delete(scopeKey);
    });

    this.templatesInflight.set(scopeKey, promise);
    return promise;
  }

  async inspectCloudTemplatesRaw(): Promise<{
    ok: boolean;
    error?: string;
    totalCloud: number;
    customMasters: Array<{ id: string; name: string }>;
    assignedCount: number;
    pendingLocalCount: number;
  }> {
    const pendingLocalCount = this.getPendingTemplates().length;
    if (!isSupabaseConfigured) {
      return {
        ok: false,
        error: 'Supabase no configurado',
        totalCloud: 0,
        customMasters: [],
        assignedCount: 0,
        pendingLocalCount
      };
    }
    try {
      await this.flushPendingCloudSync();
      const { data, error } = await supabase
        .from('kinetix_templates')
        .select('id, name, isTemplate, assignedTo, scheduledDate');
      if (error) {
        return {
          ok: false,
          error: error.message,
          totalCloud: 0,
          customMasters: [],
          assignedCount: 0,
          pendingLocalCount: this.getPendingTemplates().length
        };
      }
      const rows = Array.isArray(data)
        ? (data as Array<{ id: string; name: string; isTemplate?: boolean; assignedTo?: string }>).filter(
            r => !isSystemTemplateRow(r.id)
          )
        : [];
      const customMasters = rows
        .filter(r => r.isTemplate !== false && !r.id.startsWith('preset-'))
        .map(r => ({ id: r.id, name: r.name }));
      const assignedCount = rows.filter(r => r.isTemplate === false).length;
      return {
        ok: true,
        totalCloud: rows.length,
        customMasters,
        assignedCount,
        pendingLocalCount: this.getPendingTemplates().length
      };
    } catch (e: any) {
      return {
        ok: false,
        error: e?.message || 'Error de red consultando Supabase',
        totalCloud: 0,
        customMasters: [],
        assignedCount: 0,
        pendingLocalCount: this.getPendingTemplates().length
      };
    }
  }

  // Estrategia Stale-While-Revalidate (expiración 24h):
  // 1) Si hay caché vigente (<24h), responde al instante desde localStorage y revalida Supabase en segundo plano.
  // 2) Si expiró (>24h), forceCloud=true o no existe caché, sincroniza directo desde Supabase.
  async getTemplates(
    athleteId?: string,
    options?: { forceCloud?: boolean; onRevalidate?: (fresh: Workout[]) => void }
  ): Promise<Workout[]> {
    const scopeKey = athleteId || 'staff';
    const meta = this.readTemplatesCacheMeta();
    const hasRawCache = !!localStorage.getItem(this.getTemplatesStorageKey(athleteId));
    const isCacheFresh =
      !options?.forceCloud &&
      hasRawCache &&
      !!meta &&
      meta.scope === scopeKey &&
      Date.now() - meta.syncedAt < this.TEMPLATES_TTL_MS;

    if (isCacheFresh) {
      const cachedList = this.getLocalTemplatesScoped(athleteId);
      const lastBg = this.lastBgRevalidateAt.get(scopeKey) || 0;
      if (isSupabaseConfigured && Date.now() - lastBg > this.BACKGROUND_REVALIDATE_COOLDOWN_MS) {
        this.lastBgRevalidateAt.set(scopeKey, Date.now());
        void this.syncTemplatesFromCloud(athleteId).then(fresh => {
          if (options?.onRevalidate) options.onRevalidate(fresh);
        });
      }
      return cachedList;
    }

    this.lastBgRevalidateAt.set(scopeKey, Date.now());
    return this.syncTemplatesFromCloud(athleteId);
  }

  async fetchArchivableRoutines(daysOlderThan = 60): Promise<{
    workouts: Workout[];
    oldEventsCount: number;
    cutoffIso: string;
  }> {
    const cutoffIso = this.getLocalTodayIso(new Date(Date.now() - daysOlderThan * 86400000));
    let oldWorkouts: Workout[] = [];
    let oldEventsCount = 0;

    if (isSupabaseConfigured) {
      try {
        const [{ data: tplData }, { data: calData }] = await Promise.all([
          supabase
            .from('kinetix_templates')
            .select('*')
            .eq('isTemplate', false)
            .lt('scheduledDate', cutoffIso),
          supabase
            .from('kinetix_calendar')
            .select('id')
            .lt('start_at', cutoffIso)
        ]);
        if (Array.isArray(tplData)) oldWorkouts = tplData as Workout[];
        if (Array.isArray(calData)) oldEventsCount = calData.length;
      } catch (e) {
        console.warn('Error consultando archivo en nube:', e);
      }
    } else {
      try {
        const rawTpls: Workout[] = JSON.parse(localStorage.getItem(KEYS.WORKOUT_TEMPLATES) || '[]');
        oldWorkouts = rawTpls.filter(t => t.isTemplate === false && !!t.scheduledDate && t.scheduledDate < cutoffIso);
        const rawCal = JSON.parse(localStorage.getItem(KEYS.CALENDAR) || '[]');
        oldEventsCount = Array.isArray(rawCal)
          ? rawCal.filter((e: any) => String(e?.start || '').slice(0, 10) < cutoffIso).length
          : 0;
      } catch {}
    }

    return { workouts: oldWorkouts, oldEventsCount, cutoffIso };
  }

  async purgeArchivedRoutines(workoutIds: string[], cutoffIso: string): Promise<{ deletedWorkouts: number }> {
    let deletedWorkouts = 0;

    if (isSupabaseConfigured) {
      if (workoutIds.length > 0) {
        const { error } = await supabase.from('kinetix_templates').delete().in('id', workoutIds);
        if (!error) deletedWorkouts = workoutIds.length;
      }
      await supabase.from('kinetix_calendar').delete().lt('start_at', cutoffIso);
    } else {
      deletedWorkouts = workoutIds.length;
    }

    try {
      const idSet = new Set(workoutIds);
      const localTpls: Workout[] = JSON.parse(localStorage.getItem(KEYS.WORKOUT_TEMPLATES) || '[]');
      localStorage.setItem(
        KEYS.WORKOUT_TEMPLATES,
        JSON.stringify(localTpls.filter(t => !idSet.has(t.id)))
      );
      const localCal = JSON.parse(localStorage.getItem(KEYS.CALENDAR) || '[]');
      if (Array.isArray(localCal)) {
        localStorage.setItem(
          KEYS.CALENDAR,
          JSON.stringify(localCal.filter((e: any) => String(e?.start || '').slice(0, 10) >= cutoffIso))
        );
      }
      this.writeTemplatesCacheMeta('staff');
    } catch {}

    return { deletedWorkouts };
  }

  private toCloudTemplatePayload(tpl: Workout) {
    return {
      id: tpl.id,
      name: tpl.name,
      publicTitle: tpl.publicTitle || tpl.name,
      category: tpl.category || 'general',
      day: tpl.day || 1,
      exercises: Array.isArray(tpl.exercises) ? tpl.exercises : [],
      isCompleted: !!tpl.isCompleted,
      scheduledDate: tpl.scheduledDate || null,
      isTemplate: tpl.isTemplate !== false,
      assignedTo: tpl.assignedTo || null,
      location: tpl.location || 'Kinetix Functional Zone'
    };
  }

  private async upsertTemplateCloudPayload(template: Workout): Promise<{ synced: boolean; error?: string }> {
    const full = this.toCloudTemplatePayload(template);
    try {
      const { error } = await supabase.from('kinetix_templates').upsert(full);
      if (!error) return { synced: true };

      // Fallback sin columnas opcionales (ej. location / isCompleted / publicTitle) por si la tabla en Supabase es de versión previa
      const { location: _loc, ...withoutLocation } = full;
      const retry1 = await supabase.from('kinetix_templates').upsert(withoutLocation);
      if (!retry1.error) return { synced: true };

      const corePayload = {
        id: full.id,
        name: full.name,
        category: full.category,
        day: full.day,
        exercises: full.exercises,
        scheduledDate: full.scheduledDate,
        isTemplate: full.isTemplate,
        assignedTo: full.assignedTo
      };
      const retry2 = await supabase.from('kinetix_templates').upsert(corePayload);
      if (!retry2.error) return { synced: true };

      return { synced: false, error: error.message || retry2.error.message };
    } catch (e: any) {
      return { synced: false, error: e?.message || 'Error de red' };
    }
  }

  // NUEVO: saveTemplate limpia campos extra antes de subir a Supabase y verifica errores de red/BD
  async saveTemplate(template: Workout): Promise<{ synced: boolean; error?: string }> {
    const deletedIds = this.getDeletedTemplateIds().filter(id => id !== template.id);
    localStorage.setItem('kinetix_deleted_templates', JSON.stringify(deletedIds));

    const currentUser = this.getUser();
    const targetKey = this.getTemplatesStorageKey(currentUser?.role === 'client' ? currentUser.id : undefined);
    const localTemplates = JSON.parse(localStorage.getItem(targetKey) || '[]');
    const idx = localTemplates.findIndex((t: any) => t.id === template.id);
    if (idx >= 0) localTemplates[idx] = template; else localTemplates.push(template);
    localStorage.setItem(targetKey, JSON.stringify(localTemplates));

    // Si es rutina asignada a un atleta y ya existe caché aislada de ese atleta, actualizarla también
    if (currentUser?.role !== 'client' && template.assignedTo) {
      const athKey = this.getTemplatesStorageKey(template.assignedTo);
      try {
        const rawAth = localStorage.getItem(athKey);
        if (rawAth) {
          const athList = JSON.parse(rawAth);
          if (Array.isArray(athList)) {
            const aIdx = athList.findIndex((t: any) => t.id === template.id);
            if (aIdx >= 0) athList[aIdx] = template; else athList.push(template);
            localStorage.setItem(athKey, JSON.stringify(athList));
          }
        }
      } catch {}
    }

    this.dequeuePendingDeleteTemplate(template.id);
    this.writeTemplatesCacheMeta(currentUser?.role === 'client' ? currentUser.id : 'staff');

    if (isSupabaseConfigured) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        this.queuePendingTemplate(template);
        return { synced: false, error: 'Sin internet: guardado local y en cola para subir al reconectar.' };
      }
      const res = await this.upsertTemplateCloudPayload(template);
      if (!res.synced) {
        console.warn('Supabase saveTemplate error (respaldado localmente):', res.error);
        this.queuePendingTemplate(template);
        return res;
      }
      this.dequeuePendingTemplate(template.id);
      return { synced: true };
    }
    return { synced: true };
  }

  async deleteTemplate(templateId: string) {
    const deletedIds = Array.from(new Set([...this.getDeletedTemplateIds(), templateId]));
    localStorage.setItem('kinetix_deleted_templates', JSON.stringify(deletedIds));
    this.dequeuePendingTemplate(templateId);

    const localTemplates: Workout[] = JSON.parse(localStorage.getItem(KEYS.WORKOUT_TEMPLATES) || '[]');
    const filtered = localTemplates.filter(t => t.id !== templateId);
    localStorage.setItem(KEYS.WORKOUT_TEMPLATES, JSON.stringify(filtered));
    this.writeTemplatesCacheMeta('staff');

    if (isSupabaseConfigured) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        this.queuePendingDeleteTemplate(templateId);
        return;
      }
      try {
        const { error } = await supabase.from('kinetix_templates').delete().eq('id', templateId);
        if (error) {
          this.queuePendingDeleteTemplate(templateId);
        }
      } catch (e) {
        console.error("Error al eliminar en Nube", e);
        this.queuePendingDeleteTemplate(templateId);
      }
    }
  }

  async replaceAllTemplates(templates: Workout[]) {
    localStorage.setItem(KEYS.WORKOUT_TEMPLATES, JSON.stringify(templates));
    this.writeTemplatesCacheMeta('staff');
    if (isSupabaseConfigured) {
      try {
        for (const tpl of templates) {
          await supabase.from('kinetix_templates').upsert(this.toCloudTemplatePayload(tpl));
        }
      } catch (e) { console.error("Error al sincronizar restauración", e); }
    }
  }

  getWorkoutById(id: string): Workout | undefined {
    try {
      const user = this.getUser();
      const scopedList: Workout[] = user?.role === 'client'
        ? JSON.parse(localStorage.getItem(this.getTemplatesStorageKey(user.id)) || '[]')
        : [];
      const staffData = localStorage.getItem(KEYS.WORKOUT_TEMPLATES);
      const staffList: Workout[] = staffData ? JSON.parse(staffData) : [];
      const found =
        scopedList.find(w => w.id === id) ||
        staffList.find(w => w.id === id) ||
        PRESET_WORKOUT_TEMPLATES.find(p => p.id === id);
      if (
        found &&
        user?.role === 'client' &&
        found.scheduledDate &&
        String(found.scheduledDate).slice(0, 10) > this.getServerTodayIsoSync()
      ) {
        return undefined;
      }
      return found;
    } catch {
      return PRESET_WORKOUT_TEMPLATES.find(p => p.id === id);
    }
  }

  async seedSupabaseDatabase(): Promise<{ success: boolean; message: string; templatesCount: number; athletesCount: number }> {
    if (!isSupabaseConfigured) {
      return {
        success: false,
        message: 'Supabase no está configurado aún. Configura VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY o ingrésalos en la consola.',
        templatesCount: 0,
        athletesCount: 0
      };
    }

    try {
      const templates = PRESET_WORKOUT_TEMPLATES;
      const athletes = this.getAthletes();

      let templatesInserted = 0;
      let athletesInserted = 0;

      // 1. Insertar plantillas en public.kinetix_templates
      for (const tpl of templates) {
        const { error } = await supabase.from('kinetix_templates').upsert({
          id: tpl.id,
          name: tpl.name,
          publicTitle: tpl.publicTitle || tpl.name,
          category: tpl.category || 'general',
          day: tpl.day || 1,
          exercises: tpl.exercises || [],
          isCompleted: false,
          isTemplate: true,
          scheduledDate: tpl.scheduledDate || null,
          assignedTo: tpl.assignedTo || null,
          location: tpl.location || 'Kinetix Functional Zone'
        });
        if (!error) templatesInserted++;
      }

      // 2. Insertar atletas en public.athletes
      for (const ath of athletes) {
        const res = await this.upsertAthleteCloud(ath);
        if (res.ok) athletesInserted++;
      }

      return {
        success: true,
        message: `¡Sincronización exitosa! Se sembraron ${templatesInserted} rutinas maestras y ${athletesInserted} atletas en Supabase.`,
        templatesCount: templatesInserted,
        athletesCount: athletesInserted
      };
    } catch (err: any) {
      return {
        success: false,
        message: `Error al sembrar en Supabase: ${err?.message || 'Verifica haber corrido el script SQL en Supabase primero.'}`,
        templatesCount: 0,
        athletesCount: 0
      };
    }
  }

  cloneWithProgression(workout: Workout, athleteId: string, weeks: number, incrementWeight: number, incrementReps: number): Workout[] {
      const results: Workout[] = [];
      const timestamp = Date.now();
      for (let w = 1; w <= weeks; w++) {
          const cloned: Workout = JSON.parse(JSON.stringify(workout));
          cloned.id = `meso-${athleteId}-w${w}-${timestamp}`;
          cloned.name = `${workout.name} - Sem ${w}`;
          cloned.assignedTo = athleteId;
          cloned.isTemplate = false;
          
          cloned.exercises = cloned.exercises.map(ex => {
              if (incrementWeight > 0 && ex.targetLoad) {
                  ex.targetLoad = ex.targetLoad.split(',').map(v => {
                      const num = parseFloat(v.trim().replace(/,/g, '.'));
                      return isNaN(num) || num <= 0 ? v.trim() : (num + (incrementWeight * (w - 1))).toString();
                  }).join(', ');
              }
              return ex;
          });
          results.push(cloned);
      }
      return results;
  }

  getPRs(athleteId?: string): PRRecord[] {
    try {
      if (athleteId) {
        const exercises = this.getExercises();
        const bestMap = new Map<string, PRRecord>();
        this.getAllLogs().forEach(l => {
          if (l.athleteId !== athleteId) return;
          if (
            !l.exerciseId ||
            l.exerciseId === 'kinetix-class-log' ||
            l.exerciseId === 'kinetix-session-done' ||
            l.exerciseId === 'kinetix-session-reopen'
          ) {
            return;
          }
          const w = Number(l.weight) || 0;
          const r = Number(l.reps) || 0;
          if (w <= 0 || r <= 0) return;
          const est1RM = Math.round(w * (1 + r / 30) * 10) / 10;
          const prev = bestMap.get(l.exerciseId);
          if (!prev || est1RM > prev.estimated1RM) {
            const exName = exercises.find(e => e.id === l.exerciseId)?.name || l.exerciseId;
            bestMap.set(l.exerciseId, {
              id: `pr-${athleteId}-${l.exerciseId}`,
              exerciseId: l.exerciseId,
              exerciseName: exName,
              weight: w,
              reps: r,
              estimated1RM: est1RM,
              date: this.getLogServerDateIso(l.timestamp) || ''
            });
          }
        });
        return Array.from(bestMap.values()).sort((a, b) => b.estimated1RM - a.estimated1RM);
      }
      const data = localStorage.getItem(KEYS.PRS);
      const prs: PRRecord[] = data ? JSON.parse(data) : [];
      return prs;
    } catch (e) {
      return [];
    }
  }

  savePR(pr: PRRecord) {
    const prs = this.getPRs().filter(p => p.exerciseId !== pr.exerciseId);
    prs.push(pr);
    localStorage.setItem(KEYS.PRS, JSON.stringify(prs));
  }

  getLastExerciseNote(exerciseId: string, athleteId?: string): string {
    try {
      const cacheKey = `kinetix_ex_notes_${athleteId || 'default'}`;
      const rawMap = localStorage.getItem(cacheKey);
      if (rawMap) {
        const parsed = JSON.parse(rawMap) as Record<string, string>;
        if (parsed[exerciseId]) return parsed[exerciseId];
      }
    } catch {}
    const logs = this.getAllLogs()
      .filter(
        l =>
          l.exerciseId === exerciseId &&
          l.exerciseId !== 'kinetix-session-done' &&
          l.exerciseId !== 'kinetix-session-reopen' &&
          (!athleteId || !l.athleteId || l.athleteId === athleteId) &&
          l.notes &&
          l.notes.trim()
      )
      .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
    return logs[0]?.notes?.trim() || '';
  }

  private cacheExerciseNoteLocal(exerciseId: string, note: string, athleteId?: string) {
    if (exerciseId === 'kinetix-session-done' || exerciseId === 'kinetix-session-reopen') return;
    try {
      const cacheKey = `kinetix_ex_notes_${athleteId || 'default'}`;
      const current = JSON.parse(localStorage.getItem(cacheKey) || '{}') as Record<string, string>;
      if (note.trim()) {
        current[exerciseId] = note.trim();
      } else {
        delete current[exerciseId];
      }
      const entries = Object.entries(current).slice(-100);
      localStorage.setItem(cacheKey, JSON.stringify(Object.fromEntries(entries)));
    } catch {}
  }

  async saveExerciseQuickNote(
    exerciseId: string,
    note: string,
    athleteId?: string,
    workoutId?: string,
    workoutName?: string
  ): Promise<{ ok: boolean; error?: string }> {
    const cleanNote = note.trim().slice(0, 160);
    if (!cleanNote) return { ok: false, error: 'Nota vacía' };

    this.cacheExerciseNoteLocal(exerciseId, cleanNote, athleteId);

    const todayIso = this.getServerTodayIsoSync();
    const currentLogs = this.getAllLogs();
    const existingIdx = currentLogs.findIndex(
      l =>
        l.exerciseId === exerciseId &&
        (!athleteId || !l.athleteId || l.athleteId === athleteId) &&
        this.getLogServerDateIso(l.timestamp) === todayIso
    );

    if (existingIdx >= 0) {
      currentLogs[existingIdx] = { ...currentLogs[existingIdx], notes: cleanNote };
    } else {
      currentLogs.unshift({
        exerciseId,
        setIndex: 0,
        weight: 0,
        reps: 0,
        timestamp: new Date().toISOString(),
        isPR: false,
        athleteId,
        workoutId,
        workoutName,
        notes: cleanNote
      });
    }
    localStorage.setItem(KEYS.LOG_HISTORY, JSON.stringify(currentLogs.slice(0, 250)));

    if (!isSupabaseConfigured) return { ok: true };

    try {
      const dayStart = `${todayIso}T00:00:00.000Z`;
      let findQuery = supabase
        .from('workout_logs')
        .select('id')
        .eq('exercise_id', exerciseId)
        .gte('timestamp', dayStart)
        .order('timestamp', { ascending: false })
        .limit(1);
      if (athleteId) findQuery = findQuery.eq('athlete_id', athleteId);

      const { data: existingRows } = await findQuery;
      if (existingRows && existingRows.length > 0 && existingRows[0]?.id) {
        const { error: updErr } = await supabase
          .from('workout_logs')
          .update({ notes: cleanNote })
          .eq('id', existingRows[0].id);
        if (!updErr) return { ok: true };
        return { ok: false, error: 'Ejecuta el SQL actualizado para guardar notas en workout_logs.' };
      }

      const { error: insErr } = await supabase.from('workout_logs').insert({
        athlete_id: athleteId || null,
        exercise_id: exerciseId,
        weight: 0,
        reps: 0,
        is_pr: false,
        notes: cleanNote,
        timestamp: new Date().toISOString()
      });
      if (!insErr) return { ok: true };
      return { ok: false, error: 'Ejecuta el SQL actualizado en Sistema para sincronizar notas en nube.' };
    } catch (e: any) {
      return { ok: false, error: e?.message || 'Error al guardar nota en nube' };
    }
  }

  async saveSessionLogs(logs: WorkoutLog[]): Promise<void> {
    const currentLogs = this.getAllLogs();
    const currentPRs = this.getPRs();
    const exercises = this.getExercises();
    const fallbackAthleteId = this.getUser()?.id;

    const processedLogs = logs.map(rawLog => {
      const log: WorkoutLog = {
        ...rawLog,
        athleteId: rawLog.athleteId || fallbackAthleteId,
        timestamp: rawLog.timestamp || new Date().toISOString()
      };
      const isSystemMarker = log.exerciseId === 'kinetix-session-done' || log.exerciseId === 'kinetix-session-reopen';
      if (log.notes && log.notes.trim() && !isSystemMarker) {
        this.cacheExerciseNoteLocal(log.exerciseId, log.notes.trim(), log.athleteId);
      }
      const w = Number(log.weight) || 0;
      const r = Number(log.reps) || 0;
      if (w > 0 && r > 0 && log.exerciseId !== 'kinetix-class-log' && !isSystemMarker) {
        const est1RM = Math.round(w * (1 + r / 30) * 10) / 10;
        const existingPR = currentPRs.find(p => p.exerciseId === log.exerciseId);
        
        if (!existingPR || est1RM > existingPR.estimated1RM) {
          const exName = exercises.find(e => e.id === log.exerciseId)?.name || log.exerciseId;
          const newPR: PRRecord = {
            id: `pr-${log.exerciseId}-${Date.now()}`,
            exerciseId: log.exerciseId,
            exerciseName: exName,
            weight: w,
            reps: r,
            estimated1RM: est1RM,
            date: this.getServerTodayIsoSync()
          };
          this.savePR(newPR);
          return { ...log, isPR: true };
        }
      }
      return log;
    });

    // Si hay series reales para un ejercicio hoy, elimina el marcador 0x0 previo para no acumular basura
    const realExerciseKeysToday = new Set(
      processedLogs
        .filter(l => (Number(l.weight) > 0 || Number(l.reps) > 0))
        .map(l => `${l.athleteId || ''}|${l.exerciseId}|${this.getLogServerDateIso(l.timestamp)}`)
    );
    const cleanedPrevLogs = currentLogs.filter(l => {
      if (l.exerciseId === 'kinetix-session-done' || l.exerciseId === 'kinetix-session-reopen') return true;
      const isPlaceholder = Number(l.weight) === 0 && Number(l.reps) === 0;
      if (!isPlaceholder) return true;
      const key = `${l.athleteId || ''}|${l.exerciseId}|${this.getLogServerDateIso(l.timestamp)}`;
      return !realExerciseKeysToday.has(key);
    });

    // Evita acumulación de basura en localStorage manteniendo máximo 250 logs recientes
    const trimmedLogs = [...cleanedPrevLogs, ...processedLogs]
      .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''))
      .slice(0, 250);
    localStorage.setItem(KEYS.LOG_HISTORY, JSON.stringify(trimmedLogs));

    if (isSupabaseConfigured && processedLogs.length > 0) {
      const fullRows = processedLogs.map(l => ({
        athlete_id: l.athleteId || null,
        exercise_id: l.exerciseId,
        weight: Number(l.weight) || 0,
        reps: Number(l.reps) || 0,
        is_pr: !!l.isPR,
        notes: l.notes?.trim() || null,
        timestamp: l.timestamp || new Date().toISOString()
      }));
      try {
        const { error } = await supabase.from('workout_logs').insert(fullRows);
        if (error) {
          // Fallback seguro si la columna notes aún no existe en Supabase
          const basicRows = fullRows.map(({ notes: _n, ...rest }) => rest);
          const { error: err2 } = await supabase.from('workout_logs').insert(basicRows);
          if (err2) {
            console.warn('Cloud log insert queued for WiFi retry:', err2.message);
            this.queuePendingLogs(fullRows);
          }
        }
      } catch (e: any) {
        console.warn('Cloud log insert queued for WiFi retry:', e?.message);
        this.queuePendingLogs(fullRows);
      }
    }
  }

  async syncLogsFromCloud(athleteId?: string): Promise<WorkoutLog[]> {
    await this.flushPendingCloudSync();
    const local = this.getAllLogs();
    if (!isSupabaseConfigured) return local;
    try {
      let query = supabase.from('workout_logs').select('*').order('timestamp', { ascending: false }).limit(250);
      if (athleteId) query = query.eq('athlete_id', athleteId);
      const { data, error } = await query;
      if (error || !data) return local;

      const catalog = this.getExercises();
      const idSet = new Set(catalog.map(e => e.id));
      const cloudLogs: WorkoutLog[] = data.map((row: any, idx: number) => {
        const rawExId = row.exercise_id;
        const normalizedExId =
          rawExId &&
          rawExId !== 'kinetix-class-log' &&
          rawExId !== 'kinetix-session-done' &&
          rawExId !== 'kinetix-session-reopen' &&
          !idSet.has(rawExId)
            ? this.resolveExerciseId(rawExId, undefined, catalog) || rawExId
            : rawExId;
        return {
          athleteId: row.athlete_id || undefined,
          exerciseId: normalizedExId,
          setIndex: idx,
          weight: Number(row.weight) || 0,
          reps: Number(row.reps) || 0,
          isPR: !!row.is_pr,
          notes: row.notes || undefined,
          timestamp: row.timestamp
        };
      });

      const seen = new Set(local.map(l => `${l.athleteId || ''}_${l.exerciseId}_${l.timestamp}_${l.weight}_${l.reps}`));
      const merged = [...local];
      cloudLogs.forEach(cl => {
        const sig = `${cl.athleteId || ''}_${cl.exerciseId}_${cl.timestamp}_${cl.weight}_${cl.reps}`;
        if (!seen.has(sig)) {
          seen.add(sig);
          merged.push(cl);
        }
      });
      const capped = merged
        .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''))
        .slice(0, 250);
      localStorage.setItem(KEYS.LOG_HISTORY, JSON.stringify(capped));
      return capped;
    } catch (e) {
      return local;
    }
  }

  getAllLogs(): WorkoutLog[] {
    try {
      const data = localStorage.getItem(KEYS.LOG_HISTORY);
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  }

  getMuscleStatus(): MuscleStatus[] { 
    const logs = this.getAllLogs();
    const now = Date.now();
    const hours72 = 72 * 3600 * 1000;

    const recentLogs = logs.filter(l => {
      if (l.exerciseId === 'kinetix-session-done' || l.exerciseId === 'kinetix-session-reopen') return false;
      const logTime = new Date(l.timestamp).getTime();
      return !isNaN(logTime) && (now - logTime) <= hours72;
    });

    const exercises = this.getExercises();
    const zoneSets: Record<string, number> = { Push: 0, Pull: 0, Legs: 0, Core: 0 };

    recentLogs.forEach(l => {
      const ex = exercises.find(e => e.id === l.exerciseId) || EXERCISES_DB.find(e => e.id === l.exerciseId);
      const name = (ex?.name || '').toLowerCase();
      const muscle = (ex?.muscleGroup || '').toLowerCase();

      if (muscle.includes('pecho') || muscle.includes('tríceps') || muscle.includes('hombro') || name.includes('press') || name.includes('push')) {
        zoneSets.Push += 1;
      } else if (muscle.includes('espalda') || muscle.includes('bíceps') || name.includes('pull') || name.includes('remo') || name.includes('dominada')) {
        zoneSets.Pull += 1;
      } else if (muscle.includes('pierna') || muscle.includes('glúteo') || name.includes('sentadilla') || name.includes('squat') || name.includes('prensa')) {
        zoneSets.Legs += 1;
      } else {
        zoneSets.Core += 1;
      }
    });

    const calculateStatus = (sets: number): { status: 'fatigued' | 'recovering' | 'optimal'; level: number } => {
      if (sets >= 8) return { status: 'fatigued', level: Math.max(15, 100 - sets * 7) };
      if (sets >= 3) return { status: 'recovering', level: Math.max(45, 90 - sets * 8) };
      return { status: 'optimal', level: 95 };
    };

    return [
      { zone: 'Push', ...calculateStatus(zoneSets.Push) },
      { zone: 'Pull', ...calculateStatus(zoneSets.Pull) },
      { zone: 'Legs', ...calculateStatus(zoneSets.Legs) },
      { zone: 'Core', ...calculateStatus(zoneSets.Core) }
    ];
  }

  getLocalTodayIso(date: Date = new Date()): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  formatDateInServerTz(date: Date = new Date(), timeZone = 'America/Mexico_City'): string {
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).format(date);
    } catch {
      return this.getLocalTodayIso(date);
    }
  }

  getServerTodayIsoSync(): string {
    return this.cachedServerDate?.date || this.formatDateInServerTz(new Date());
  }

  getLogServerDateIso(timestamp?: string): string {
    if (!timestamp) return '';
    const d = new Date(timestamp);
    if (isNaN(d.getTime())) return String(timestamp).slice(0, 10);
    return this.formatDateInServerTz(d);
  }

  async fetchServerTodayIso(force = false): Promise<string> {
    if (!force && this.cachedServerDate && Date.now() - this.cachedServerDate.fetchedAt < 60_000) {
      return this.cachedServerDate.date;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    try {
      const res = await fetch('/api/health', { signal: controller.signal, cache: 'no-store' });
      const headerDate = res.headers.get('date');
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        if (typeof data?.serverDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.serverDate)) {
          this.cachedServerDate = { date: data.serverDate, fetchedAt: Date.now() };
          return data.serverDate;
        }
        if (typeof data?.serverIso === 'string') {
          const parsed = new Date(data.serverIso);
          if (!isNaN(parsed.getTime())) {
            const tzDate = this.formatDateInServerTz(parsed, data.timeZone || 'America/Mexico_City');
            this.cachedServerDate = { date: tzDate, fetchedAt: Date.now() };
            return tzDate;
          }
        }
      }
      if (headerDate) {
        const parsedHeader = new Date(headerDate);
        if (!isNaN(parsedHeader.getTime())) {
          const tzDate = this.formatDateInServerTz(parsedHeader);
          this.cachedServerDate = { date: tzDate, fetchedAt: Date.now() };
          return tzDate;
        }
      }
    } catch {
      // Fallback silencioso a conversión segura en TZ del servidor
    } finally {
      clearTimeout(timer);
    }
    const fallback = this.formatDateInServerTz(new Date());
    this.cachedServerDate = { date: fallback, fetchedAt: Date.now() };
    return fallback;
  }

  isMembershipExpired(user: User, referenceDateIso?: string): boolean {
    if (!user || user.role !== 'client' || user.isUnlimited) return false;
    const isDemo = user.email?.toLowerCase().endsWith('@demo.com') || user.name?.toLowerCase().includes('(demo)');
    if (isDemo || !user.cycleEndDate) return false;
    const normalizedEnd = String(user.cycleEndDate).trim().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(normalizedEnd)) return false;
    const todayIso = referenceDateIso || this.getServerTodayIsoSync();
    return normalizedEnd < todayIso;
  }

  private getTodayLockTimeline(athleteId: string, workoutId?: string) {
    const todayStr = this.getServerTodayIsoSync();
    const allLogs = this.getAllLogs();
    let latestDoneTs = 0;
    let latestReopenTs = 0;

    allLogs.forEach(l => {
      if (l.athleteId !== athleteId) return;
      if (this.getLogServerDateIso(l.timestamp) !== todayStr) return;
      const ms = new Date(l.timestamp).getTime() || 0;
      if (l.exerciseId === 'kinetix-session-reopen') {
        if (ms > latestReopenTs) latestReopenTs = ms;
        return;
      }
      if (l.exerciseId === 'kinetix-session-done') {
        const matchesWorkout =
          !workoutId ||
          !l.notes ||
          !l.notes.includes('[SESSION_DONE:') ||
          l.notes.includes(`[SESSION_DONE:${workoutId}:`);
        if (matchesWorkout && ms > latestDoneTs) latestDoneTs = ms;
        return;
      }
      const isRealSet = Number(l.weight) > 0 || Number(l.reps) > 0 || l.exerciseId === 'kinetix-class-log';
      if (isRealSet && ms > latestDoneTs) {
        latestDoneTs = ms;
      }
    });

    if (localStorage.getItem(`kinetix_reopened_${athleteId}`) === todayStr) {
      const localReopenMs = Number(localStorage.getItem(`kinetix_reopened_ts_${athleteId}`) || 0);
      if (localReopenMs > latestReopenTs) latestReopenTs = localReopenMs;
    }

    const lockedId = localStorage.getItem(`kinetix_locked_${athleteId}_${todayStr}`);
    if (lockedId && (!workoutId || lockedId === workoutId)) {
      const localLockMs = Number(localStorage.getItem(`kinetix_locked_ts_${athleteId}_${todayStr}`) || Date.now());
      if (localLockMs > latestDoneTs) latestDoneTs = localLockMs;
    }

    return { todayStr, latestDoneTs, latestReopenTs };
  }

  isSessionComplete(workoutId: string, athleteId?: string): boolean {
    if (athleteId) {
      const { latestDoneTs, latestReopenTs } = this.getTodayLockTimeline(athleteId, workoutId);
      if (latestDoneTs > 0 && latestDoneTs >= latestReopenTs) return true;
      if (latestReopenTs > latestDoneTs) return false;
      return false;
    }
    try {
      const data = localStorage.getItem(KEYS.COMPLETED_SESSIONS);
      const list = data ? JSON.parse(data) : [];
      return Array.isArray(list) && list.includes(workoutId);
    } catch {
      return false;
    }
  }

  isSessionReopenedByCoach(athleteId: string): boolean {
    const { latestDoneTs, latestReopenTs } = this.getTodayLockTimeline(athleteId);
    if (latestReopenTs > 0 && latestReopenTs > latestDoneTs) return true;
    const todayStr = this.getServerTodayIsoSync();
    return localStorage.getItem(`kinetix_reopened_${athleteId}`) === todayStr && latestDoneTs === 0;
  }

  async markSessionComplete(workoutId: string, athleteId?: string, sessionFeedback?: SessionFeedback): Promise<void> {
    const todayStr = this.getServerTodayIsoSync();
    const nowIso = new Date().toISOString();
    const nowMs = Date.now();
    if (athleteId) {
      localStorage.removeItem(`kinetix_reopened_${athleteId}`);
      localStorage.removeItem(`kinetix_reopened_ts_${athleteId}`);
      localStorage.setItem(`kinetix_locked_${athleteId}_${todayStr}`, workoutId);
      localStorage.setItem(`kinetix_locked_ts_${athleteId}_${todayStr}`, String(nowMs));
    }
    try {
      const data = localStorage.getItem(KEYS.COMPLETED_SESSIONS);
      const list = data ? JSON.parse(data) : [];
      if (!list.includes(workoutId)) {
        list.push(workoutId);
        localStorage.setItem(KEYS.COMPLETED_SESSIONS, JSON.stringify(list));
      }
    } catch {}

    if (athleteId) {
      const doneMarker: WorkoutLog = {
        athleteId,
        exerciseId: 'kinetix-session-done',
        setIndex: 0,
        weight: 0,
        reps: 0,
        timestamp: nowIso,
        isPR: false,
        workoutId,
        notes: `[SESSION_DONE:${workoutId}:${todayStr}]`,
        feedback: sessionFeedback
      };
      const prevLogs = this.getAllLogs().filter(
        l =>
          !(
            l.athleteId === athleteId &&
            this.getLogServerDateIso(l.timestamp) === todayStr &&
            (l.exerciseId === 'kinetix-session-done' || l.exerciseId === 'kinetix-session-reopen')
          )
      );
      localStorage.setItem(KEYS.LOG_HISTORY, JSON.stringify([doneMarker, ...prevLogs].slice(0, 250)));
      await this.markSessionOpenCompleted(athleteId, workoutId, sessionFeedback);

      if (isSupabaseConfigured) {
        try {
          const fullRow = {
            athlete_id: athleteId,
            exercise_id: 'kinetix-session-done',
            weight: 0,
            reps: 0,
            is_pr: false,
            notes: doneMarker.notes,
            timestamp: nowIso
          };
          const { error } = await supabase.from('workout_logs').insert(fullRow);
          if (error) {
            const { notes: _n, ...basicRow } = fullRow;
            await supabase.from('workout_logs').insert(basicRow);
          }
        } catch (e) {
          console.warn('Error sincronizando bloqueo de sesión:', e);
        }
      }
    }
  }

  async reopenSessionForAthlete(athleteId: string, workoutId?: string): Promise<void> {
    const todayStr = this.getServerTodayIsoSync();
    const nowIso = new Date().toISOString();
    const nowMs = Date.now();
    localStorage.setItem(`kinetix_reopened_${athleteId}`, todayStr);
    localStorage.setItem(`kinetix_reopened_ts_${athleteId}`, String(nowMs));
    localStorage.removeItem(`kinetix_locked_${athleteId}_${todayStr}`);
    localStorage.removeItem(`kinetix_locked_ts_${athleteId}_${todayStr}`);
    if (workoutId) {
      try {
        const data = localStorage.getItem(KEYS.COMPLETED_SESSIONS);
        const list: string[] = data ? JSON.parse(data) : [];
        localStorage.setItem(KEYS.COMPLETED_SESSIONS, JSON.stringify(list.filter(id => id !== workoutId)));
      } catch {}
    }

    const reopenMarker: WorkoutLog = {
      athleteId,
      exerciseId: 'kinetix-session-reopen',
      setIndex: 0,
      weight: 0,
      reps: 0,
      timestamp: nowIso,
      isPR: false,
      workoutId,
      notes: `[SESSION_REOPEN:${todayStr}]`
    };
    const filteredLocal = this.getAllLogs().filter(
      l =>
        !(
          l.athleteId === athleteId &&
          this.getLogServerDateIso(l.timestamp) === todayStr &&
          l.exerciseId === 'kinetix-session-done'
        )
    );
    localStorage.setItem(KEYS.LOG_HISTORY, JSON.stringify([reopenMarker, ...filteredLocal].slice(0, 250)));

    if (isSupabaseConfigured) {
      try {
        const windowStart = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
        await supabase
          .from('workout_logs')
          .delete()
          .eq('athlete_id', athleteId)
          .eq('exercise_id', 'kinetix-session-done')
          .gte('timestamp', windowStart);

        const fullRow = {
          athlete_id: athleteId,
          exercise_id: 'kinetix-session-reopen',
          weight: 0,
          reps: 0,
          is_pr: false,
          notes: reopenMarker.notes,
          timestamp: nowIso
        };
        const { error } = await supabase.from('workout_logs').insert(fullRow);
        if (error) {
          const { notes: _n, ...basicRow } = fullRow;
          await supabase.from('workout_logs').insert(basicRow);
        }
      } catch (e) {
        console.warn('Error sincronizando desbloqueo en Supabase:', e);
      }
    }
  }

  getLastPerformance(exId: string, athleteId?: string) {
      const logs = this.getAllLogs()
        .filter(
          l =>
            l.exerciseId === exId &&
            l.exerciseId !== 'kinetix-session-done' &&
            l.exerciseId !== 'kinetix-session-reopen' &&
            (!athleteId || !l.athleteId || l.athleteId === athleteId) &&
            (Number(l.weight) > 0 || Number(l.reps) > 0)
        )
        .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
      return logs.length > 0 ? { weight: Number(logs[0].weight) || 0, reps: Number(logs[0].reps) || 0 } : null;
  }

  getAiBlueprints(): AiBlueprint[] { 
    return JSON.parse(localStorage.getItem(KEYS.AI_BLUEPRINTS) || '[]'); 
  }
  saveAiBlueprint(b: AiBlueprint) { 
    const old = this.getAiBlueprints(); 
    localStorage.setItem(KEYS.AI_BLUEPRINTS, JSON.stringify([b, ...old])); 
  }
  deleteAiBlueprint(id: string) {
    const old = this.getAiBlueprints();
    localStorage.setItem(KEYS.AI_BLUEPRINTS, JSON.stringify(old.filter(x => x.id !== id)));
  }
  getAiPrompts(): string[] { 
    return JSON.parse(localStorage.getItem(KEYS.AI_PROMPT_HISTORY) || '[]'); 
  }
  saveAiPrompt(p: string) { 
    const old = this.getAiPrompts(); 
    localStorage.setItem(KEYS.AI_PROMPT_HISTORY, JSON.stringify([p, ...old].slice(0,15))); 
  }

  saveSystemConfig(config: any) {
      localStorage.setItem(KEYS.SYSTEM_CONFIG, JSON.stringify(config));
  }

  getStorageUsage() {
      let total = 0;
      for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key) total += (localStorage.getItem(key)?.length || 0);
      }
      const usedKB = Math.round(total / 1024);
      const percentage = Math.min(Math.round((total / (5 * 1024 * 1024)) * 100), 100);
      return { usedKB, percentage };
  }

  createBackup(): string {
      const data: Record<string, string> = {};
      for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && key.startsWith('kinetix_')) {
              data[key] = localStorage.getItem(key) || '';
          }
      }
      return JSON.stringify(data);
  }

  restoreBackup(json: string): boolean {
      try {
          const data = JSON.parse(json);
          Object.entries(data).forEach(([key, val]) => {
              if (key.startsWith('kinetix_')) {
                  localStorage.setItem(key, val as string);
              }
          });
          return true;
      } catch (e) {
          return false;
      }
  }

  cleanupStaleData(): { removedKeys: number; removedTemplates: number } {
    const todayStr = this.getLocalTodayIso();
    let removedKeys = 0;
    let removedTemplates = 0;

    try {
      const keysToDelete: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key) continue;
        if (key.startsWith('kinetix_locked_') && !key.endsWith(`_${todayStr}`)) {
          keysToDelete.push(key);
        } else if (key === KEYS.AI_PROMPT_HISTORY || key === KEYS.AI_BLUEPRINTS || key.startsWith('kinetix_coach_directive_v2_')) {
          keysToDelete.push(key);
        }
      }
      keysToDelete.forEach(k => localStorage.removeItem(k));
      removedKeys = keysToDelete.length;

      // Limpiar instancias temporales vacías antiguas (class-*) o duplicadas > 14 días atrás
      const cutoffDate = new Date(Date.now() - 14 * 86400000);
      const cutoffIso = this.getLocalTodayIso(cutoffDate);
      const rawTpls = localStorage.getItem(KEYS.WORKOUT_TEMPLATES);
      if (rawTpls) {
        const parsed: Workout[] = JSON.parse(rawTpls);
        const cleaned = parsed.filter(t => {
          const isOldInstance = t.isTemplate === false && t.scheduledDate && t.scheduledDate < cutoffIso && (!t.exercises || t.exercises.length === 0);
          if (isOldInstance) removedTemplates++;
          return !isOldInstance;
        });
        if (removedTemplates > 0) {
          localStorage.setItem(KEYS.WORKOUT_TEMPLATES, JSON.stringify(cleaned));
        }
      }

      // Limpiar eventos de calendario de hace más de 60 días para no saturar navegador
      const calCutoff = this.getLocalTodayIso(new Date(Date.now() - 60 * 86400000));
      const rawCal = localStorage.getItem(KEYS.CALENDAR);
      if (rawCal) {
        const calEvents = JSON.parse(rawCal);
        if (Array.isArray(calEvents)) {
          const recentCal = calEvents.filter((e: any) => {
            const d = String(e?.start || '').slice(0, 10);
            return !d || d >= calCutoff;
          });
          if (recentCal.length < calEvents.length) {
            localStorage.setItem(KEYS.CALENDAR, JSON.stringify(recentCal));
          }
        }
      }

      // Mantener tope de 250 logs locales
      const rawLogs = localStorage.getItem(KEYS.LOG_HISTORY);
      if (rawLogs) {
        const parsedLogs = JSON.parse(rawLogs);
        if (Array.isArray(parsedLogs) && parsedLogs.length > 250) {
          localStorage.setItem(KEYS.LOG_HISTORY, JSON.stringify(parsedLogs.slice(0, 250)));
        }
      }
      // Auto-reparar IDs de ejercicios heredados (ej. ch-1 -> ch-01) en rutinas e historial locales
      this.repairLocalLegacyExerciseRefs();
    } catch {
      // Ignore cleanup errors
    }

    return { removedKeys, removedTemplates };
  }

  private stripUnavailableName(name?: string): string {
    const raw = String(name || '').trim();
    const match = raw.match(/^Ejercicio no disponible\s*\((.+)\)$/i);
    if (match) return match[1].trim();
    if (/^Ejercicio no disponible$/i.test(raw)) return '';
    return raw;
  }

  private formatUnavailableName(name?: string, fallbackId?: string): string {
    const clean = this.stripUnavailableName(name);
    if (clean) return `Ejercicio no disponible (${clean})`;
    if (fallbackId) return `Ejercicio no disponible (${fallbackId})`;
    return 'Ejercicio no disponible';
  }

  private repairTemplateExerciseRefs(
    tpl: Workout,
    catalog: Exercise[],
    options?: { markUnresolved?: boolean }
  ): { workout: Workout; changed: boolean; repairedCount: number; markedCount: number } {
    const idMap = new Map(catalog.map(e => [e.id, e]));
    const firstDefaultCue = (idMap.get('ch-01')?.technique || '').trim();
    let changed = false;
    let repairedCount = 0;
    let markedCount = 0;
    const exList = Array.isArray(tpl.exercises) ? tpl.exercises : [];

    const repairedExercises = exList.map(block => {
      if (!block) return block;
      let nextBlock: WorkoutExercise = { ...block };

      if (block.exerciseId) {
        if (idMap.has(block.exerciseId)) {
          const matchedEx = idMap.get(block.exerciseId);
          if (block.isUnavailable || /^Ejercicio no disponible/i.test(block.name || '')) {
            const cleanName = this.stripUnavailableName(block.name) || matchedEx?.name || block.name;
            delete nextBlock.isUnavailable;
            nextBlock.name = cleanName;
            changed = true;
          }
          if (this.shouldUpgradeVideoUrl(block.exerciseId, nextBlock.videoUrl, matchedEx?.videoUrl)) {
            nextBlock.videoUrl = matchedEx!.videoUrl;
            changed = true;
          }
          if (matchedEx?.technique) {
            const trimmedCue = (nextBlock.coachCue || '').trim();
            const isInheritedDefaultBug =
              matchedEx.id !== 'ch-01' &&
              !!firstDefaultCue &&
              trimmedCue === firstDefaultCue;
            if (!trimmedCue || isInheritedDefaultBug) {
              nextBlock.coachCue = matchedEx.technique;
              changed = true;
            }
          }
        } else {
          const resolved = this.resolveExerciseId(block.exerciseId, block.name, catalog);
          if (resolved) {
            const matchedEx = idMap.get(resolved);
            nextBlock.exerciseId = resolved;
            nextBlock.name = this.stripUnavailableName(block.name) || matchedEx?.name || block.name;
            if (this.shouldUpgradeVideoUrl(resolved, nextBlock.videoUrl, matchedEx?.videoUrl)) {
              nextBlock.videoUrl = matchedEx!.videoUrl;
            }
            if (matchedEx?.technique) {
              const trimmedCue = (nextBlock.coachCue || '').trim();
              const isInheritedDefaultBug =
                matchedEx.id !== 'ch-01' &&
                !!firstDefaultCue &&
                trimmedCue === firstDefaultCue;
              if (!trimmedCue || isInheritedDefaultBug) {
                nextBlock.coachCue = matchedEx.technique;
              }
            }
            delete nextBlock.isUnavailable;
            changed = true;
            repairedCount++;
          } else if (options?.markUnresolved) {
            const unavailName = this.formatUnavailableName(block.name, block.exerciseId);
            if (!nextBlock.isUnavailable || nextBlock.name !== unavailName) {
              nextBlock.isUnavailable = true;
              nextBlock.name = unavailName;
              changed = true;
              markedCount++;
            }
          }
        }
      }

      if (block.pair?.exerciseId) {
        if (idMap.has(block.pair.exerciseId)) {
          const matchedPair = idMap.get(block.pair.exerciseId);
          const cleanPairName = /^Ejercicio no disponible/i.test(block.pair.name || '')
            ? (this.stripUnavailableName(block.pair.name) || matchedPair?.name || block.pair.name)
            : block.pair.name;
          const upgradePairVideo = this.shouldUpgradeVideoUrl(block.pair.exerciseId, block.pair.videoUrl, matchedPair?.videoUrl);
          if (cleanPairName !== block.pair.name || upgradePairVideo) {
            nextBlock.pair = {
              ...block.pair,
              name: cleanPairName,
              ...(upgradePairVideo ? { videoUrl: matchedPair!.videoUrl } : {})
            };
            changed = true;
          }
        } else {
          const resolvedPair = this.resolveExerciseId(block.pair.exerciseId, block.pair.name, catalog);
          if (resolvedPair) {
            const matchedPair = idMap.get(resolvedPair);
            nextBlock.pair = {
              ...block.pair,
              exerciseId: resolvedPair,
              name: this.stripUnavailableName(block.pair.name) || matchedPair?.name || block.pair.name,
              videoUrl: this.shouldUpgradeVideoUrl(resolvedPair, block.pair.videoUrl, matchedPair?.videoUrl)
                ? matchedPair?.videoUrl
                : block.pair.videoUrl
            };
            changed = true;
            repairedCount++;
          } else if (options?.markUnresolved) {
            const unavailPair = this.formatUnavailableName(block.pair.name, block.pair.exerciseId);
            if (block.pair.name !== unavailPair) {
              nextBlock.pair = { ...block.pair, name: unavailPair };
              changed = true;
              markedCount++;
            }
          }
        }
      }

      if (Array.isArray(block.supersetChain)) {
        let chainChanged = false;
        const nextChain = block.supersetChain.map(item => {
          if (!item?.exerciseId) return item;
          if (idMap.has(item.exerciseId)) {
            const matchedItem = idMap.get(item.exerciseId);
            const cleanItemName = /^Ejercicio no disponible/i.test(item.name || '')
              ? (this.stripUnavailableName(item.name) || matchedItem?.name || item.name)
              : item.name;
            const upgradeItemVideo = this.shouldUpgradeVideoUrl(item.exerciseId, item.videoUrl, matchedItem?.videoUrl);
            if (cleanItemName !== item.name || upgradeItemVideo) {
              chainChanged = true;
              return {
                ...item,
                name: cleanItemName,
                ...(upgradeItemVideo ? { videoUrl: matchedItem!.videoUrl } : {})
              };
            }
            return item;
          }
          const resolvedItem = this.resolveExerciseId(item.exerciseId, item.name, catalog);
          if (resolvedItem) {
            const matchedItem = idMap.get(resolvedItem);
            chainChanged = true;
            repairedCount++;
            return {
              ...item,
              exerciseId: resolvedItem,
              name: this.stripUnavailableName(item.name) || matchedItem?.name || item.name,
              videoUrl: this.shouldUpgradeVideoUrl(resolvedItem, item.videoUrl, matchedItem?.videoUrl)
                ? matchedItem?.videoUrl
                : item.videoUrl
            };
          } else if (options?.markUnresolved) {
            const unavailItem = this.formatUnavailableName(item.name, item.exerciseId);
            if (item.name !== unavailItem) {
              chainChanged = true;
              markedCount++;
              return { ...item, name: unavailItem };
            }
          }
          return item;
        });
        if (chainChanged) {
          nextBlock.supersetChain = nextChain;
          changed = true;
        }
      }

      return nextBlock;
    });

    return {
      workout: changed ? { ...tpl, exercises: repairedExercises } : tpl,
      changed,
      repairedCount,
      markedCount
    };
  }

  repairLocalLegacyExerciseRefs(options?: { markUnresolved?: boolean }): {
    repairedTemplates: number;
    repairedLocalLogs: number;
    markedUnavailable: number;
  } {
    let repairedTemplates = 0;
    let repairedLocalLogs = 0;
    let markedUnavailable = 0;
    const catalog = this.getExercises();
    const idSet = new Set(catalog.map(e => e.id));

    try {
      const rawTpls = localStorage.getItem(KEYS.WORKOUT_TEMPLATES);
      if (rawTpls) {
        const parsed: Workout[] = JSON.parse(rawTpls);
        if (Array.isArray(parsed)) {
          let tplListModified = false;
          const next = parsed.map(t => {
            if (!t || isSystemTemplateRow(t.id)) return t;
            const res = this.repairTemplateExerciseRefs(t, catalog, options);
            if (res.changed) {
              tplListModified = true;
              if (res.repairedCount > 0) repairedTemplates++;
              markedUnavailable += res.markedCount;
            }
            return res.workout;
          });
          if (tplListModified) {
            localStorage.setItem(KEYS.WORKOUT_TEMPLATES, JSON.stringify(next));
          }
        }
      }

      const rawLogs = localStorage.getItem(KEYS.LOG_HISTORY);
      if (rawLogs) {
        const parsedLogs: WorkoutLog[] = JSON.parse(rawLogs);
        if (Array.isArray(parsedLogs)) {
          const nextLogs = parsedLogs.map(l => {
            if (
              l?.exerciseId &&
              l.exerciseId !== 'kinetix-class-log' &&
              l.exerciseId !== 'kinetix-session-done' &&
              l.exerciseId !== 'kinetix-session-reopen' &&
              !idSet.has(l.exerciseId)
            ) {
              const resolved = this.resolveExerciseId(l.exerciseId, undefined, catalog);
              if (resolved) {
                repairedLocalLogs++;
                return { ...l, exerciseId: resolved };
              }
            }
            return l;
          });
          if (repairedLocalLogs > 0) {
            localStorage.setItem(KEYS.LOG_HISTORY, JSON.stringify(nextLogs));
          }
        }
      }
    } catch {}

    return { repairedTemplates, repairedLocalLogs, markedUnavailable };
  }

  async autoRepairOrphanExercises(options?: {
    markUnresolved?: boolean;
    cloud?: boolean;
  }): Promise<AutoRepairResult> {
    if (options?.cloud !== false && isSupabaseConfigured) {
      await this.syncExercisesFromCloud();
    }

    const catalog = this.getExercises();
    const idSet = new Set(catalog.map(e => e.id));
    const localRes = this.repairLocalLegacyExerciseRefs({ markUnresolved: !!options?.markUnresolved });

    let repairedCloudTemplates = 0;
    let repairedCloudLogs = 0;
    let markedCloud = 0;
    let cloudSynced = false;

    if (isSupabaseConfigured && options?.cloud !== false) {
      try {
        const [tplRes, logRes] = await Promise.all([
          supabase.from('kinetix_templates').select('*'),
          supabase.from('workout_logs').select('id, exercise_id').order('timestamp', { ascending: false }).limit(1000)
        ]);

        if (!tplRes.error && Array.isArray(tplRes.data)) {
          for (const rawTpl of tplRes.data as Workout[]) {
            if (!rawTpl || isSystemTemplateRow(rawTpl.id)) continue;
            const res = this.repairTemplateExerciseRefs(rawTpl, catalog, { markUnresolved: !!options?.markUnresolved });
            if (res.changed) {
              const { error } = await supabase
                .from('kinetix_templates')
                .upsert(this.toCloudTemplatePayload(res.workout));
              if (!error) {
                if (res.repairedCount > 0) repairedCloudTemplates++;
                markedCloud += res.markedCount;
              }
            }
          }
        }

        if (!logRes.error && Array.isArray(logRes.data)) {
          const logsByTargetId = new Map<string, string[]>();
          for (const row of logRes.data as Array<{ id: string; exercise_id: string }>) {
            const exId = row?.exercise_id || '';
            if (
              exId &&
              exId !== 'kinetix-class-log' &&
              exId !== 'kinetix-session-done' &&
              exId !== 'kinetix-session-reopen' &&
              !idSet.has(exId)
            ) {
              const resolved = this.resolveExerciseId(exId, undefined, catalog);
              if (resolved) {
                const list = logsByTargetId.get(resolved) || [];
                list.push(String(row.id));
                logsByTargetId.set(resolved, list);
              }
            }
          }
          for (const [targetExId, ids] of logsByTargetId.entries()) {
            for (let i = 0; i < ids.length; i += 50) {
              const chunk = ids.slice(i, i + 50);
              const { error } = await supabase.from('workout_logs').update({ exercise_id: targetExId }).in('id', chunk);
              if (!error) repairedCloudLogs += chunk.length;
            }
          }
        }

        if (repairedCloudTemplates > 0 || markedCloud > 0) {
          await this.syncTemplatesFromCloud();
        }
        if (repairedCloudLogs > 0) {
          await this.syncLogsFromCloud();
        }
        cloudSynced = true;
      } catch (e) {
        console.warn('Auto-repair cloud fallback:', e);
      }
    }

    const markedUnavailable = localRes.markedUnavailable + markedCloud;
    const totalRepaired =
      localRes.repairedTemplates +
      repairedCloudTemplates +
      localRes.repairedLocalLogs +
      repairedCloudLogs;

    return {
      repairedLocalTemplates: localRes.repairedTemplates,
      repairedCloudTemplates,
      repairedLocalLogs: localRes.repairedLocalLogs,
      repairedCloudLogs,
      markedUnavailable,
      totalRepaired,
      cloudSynced
    };
  }

  getAthleteIntegritySummary(
    athleteId: string,
    ctx?: {
      exercises?: Exercise[];
      templates?: Workout[];
      logs?: WorkoutLog[];
      calendar?: CalendarEvent[];
    }
  ): AthleteIntegritySummary {
    const exercises = ctx?.exercises || this.getExercises();
    const exerciseIdSet = new Set<string>([
      ...exercises.map(e => e.id),
      ...EXERCISES_DB.map(e => e.id)
    ]);
    const logs = ctx?.logs || this.getAllLogs();
    const templates: Workout[] =
      ctx?.templates ||
      (() => {
        try {
          return JSON.parse(localStorage.getItem(KEYS.WORKOUT_TEMPLATES) || '[]');
        } catch {
          return [];
        }
      })();
    const calendar: CalendarEvent[] =
      ctx?.calendar ||
      (() => {
        try {
          const parsed = JSON.parse(localStorage.getItem(KEYS.CALENDAR) || '[]');
          return Array.isArray(parsed) ? parsed : [];
        } catch {
          return [];
        }
      })();

    const details: string[] = [];
    const seenOrphanLogIds = new Set<string>();
    let orphanLogsCount = 0;
    let orphanRoutinesCount = 0;
    let emptyRoutinesCount = 0;
    let repairableCount = 0;

    logs.forEach(l => {
      if (l.athleteId !== athleteId) return;
      const exId = l.exerciseId || '';
      if (
        !exId ||
        exId === 'kinetix-class-log' ||
        exId === 'kinetix-session-done' ||
        exId === 'kinetix-session-reopen'
      ) {
        return;
      }
      if (!exerciseIdSet.has(exId) && !seenOrphanLogIds.has(exId)) {
        seenOrphanLogIds.add(exId);
        orphanLogsCount++;
        const resolved = this.resolveExerciseId(exId, undefined, exercises);
        if (resolved) {
          repairableCount++;
          details.push(`Histórico con ID legado "${exId}" (auto-reparable → ${resolved}).`);
        } else {
          details.push(`Histórico con ejercicio huérfano "${exId}".`);
        }
      }
    });

    const athleteCalendarTplIds = new Set(
      calendar
        .filter(e => Array.isArray(e.athleteIds) && e.athleteIds.includes(athleteId) && e.workoutTemplateId)
        .map(e => String(e.workoutTemplateId))
    );

    const seenRoutineIssues = new Set<string>();
    const todayStr = this.getServerTodayIsoSync();

    templates.forEach(tpl => {
      if (!tpl || isSystemTemplateRow(tpl.id)) return;
      const belongsToAthlete = tpl.assignedTo === athleteId || athleteCalendarTplIds.has(tpl.id);
      if (!belongsToAthlete) return;

      const blocks = Array.isArray(tpl.exercises) ? tpl.exercises : [];
      const schedDate = tpl.scheduledDate ? String(tpl.scheduledDate).slice(0, 10) : '';
      if (tpl.isTemplate === false && blocks.length === 0 && (!schedDate || schedDate >= todayStr)) {
        emptyRoutinesCount++;
        details.push(`Sesión asignada sin ejercicios: "${tpl.name || tpl.id}".`);
      }

      blocks.forEach(block => {
        if (block?.exerciseId && (block.isUnavailable || !exerciseIdSet.has(block.exerciseId))) {
          const sig = `${tpl.id}:A:${block.exerciseId}`;
          if (!seenRoutineIssues.has(sig)) {
            seenRoutineIssues.add(sig);
            orphanRoutinesCount++;
            const resolved = this.resolveExerciseId(block.exerciseId, block.name, exercises);
            if (resolved) {
              repairableCount++;
              details.push(`Rutina "${tpl.name}": "${block.name || block.exerciseId}" reparable → ${resolved}.`);
            } else {
              details.push(`Rutina "${tpl.name}": "${block.name || block.exerciseId}" no disponible en biblioteca.`);
            }
          }
        }
        if (block?.pair?.exerciseId && !exerciseIdSet.has(block.pair.exerciseId)) {
          const sig = `${tpl.id}:B:${block.pair.exerciseId}`;
          if (!seenRoutineIssues.has(sig)) {
            seenRoutineIssues.add(sig);
            orphanRoutinesCount++;
            const resolved = this.resolveExerciseId(block.pair.exerciseId, block.pair.name, exercises);
            if (resolved) {
              repairableCount++;
              details.push(`Rutina "${tpl.name}" (B): "${block.pair.name || block.pair.exerciseId}" reparable.`);
            } else {
              details.push(`Rutina "${tpl.name}" (B): "${block.pair.name || block.pair.exerciseId}" no disponible.`);
            }
          }
        }
        if (Array.isArray(block?.supersetChain)) {
          block.supersetChain.forEach((sub, idx) => {
            if (sub?.exerciseId && !exerciseIdSet.has(sub.exerciseId)) {
              const sig = `${tpl.id}:C${idx}:${sub.exerciseId}`;
              if (!seenRoutineIssues.has(sig)) {
                seenRoutineIssues.add(sig);
                orphanRoutinesCount++;
                const resolved = this.resolveExerciseId(sub.exerciseId, sub.name, exercises);
                if (resolved) repairableCount++;
                details.push(`Rutina "${tpl.name}" (C+): "${sub.name || sub.exerciseId}" sin vínculo en biblioteca.`);
              }
            }
          });
        }
      });
    });

    const totalIssues = orphanLogsCount + orphanRoutinesCount + emptyRoutinesCount;
    return {
      athleteId,
      orphanLogsCount,
      orphanRoutinesCount,
      emptyRoutinesCount,
      repairableCount,
      totalIssues,
      details
    };
  }

  async runIntegrityScan(): Promise<IntegrityScanReport> {
    // Auto-reparación preventiva antes de auditar para vincular IDs legados (ej. ch-1 -> ch-01, ch-5 -> ch-06)
    const autoRepair = await this.autoRepairOrphanExercises({ markUnresolved: false, cloud: true });
    const autoRepairedOnScan = autoRepair.totalRepaired;

    const todayStr = this.getServerTodayIsoSync();
    const cutoff30d = this.formatDateInServerTz(new Date(Date.now() - 30 * 86400000));
    const exercises = this.getExercises();
    const exerciseIdSet = new Set([
      ...exercises.map(e => e.id),
      ...EXERCISES_DB.map(e => e.id)
    ]);

    const localAthletes = this.getAthletes();
    const localTemplates: Workout[] = (() => {
      try {
        return JSON.parse(localStorage.getItem(KEYS.WORKOUT_TEMPLATES) || '[]');
      } catch {
        return [];
      }
    })();
    const localCalendar: any[] = (() => {
      try {
        const parsed = JSON.parse(localStorage.getItem(KEYS.CALENDAR) || '[]');
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    })();
    const localLogs = this.getAllLogs();

    let cloudChecked = false;
    let cloudTemplates: Workout[] = [];
    let cloudCalendar: any[] = [];
    let cloudLogs: any[] = [];
    let cloudAthletes: any[] = [];

    if (isSupabaseConfigured) {
      try {
        const [tplRes, calRes, logRes, athRes] = await Promise.all([
          supabase.from('kinetix_templates').select('id, name, isTemplate, scheduledDate, assignedTo, exercises'),
          supabase.from('kinetix_calendar').select('id, title, start_at, athlete_ids, workout_template_id'),
          supabase.from('workout_logs').select('id, athlete_id, exercise_id, weight, reps, notes, timestamp').order('timestamp', { ascending: false }).limit(500),
          supabase.from('athletes').select('id, name')
        ]);
        if (!tplRes.error && !calRes.error) {
          cloudChecked = true;
          cloudTemplates = Array.isArray(tplRes.data) ? (tplRes.data as Workout[]) : [];
          cloudCalendar = Array.isArray(calRes.data) ? calRes.data : [];
          cloudLogs = Array.isArray(logRes.data) ? logRes.data : [];
          cloudAthletes = Array.isArray(athRes.data) ? athRes.data : [];
        }
      } catch (e) {
        console.warn('Integrity scan cloud fallback:', e);
      }
    }

    const findings: IntegrityFinding[] = [];
    const cleanableTemplateIds = new Set<string>();
    const cleanableCalendarIds = new Set<string>();
    const cleanableCloudLogIds = new Set<string>();
    const cleanableLocalKeys: string[] = [];
    const repairableTemplatesMap = new Map<string, Workout>();
    const repairableCloudLogs: Array<{ id: string; exercise_id: string }> = [];

    let trashSessionsCount = 0;
    let orphanExercisesCount = 0;
    let unavailableExercisesCount = 0;
    let orphanCalendarCount = 0;
    let stale30dCount = 0;
    let repairableCount = 0;

    // 1. Llaves locales obsoletas en localStorage
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (key.startsWith('kinetix_locked_') && !key.endsWith(`_${todayStr}`)) {
        cleanableLocalKeys.push(key);
        trashSessionsCount++;
        findings.push({
          id: `ls-${key}`,
          source: 'localStorage',
          category: 'trash_session',
          label: 'Bloqueo de sesión expirado',
          detail: `Llave ${key} de un día anterior sin utilidad activa.`
        });
      } else if (key === KEYS.AI_PROMPT_HISTORY || key === KEYS.AI_BLUEPRINTS || key.startsWith('kinetix_coach_directive_v2_')) {
        cleanableLocalKeys.push(key);
        trashSessionsCount++;
        findings.push({
          id: `ls-${key}`,
          source: 'localStorage',
          category: 'trash_session',
          label: 'Caché residual de prompts IA',
          detail: `Llave ${key} innecesaria en modo 0-tokens.`
        });
      }
    }

    // Construir mapa de actividad real (logs con carga, reps, notas o check-in real)
    const activeLogDayKeys = new Set<string>();
    const activeAthleteIds = new Set<string>([
      ...localAthletes.map(a => a.id),
      ...cloudAthletes.map((a: any) => a.id)
    ]);

    const registerLogActivity = (athleteId: string | undefined, timestamp: string | undefined, weight: any, reps: any, notes: any, exId: string) => {
      const hasActivity = Number(weight) > 0 || Number(reps) > 0 || !!String(notes || '').trim() || exId === 'kinetix-class-log' || exId === 'kinetix-session-done';
      if (hasActivity && timestamp) {
        const day = this.getLogServerDateIso(timestamp);
        if (day) activeLogDayKeys.add(`${athleteId || ''}|${day}`);
      }
    };

    localLogs.forEach(l => registerLogActivity(l.athleteId, l.timestamp, l.weight, l.reps, l.notes, l.exerciseId));
    cloudLogs.forEach((l: any) => registerLogActivity(l.athlete_id, l.timestamp, l.weight, l.reps, l.notes, l.exercise_id));

    // 2. Auditar rutinas e instancias (localStorage + Supabase)
    const mergedTemplates = new Map<string, { tpl: Workout; source: 'localStorage' | 'Supabase' }>();
    localTemplates.forEach(t => mergedTemplates.set(t.id, { tpl: t, source: 'localStorage' }));
    cloudTemplates.forEach(t => mergedTemplates.set(t.id, { tpl: t, source: 'Supabase' }));

    const validTemplateIds = new Set<string>([
      ...PRESET_WORKOUT_TEMPLATES.map(p => p.id),
      ...Array.from(mergedTemplates.keys())
    ]);

    mergedTemplates.forEach(({ tpl, source }) => {
      if (isSystemTemplateRow(tpl.id)) return;
      const exList = Array.isArray(tpl.exercises) ? tpl.exercises : [];
      const schedDate = tpl.scheduledDate ? String(tpl.scheduledDate).slice(0, 10) : '';
      const hasActivityOnDate = !!schedDate && activeLogDayKeys.has(`${tpl.assignedTo || ''}|${schedDate}`);

      if (tpl.isTemplate === false) {
        if (exList.length === 0 && (!schedDate || (schedDate < todayStr && !hasActivityOnDate))) {
          trashSessionsCount++;
          cleanableTemplateIds.add(tpl.id);
          findings.push({
            id: `tpl-trash-${tpl.id}`,
            source,
            category: 'trash_session',
            label: tpl.name || 'Sesión vacía sin bloques',
            detail: `Instancia individual (${tpl.id}) sin ejercicios ni actividad asociada.`,
            date: schedDate || undefined
          });
        } else if (schedDate && schedDate < cutoff30d && !hasActivityOnDate) {
          stale30dCount++;
          cleanableTemplateIds.add(tpl.id);
          findings.push({
            id: `tpl-stale-${tpl.id}`,
            source,
            category: 'stale_30d',
            label: tpl.name || 'Instancia > 30 días sin actividad',
            detail: `Programada el ${schedDate} para atleta ${tpl.assignedTo || 'N/A'} sin logs asociados.`,
            date: schedDate
          });
        }
      }

      let tplNeedsRepair = false;
      exList.forEach(block => {
        if (block?.exerciseId && (!exerciseIdSet.has(block.exerciseId) || block.isUnavailable)) {
          const resolvedId = this.resolveExerciseId(block.exerciseId, block.name, exercises);
          orphanExercisesCount++;
          if (resolvedId) {
            repairableCount++;
            tplNeedsRepair = true;
          } else {
            unavailableExercisesCount++;
          }
          findings.push({
            id: `tpl-ex-${tpl.id}-${block.exerciseId}`,
            source,
            category: 'orphan_exercise',
            label: block.name || block.exerciseId,
            detail: resolvedId
              ? `ID legado "${block.exerciseId}" en "${tpl.name}" (auto-reparable → ${resolvedId}).`
              : block.isUnavailable
                ? `Marcado como "Ejercicio no disponible" en "${tpl.name}" — Listo para reasignar en el Editor de Rutinas sin perder series.`
                : `Sin coincidencia en biblioteca dentro de "${tpl.name}" — Pulsa Auto-Reparar para marcarlo como "Ejercicio no disponible" y reasignarlo.`
          });
        }
        if (block?.pair?.exerciseId && !exerciseIdSet.has(block.pair.exerciseId)) {
          const resolvedPair = this.resolveExerciseId(block.pair.exerciseId, block.pair.name, exercises);
          orphanExercisesCount++;
          if (resolvedPair) {
            repairableCount++;
            tplNeedsRepair = true;
          } else {
            unavailableExercisesCount++;
          }
          findings.push({
            id: `tpl-pair-${tpl.id}-${block.pair.exerciseId}`,
            source,
            category: 'orphan_exercise',
            label: block.pair.name || block.pair.exerciseId,
            detail: resolvedPair
              ? `Biserie legado "${block.pair.exerciseId}" en "${tpl.name}" (auto-reparable → ${resolvedPair}).`
              : `Biserie sin coincidencia en "${tpl.name}" — Reasignable sin perder estructura.`
          });
        }
      });

      if (tplNeedsRepair && source === 'Supabase') {
        const repaired = this.repairTemplateExerciseRefs(tpl, exercises);
        if (repaired.changed) {
          repairableTemplatesMap.set(tpl.id, repaired.workout);
        }
      }
    });

    // 3. Auditar eventos de calendario (localStorage + Supabase)
    const mergedEvents = new Map<string, { evt: any; source: 'localStorage' | 'Supabase' }>();
    localCalendar.forEach((e: any) => mergedEvents.set(e.id, {
      evt: {
        id: e.id,
        title: e.title,
        startDate: String(e.start || '').slice(0, 10),
        athleteIds: Array.isArray(e.athleteIds) ? e.athleteIds : [],
        workoutTemplateId: e.workoutTemplateId
      },
      source: 'localStorage'
    }));
    cloudCalendar.forEach((e: any) => mergedEvents.set(e.id, {
      evt: {
        id: e.id,
        title: e.title,
        startDate: String(e.start_at || '').slice(0, 10),
        athleteIds: Array.isArray(e.athlete_ids) ? e.athlete_ids : [],
        workoutTemplateId: e.workout_template_id
      },
      source: 'Supabase'
    }));

    mergedEvents.forEach(({ evt, source }) => {
      if (evt.workoutTemplateId && !validTemplateIds.has(evt.workoutTemplateId)) {
        orphanCalendarCount++;
        cleanableCalendarIds.add(evt.id);
        findings.push({
          id: `cal-tpl-${evt.id}`,
          source,
          category: 'orphan_calendar',
          label: evt.title || 'Evento sin rutina destino',
          detail: `Apunta a plantilla inexistente (${evt.workoutTemplateId}).`,
          date: evt.startDate
        });
        return;
      }

      if (evt.athleteIds.length > 0 && evt.athleteIds.every((aid: string) => !activeAthleteIds.has(aid))) {
        orphanCalendarCount++;
        cleanableCalendarIds.add(evt.id);
        findings.push({
          id: `cal-ath-${evt.id}`,
          source,
          category: 'orphan_calendar',
          label: evt.title || 'Evento de atleta eliminado',
          detail: `Asociado a atleta(s) que ya no existen en el catálogo.`,
          date: evt.startDate
        });
        return;
      }

      if (evt.startDate && evt.startDate < cutoff30d) {
        const hasActivity = evt.athleteIds.some((aid: string) => activeLogDayKeys.has(`${aid}|${evt.startDate}`));
        if (!hasActivity) {
          stale30dCount++;
          cleanableCalendarIds.add(evt.id);
          findings.push({
            id: `cal-stale-${evt.id}`,
            source,
            category: 'stale_30d',
            label: evt.title || 'Evento > 30 días sin asistencia',
            detail: `Fecha ${evt.startDate} (> 30 días) sin series ni check-in registrado.`,
            date: evt.startDate
          });
        }
      }
    });

    // 4. Auditar logs (basura 0x0 sin nota y ejercicios huérfanos)
    const seenOrphanLogKeys = new Set<string>();
    const inspectLog = (row: any, source: 'localStorage' | 'Supabase') => {
      const w = Number(row.weight) || 0;
      const r = Number(row.reps) || 0;
      const notes = String(row.notes || '').trim();
      const exId = row.exerciseId || row.exercise_id || '';
      const tsDay = this.getLogServerDateIso(row.timestamp);

      if (exId === 'kinetix-session-done' || exId === 'kinetix-session-reopen') {
        if (tsDay && tsDay < cutoff30d) {
          stale30dCount++;
          if (source === 'Supabase' && row.id) cleanableCloudLogIds.add(String(row.id));
        }
        return;
      }

      if (w === 0 && r === 0 && !notes && exId !== 'kinetix-class-log') {
        trashSessionsCount++;
        if (source === 'Supabase' && row.id) cleanableCloudLogIds.add(String(row.id));
        findings.push({
          id: `log-trash-${source}-${row.id || `${exId}-${row.timestamp}`}`,
          source,
          category: 'trash_session',
          label: `Registro vacío (${exId || 'sin ejercicio'})`,
          detail: 'Log 0kg × 0 reps sin nota técnica.',
          date: tsDay
        });
      } else if (exId && exId !== 'kinetix-class-log' && !exerciseIdSet.has(exId)) {
        const resolvedId = this.resolveExerciseId(exId, undefined, exercises);
        if (resolvedId) {
          repairableCount++;
          if (source === 'Supabase' && row.id) {
            repairableCloudLogs.push({ id: String(row.id), exercise_id: resolvedId });
          }
        }
        const sig = `${source}:${exId}`;
        if (!seenOrphanLogKeys.has(sig)) {
          seenOrphanLogKeys.add(sig);
          orphanExercisesCount++;
          findings.push({
            id: `log-ex-${sig}`,
            source,
            category: 'orphan_exercise',
            label: `ID de ejercicio huérfano: ${exId}`,
            detail: resolvedId
              ? `Logs históricos usan ID legado "${exId}" (auto-reparable → ${resolvedId}).`
              : `Existen logs históricos referenciando este ID fuera de la biblioteca.`,
            date: tsDay
          });
        }
      }
    };

    localLogs.forEach(l => inspectLog(l, 'localStorage'));
    cloudLogs.forEach(l => inspectLog(l, 'Supabase'));

    return {
      scannedAt: new Date().toISOString(),
      cutoff30d,
      cloudChecked,
      localStats: {
        templatesCount: localTemplates.length,
        logsCount: localLogs.length,
        calendarCount: localCalendar.length,
        exercisesCount: exercises.length,
        usedKB: this.getStorageUsage().usedKB
      },
      cloudStats: cloudChecked
        ? {
            templatesCount: cloudTemplates.length,
            logsCount: cloudLogs.length,
            calendarCount: cloudCalendar.length,
            athletesCount: cloudAthletes.length
          }
        : undefined,
      trashSessionsCount,
      orphanExercisesCount,
      unavailableExercisesCount,
      orphanCalendarCount,
      stale30dCount,
      findings,
      cleanableTemplateIds: Array.from(cleanableTemplateIds),
      cleanableCalendarIds: Array.from(cleanableCalendarIds),
      cleanableCloudLogIds: Array.from(cleanableCloudLogIds),
      cleanableLocalKeys,
      repairableTemplates: Array.from(repairableTemplatesMap.values()),
      repairableCloudLogs,
      repairableCount,
      autoRepairedOnScan
    };
  }

  async cleanIntegrityIssues(report: IntegrityScanReport): Promise<IntegrityCleanResult> {
    let removedTemplates = 0;
    let removedCalendarEvents = 0;
    let removedCloudLogs = 0;
    let removedLocalLogs = 0;
    let removedLocalKeys = 0;
    let repairedTemplates = 0;
    let repairedCloudLogs = 0;
    let repairedLocalLogs = 0;
    let markedUnavailable = 0;
    let cloudSynced = false;

    // 1. Limpiar llaves obsoletas locales
    report.cleanableLocalKeys.forEach(k => {
      if (localStorage.getItem(k) !== null) {
        localStorage.removeItem(k);
        removedLocalKeys++;
      }
    });

    // 2. Limpiar plantillas/instancias basura o >30d sin actividad en localStorage
    const tplSet = new Set(report.cleanableTemplateIds);
    if (tplSet.size > 0) {
      try {
        const localTpls: Workout[] = JSON.parse(localStorage.getItem(KEYS.WORKOUT_TEMPLATES) || '[]');
        const nextTpls = localTpls.filter(t => !tplSet.has(t.id));
        removedTemplates = localTpls.length - nextTpls.length;
        localStorage.setItem(KEYS.WORKOUT_TEMPLATES, JSON.stringify(nextTpls));
        this.writeTemplatesCacheMeta('staff');
      } catch {}
    }

    // 3. Limpiar eventos de calendario huérfanos o >30d sin actividad en localStorage
    const calSet = new Set(report.cleanableCalendarIds);
    if (calSet.size > 0) {
      try {
        const localCal = JSON.parse(localStorage.getItem(KEYS.CALENDAR) || '[]');
        if (Array.isArray(localCal)) {
          const nextCal = localCal.filter((e: any) => !calSet.has(e.id));
          removedCalendarEvents = localCal.length - nextCal.length;
          localStorage.setItem(KEYS.CALENDAR, JSON.stringify(nextCal));
        }
      } catch {}
    }

    // 4. Limpiar logs basura 0x0 sin nota en localStorage
    try {
      const localLogs = this.getAllLogs();
      const cleanedLogs = localLogs.filter(l => {
        const isGarbage =
          Number(l.weight) === 0 &&
          Number(l.reps) === 0 &&
          !String(l.notes || '').trim() &&
          l.exerciseId !== 'kinetix-class-log' &&
          l.exerciseId !== 'kinetix-session-done' &&
          l.exerciseId !== 'kinetix-session-reopen';
        return !isGarbage;
      });
      removedLocalLogs = localLogs.length - cleanedLogs.length;
      if (removedLocalLogs > 0) {
        localStorage.setItem(KEYS.LOG_HISTORY, JSON.stringify(cleanedLogs));
      }
    } catch {}

    // 5. Limpiar en Supabase los registros basura detectados (en lotes seguros de 50)
    if (isSupabaseConfigured) {
      const chunkArray = <T,>(arr: T[], size = 50): T[][] => {
        const out: T[][] = [];
        for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
        return out;
      };
      try {
        for (const chunk of chunkArray(report.cleanableTemplateIds)) {
          const { error } = await supabase.from('kinetix_templates').delete().in('id', chunk);
          if (!error) removedTemplates += chunk.length;
        }
        for (const chunk of chunkArray(report.cleanableCalendarIds)) {
          const { error } = await supabase.from('kinetix_calendar').delete().in('id', chunk);
          if (!error) removedCalendarEvents += chunk.length;
        }
        for (const chunk of chunkArray(report.cleanableCloudLogIds)) {
          const { error } = await supabase.from('workout_logs').delete().in('id', chunk);
          if (!error) removedCloudLogs += chunk.length;
        }
        cloudSynced = true;
      } catch (e) {
        console.warn('Error limpiando registros en Supabase:', e);
      }
    }

    // 6. Auto-reparar huérfanos en Local + Supabase (vinculando a biblioteca central o marcando 'Ejercicio no disponible')
    const repairRes = await this.autoRepairOrphanExercises({ markUnresolved: true, cloud: true });
    repairedTemplates += repairRes.repairedLocalTemplates + repairRes.repairedCloudTemplates;
    repairedLocalLogs += repairRes.repairedLocalLogs;
    repairedCloudLogs += repairRes.repairedCloudLogs;
    markedUnavailable += repairRes.markedUnavailable;
    cloudSynced = cloudSynced || repairRes.cloudSynced;

    return {
      removedTemplates,
      removedCalendarEvents,
      removedCloudLogs,
      removedLocalLogs,
      removedLocalKeys,
      repairedTemplates,
      repairedCloudLogs,
      repairedLocalLogs,
      markedUnavailable,
      cloudSynced
    };
  }

  init(d: any) {
    // Limpieza automática de llaves caducadas / caché basura sin tocar datos reales
    this.cleanupStaleData();
  }

  saveStaff(s: any) {}
  getStaff(): User[] {
    return this.getAthletes().filter(u => u.role === 'coach');
  }

  saveBodyMetric(metric: BodyMetric) {
    const list = this.getBodyMetrics();
    const updated = [metric, ...list.filter(m => m.date !== metric.date)];
    localStorage.setItem(KEYS.BODY_METRICS, JSON.stringify(updated));
  }

  getBodyMetrics(): BodyMetric[] {
    try {
      const data = localStorage.getItem(KEYS.BODY_METRICS);
      if (!data) return [];
      return JSON.parse(data);
    } catch (e) {
      return [];
    }
  }

  addOrUpdateExercise(exercise: Exercise) {
    const deletedIds = this.getDeletedExerciseIds().filter(d => d !== exercise.id);
    localStorage.setItem(KEYS.DELETED_EXERCISES, JSON.stringify(deletedIds));
    const list = this.getExercises();
    const idx = list.findIndex(e => e.id === exercise.id);
    if (idx >= 0) list[idx] = exercise;
    else list.push(exercise);
    this.saveExercises(list, deletedIds);
  }

  deleteExercise(id: string) {
    const nextDeleted = Array.from(new Set([...this.getDeletedExerciseIds(), id]));
    localStorage.setItem(KEYS.DELETED_EXERCISES, JSON.stringify(nextDeleted));
    const list = this.getExercises().filter(e => e.id !== id);
    this.saveExercises(list, nextDeleted);
  }
  
  getAthleteInsights(): AthleteInsight[] {
    const athletes = this.getAthletes().filter(a => a.role === 'client');
    const logs = this.getAllLogs();
    const todayIso = this.getServerTodayIsoSync();
    const cutoff7d = new Date(Date.now() - 7 * 86400000).toISOString();

    return athletes.map((ath): AthleteInsight => {
      const athLogs = logs
        .filter(
          l =>
            l.athleteId === ath.id &&
            (Number(l.weight) > 0 || Number(l.reps) > 0 || l.exerciseId === 'kinetix-class-log' || l.exerciseId === 'kinetix-session-done')
        )
        .sort((a, b) => b.timestamp.localeCompare(a.timestamp));

      const uniqueRecentDays = new Set(
        athLogs.filter(l => l.timestamp >= cutoff7d).map(l => this.getLogServerDateIso(l.timestamp))
      ).size;
      const targetDays = Math.max(1, ath.daysPerWeek || 4);
      const compliance = Math.min(100, Math.round((uniqueRecentDays / targetDays) * 100));

      const latestLog = athLogs[0];
      const latestRpe = athLogs.find(l => l.feedback?.rpe)?.feedback?.rpe;
      const isExpired = this.isMembershipExpired(ath, todayIso);

      if (ath.isActive === false) {
        return {
          athleteId: ath.id,
          athleteName: ath.name,
          message: 'Acceso pausado manualmente',
          status: 'warning',
          compliance,
          lastRpe: latestRpe,
          lastWorkoutDate: latestLog?.timestamp
        };
      }

      if (isExpired) {
        return {
          athleteId: ath.id,
          athleteName: ath.name,
          message: `Membresía vencida (${ath.cycleEndDate}) · Requiere renovación o Sin Corte`,
          status: 'critical',
          compliance,
          lastRpe: latestRpe,
          lastWorkoutDate: latestLog?.timestamp
        };
      }

      if (latestRpe && latestRpe >= 9) {
        return {
          athleteId: ath.id,
          athleteName: ath.name,
          message: `Esfuerzo elevado detectado (RPE @${latestRpe}) · Revisar recuperación`,
          status: 'critical',
          compliance,
          lastRpe: latestRpe,
          lastWorkoutDate: latestLog?.timestamp
        };
      }

      if (latestLog) {
        const diffDays = Math.floor((Date.now() - new Date(latestLog.timestamp).getTime()) / 86400000);
        if (diffDays >= 4) {
          return {
            athleteId: ath.id,
            athleteName: ath.name,
            message: `${diffDays} días sin registro de sesión`,
            status: 'warning',
            compliance,
            lastRpe: latestRpe,
            lastWorkoutDate: latestLog.timestamp
          };
        }
        return {
          athleteId: ath.id,
          athleteName: ath.name,
          message: `Entrenamiento al día · ${ath.medicalConditions || 'Kinetix'}`,
          status: 'normal',
          compliance: Math.max(compliance, 75),
          lastRpe: latestRpe,
          lastWorkoutDate: latestLog.timestamp
        };
      }

      return {
        athleteId: ath.id,
        athleteName: ath.name,
        message: 'Sin sesiones registradas aún · Listo para iniciar',
        status: 'normal',
        compliance: 0
      };
    }).sort((a, b) => {
      const rank = { critical: 0, warning: 1, normal: 2 };
      return rank[a.status] - rank[b.status];
    });
  }

  async saveUserSpecificWorkout(w: Workout) { await this.saveTemplate(w); }

  // =========================================================================
  // BITÁCORA DE APERTURA Y PROTECCIÓN ANTI-COMPARTIR (0 BASURA EN SUPABASE)
  // 1 única fila fija por atleta (__kinetix_audit_<athleteId>) sobrescrita in-place
  // =========================================================================
  getOrCreateDeviceId(): string {
    try {
      const existing = localStorage.getItem(KEYS.DEVICE_ID);
      if (existing) return existing;
      const created = `dev-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
      localStorage.setItem(KEYS.DEVICE_ID, created);
      return created;
    } catch {
      return 'dev-web';
    }
  }

  getDeviceLabel(): string {
    try {
      const ua = navigator.userAgent || '';
      if (/iPhone/i.test(ua)) return 'iPhone';
      if (/iPad/i.test(ua)) return 'iPad';
      if (/Android/i.test(ua)) return 'Android';
      if (/Mac/i.test(ua)) return 'Mac';
      if (/Windows/i.test(ua)) return 'Windows PC';
      return 'Navegador Web';
    } catch {
      return 'Dispositivo Web';
    }
  }

  getSecurityAudits(): Record<string, AthleteSecurityAudit> {
    try {
      const raw = localStorage.getItem(KEYS.SECURITY_AUDIT);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  getAthleteSecurityAudit(athleteId?: string): AthleteSecurityAudit | null {
    if (!athleteId) return null;
    return this.getSecurityAudits()[athleteId] || null;
  }

  private saveAthleteSecurityAuditLocal(audit: AthleteSecurityAudit): void {
    try {
      const all = this.getSecurityAudits();
      all[audit.athleteId] = audit;
      localStorage.setItem(KEYS.SECURITY_AUDIT, JSON.stringify(all));
    } catch {}
  }

  private async upsertSecurityAuditCloud(audit: AthleteSecurityAudit): Promise<void> {
    this.saveAthleteSecurityAuditLocal(audit);
    if (!isSupabaseConfigured) return;
    try {
      await supabase.from('kinetix_templates').upsert({
        id: `${SYS_AUDIT_ROW_PREFIX}${audit.athleteId}`,
        name: `Audit ${audit.athleteName}`.slice(0, 60),
        publicTitle: 'Security Audit',
        category: 'system_audit',
        day: 0,
        exercises: [audit] as any,
        isCompleted: true,
        scheduledDate: null,
        isTemplate: false,
        assignedTo: audit.athleteId,
        location: 'system'
      });
    } catch {}
  }

  async syncSecurityAuditsFromCloud(athleteId?: string): Promise<Record<string, AthleteSecurityAudit>> {
    const local = this.getSecurityAudits();
    if (!isSupabaseConfigured) return local;
    try {
      let query = supabase.from('kinetix_templates').select('id, exercises').eq('category', 'system_audit');
      if (athleteId) {
        query = query.eq('id', `${SYS_AUDIT_ROW_PREFIX}${athleteId}`);
      }
      const { data, error } = await query;
      if (!error && Array.isArray(data)) {
        const next = { ...local };
        data.forEach((row: any) => {
          const item = Array.isArray(row?.exercises) ? (row.exercises[0] as AthleteSecurityAudit | undefined) : undefined;
          if (item && item.athleteId) {
            next[item.athleteId] = item;
          }
        });
        localStorage.setItem(KEYS.SECURITY_AUDIT, JSON.stringify(next));
        return next;
      }
    } catch {}
    return local;
  }

  private createSessionToken(): string {
    return `tok-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  }

  hasActiveLockOnOtherDevice(audit: AthleteSecurityAudit | null | undefined): boolean {
    if (!audit || !audit.activeSessionToken || !audit.activeDeviceId) return false;
    const myDeviceId = this.getOrCreateDeviceId();
    if (audit.activeDeviceId === myDeviceId) return false;
    if (audit.lastSessionCompleted) return false;
    const lockTimeMs = audit.activeLockAt ? new Date(audit.activeLockAt).getTime() : new Date(audit.lastOpenedAt || 0).getTime();
    return lockTimeMs > 0 && Date.now() - lockTimeMs < 90 * 60000;
  }

  async recordSessionOpen(
    user: User,
    workout: Workout,
    options?: { forceClaim?: boolean }
  ): Promise<{
    multiDeviceDetected: boolean;
    blockedByActiveSession: boolean;
    previousDeviceLabel?: string;
    sessionToken: string;
    audit: AthleteSecurityAudit;
  }> {
    const nowIso = new Date().toISOString();
    const todayStr = this.getServerTodayIsoSync();
    const deviceId = this.getOrCreateDeviceId();
    const deviceLabel = this.getDeviceLabel();
    const workoutName = workout.publicTitle || workout.name || 'Sesión Kinetix';

    const audits = user.role === 'client'
      ? await this.syncSecurityAuditsFromCloud(user.id)
      : this.getSecurityAudits();
    const prev = audits[user.id];

    const recentOpens = Array.isArray(prev?.recentOpens) ? [...prev.recentOpens] : [];
    const recentAlerts = Array.isArray(prev?.recentAlerts) ? [...prev.recentAlerts] : [];
    let totalMultiDeviceAlerts = prev?.totalMultiDeviceAlerts || 0;
    const totalCaptureAlerts = prev?.totalCaptureAlerts || 0;
    let lastAlertAt = prev?.lastAlertAt;
    let lastAlertMessage = prev?.lastAlertMessage;

    const prevLastOpenMs = prev?.lastOpenedAt ? new Date(prev.lastOpenedAt).getTime() : 0;
    const within12h = prevLastOpenMs > 0 && Date.now() - prevLastOpenMs < 12 * 3600000;
    const activeOpenToday = recentOpens.some(o => o.dateIso === todayStr && !o.completed);
    const otherDeviceHoldingLiveLock = user.role === 'client' && this.hasActiveLockOnOtherDevice(prev);
    const multiDeviceDetected =
      user.role === 'client' &&
      !!prev?.activeDeviceId &&
      prev.activeDeviceId !== deviceId &&
      (within12h || activeOpenToday || otherDeviceHoldingLiveLock);

    const previousDeviceLabel = prev?.activeDeviceLabel;

    // Bloqueo estricto simultáneo: si otro dispositivo tiene la rutina abierta activamente, no permite verla a la vez sin transferir/revocar primero al otro equipo
    if (otherDeviceHoldingLiveLock && !options?.forceClaim && prev) {
      return {
        multiDeviceDetected: true,
        blockedByActiveSession: true,
        previousDeviceLabel,
        sessionToken: '',
        audit: prev
      };
    }

    if (multiDeviceDetected) {
      const lastMultiMs = recentAlerts.find(a => a.type === 'multi_device')?.at
        ? new Date(recentAlerts.find(a => a.type === 'multi_device')!.at).getTime()
        : 0;
      if (options?.forceClaim || Date.now() - lastMultiMs > 10 * 60000) {
        const msg = options?.forceClaim
          ? `Sesión transferida a ${deviceLabel} (bloqueando sesión simultánea en ${previousDeviceLabel || 'otro dispositivo'}) en ${workoutName}.`
          : `Acceso desde ${deviceLabel} mientras había sesión reciente en ${previousDeviceLabel || 'otro dispositivo'} (${workoutName}).`;
        totalMultiDeviceAlerts += 1;
        lastAlertAt = nowIso;
        lastAlertMessage = msg;
        recentAlerts.unshift({
          at: nowIso,
          type: 'multi_device',
          message: msg,
          workoutId: workout.id,
          workoutName,
          deviceLabel
        });
      }
    }

    const sameDaySameWorkoutSameDevice =
      prev?.lastWorkoutId === workout.id &&
      prev?.activeDeviceId === deviceId &&
      recentOpens[0]?.dateIso === todayStr;

    if (!sameDaySameWorkoutSameDevice) {
      recentOpens.unshift({
        workoutId: workout.id,
        workoutName,
        openedAt: nowIso,
        dateIso: todayStr,
        deviceId,
        deviceLabel,
        completed: false
      });
    }

    const sessionToken = this.createSessionToken();

    const nextAudit: AthleteSecurityAudit = {
      athleteId: user.id,
      athleteName: user.name,
      activeDeviceId: deviceId,
      activeDeviceLabel: deviceLabel,
      activeSessionToken: user.role === 'client' ? sessionToken : undefined,
      activeLockAt: user.role === 'client' ? nowIso : undefined,
      lastOpenedAt: nowIso,
      lastWorkoutId: workout.id,
      lastWorkoutName: workoutName,
      lastSessionCompleted: sameDaySameWorkoutSameDevice ? !!prev?.lastSessionCompleted : false,
      recentOpens: recentOpens.slice(0, 10),
      recentAlerts: recentAlerts.slice(0, 10),
      recentFeedbacks: Array.isArray(prev?.recentFeedbacks) ? prev!.recentFeedbacks.slice(0, 8) : [],
      totalMultiDeviceAlerts,
      totalCaptureAlerts,
      lastAlertAt,
      lastAlertMessage
    };

    if (user.role === 'client') {
      await this.upsertSecurityAuditCloud(nextAudit);
    }

    return {
      multiDeviceDetected,
      blockedByActiveSession: false,
      previousDeviceLabel,
      sessionToken,
      audit: nextAudit
    };
  }

  async verifyActiveSessionLock(
    athleteId: string,
    sessionToken: string
  ): Promise<{ valid: boolean; holderLabel?: string }> {
    if (!athleteId || !sessionToken) return { valid: true };
    const audits = await this.syncSecurityAuditsFromCloud(athleteId);
    const current = audits[athleteId];
    if (!current || !current.activeSessionToken) return { valid: true };
    const myDeviceId = this.getOrCreateDeviceId();
    if (current.activeSessionToken !== sessionToken || (current.activeDeviceId && current.activeDeviceId !== myDeviceId)) {
      return { valid: false, holderLabel: current.activeDeviceLabel || 'otro dispositivo' };
    }
    return { valid: true };
  }

  async releaseSessionLock(athleteId: string, sessionToken?: string): Promise<void> {
    if (!athleteId) return;
    const prev = this.getAthleteSecurityAudit(athleteId);
    if (!prev) return;
    const myDeviceId = this.getOrCreateDeviceId();
    if (prev.activeDeviceId !== myDeviceId) return;
    if (sessionToken && prev.activeSessionToken && prev.activeSessionToken !== sessionToken) return;
    const nextAudit: AthleteSecurityAudit = {
      ...prev,
      activeSessionToken: undefined,
      activeLockAt: undefined
    };
    await this.upsertSecurityAuditCloud(nextAudit);
  }

  async recordSecurityAlert(
    user: User,
    workout: Workout,
    type: 'capture_attempt' | 'copy_shortcut',
    message: string
  ): Promise<void> {
    if (!user || user.role !== 'client') return;
    const nowIso = new Date().toISOString();
    const deviceId = this.getOrCreateDeviceId();
    const deviceLabel = this.getDeviceLabel();
    const prev = this.getAthleteSecurityAudit(user.id);
    const lastAlertMs = prev?.lastAlertAt ? new Date(prev.lastAlertAt).getTime() : 0;
    if (Date.now() - lastAlertMs < 3 * 60000) return;

    const recentAlerts: SecurityAlertEntry[] = [
      {
        at: nowIso,
        type,
        message,
        workoutId: workout.id,
        workoutName: workout.publicTitle || workout.name,
        deviceLabel
      },
      ...(Array.isArray(prev?.recentAlerts) ? prev!.recentAlerts : [])
    ].slice(0, 10);

    const nextAudit: AthleteSecurityAudit = {
      athleteId: user.id,
      athleteName: user.name,
      activeDeviceId: prev?.activeDeviceId || deviceId,
      activeDeviceLabel: prev?.activeDeviceLabel || deviceLabel,
      lastOpenedAt: prev?.lastOpenedAt || nowIso,
      lastWorkoutId: prev?.lastWorkoutId || workout.id,
      lastWorkoutName: prev?.lastWorkoutName || workout.publicTitle || workout.name,
      lastSessionCompleted: !!prev?.lastSessionCompleted,
      recentOpens: Array.isArray(prev?.recentOpens) ? prev!.recentOpens.slice(0, 10) : [],
      recentAlerts,
      recentFeedbacks: Array.isArray(prev?.recentFeedbacks) ? prev!.recentFeedbacks.slice(0, 8) : [],
      totalMultiDeviceAlerts: prev?.totalMultiDeviceAlerts || 0,
      totalCaptureAlerts: (prev?.totalCaptureAlerts || 0) + 1,
      lastAlertAt: nowIso,
      lastAlertMessage: message
    };
    await this.upsertSecurityAuditCloud(nextAudit);
  }

  async markSessionOpenCompleted(athleteId: string, workoutId: string, sessionFeedback?: SessionFeedback): Promise<void> {
    const prev = this.getAthleteSecurityAudit(athleteId);
    const athName = this.getAthletes().find(a => a.id === athleteId)?.name || 'Atleta';
    const workoutName = this.getWorkoutById(workoutId)?.publicTitle || this.getWorkoutById(workoutId)?.name || prev?.lastWorkoutName || 'Sesión Kinetix';
    const nowIso = new Date().toISOString();
    const todayStr = this.getServerTodayIsoSync();
    let updated = false;
    const recentOpens = (prev?.recentOpens || []).map((entry, idx) => {
      if (!entry.completed && (entry.workoutId === workoutId || (idx === 0 && entry.dateIso === todayStr))) {
        updated = true;
        return { ...entry, completed: true, completedAt: nowIso };
      }
      return entry;
    });
    const prevFeedbacks = Array.isArray(prev?.recentFeedbacks) ? prev!.recentFeedbacks : [];
    const nextFeedbacks = sessionFeedback
      ? [
          {
            at: nowIso,
            dateIso: todayStr,
            workoutName,
            rpe: sessionFeedback.rpe,
            fatigue: sessionFeedback.fatigue,
            notes: sessionFeedback.notes?.trim() || undefined
          },
          ...prevFeedbacks.filter(f => !(f.dateIso === todayStr && f.workoutName === workoutName))
        ].slice(0, 8)
      : prevFeedbacks;

    if (!prev && !sessionFeedback) return;
    if (prev && !updated && prev.lastSessionCompleted && !sessionFeedback) return;

    const nextAudit: AthleteSecurityAudit = {
      athleteId,
      athleteName: prev?.athleteName || athName,
      activeDeviceId: prev?.activeDeviceId || this.getOrCreateDeviceId(),
      activeDeviceLabel: prev?.activeDeviceLabel || this.getDeviceLabel(),
      activeSessionToken: undefined,
      activeLockAt: undefined,
      lastOpenedAt: prev?.lastOpenedAt || nowIso,
      lastWorkoutId: prev?.lastWorkoutId || workoutId,
      lastWorkoutName: prev?.lastWorkoutName || workoutName,
      lastSessionCompleted: true,
      recentOpens,
      recentAlerts: Array.isArray(prev?.recentAlerts) ? prev!.recentAlerts.slice(0, 10) : [],
      recentFeedbacks: nextFeedbacks,
      totalMultiDeviceAlerts: prev?.totalMultiDeviceAlerts || 0,
      totalCaptureAlerts: prev?.totalCaptureAlerts || 0,
      lastAlertAt: prev?.lastAlertAt,
      lastAlertMessage: prev?.lastAlertMessage
    };
    await this.upsertSecurityAuditCloud(nextAudit);
  }

  async clearAthleteSecurityAlerts(athleteId: string): Promise<void> {
    const prev = this.getAthleteSecurityAudit(athleteId);
    if (!prev) return;
    const nextAudit: AthleteSecurityAudit = {
      ...prev,
      recentAlerts: [],
      totalMultiDeviceAlerts: 0,
      totalCaptureAlerts: 0,
      lastAlertAt: undefined,
      lastAlertMessage: undefined
    };
    await this.upsertSecurityAuditCloud(nextAudit);
  }
}

export interface SystemConfig {
    enableAI: boolean;
    enableCloud: boolean;
}

export const storageService = new StorageService();
