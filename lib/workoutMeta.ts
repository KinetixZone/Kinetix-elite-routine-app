import { LoadUnit, WarmupConfig, Workout, WorkoutExercise } from '../types/kinetix';
import { getWeightEquivalenceHint } from './units';

export const WARMUP_PRESETS: Array<{ label: string; mode: string; durationMin: number; notes: string }> = [
  {
    label: 'Movilidad Articular',
    mode: 'Movilidad articular',
    durationMin: 8,
    notes: 'Rotaciones de hombros, cadera 90/90, gato-camello y dorsiflexión de tobillo.'
  },
  {
    label: 'Corredora / Caminadora',
    mode: 'Corredora / Caminadora',
    durationMin: 8,
    notes: 'Caminata rápida inclinada o trote suave progresivo (RPE 3-4).'
  },
  {
    label: 'Bici Estática',
    mode: 'Bici estática',
    durationMin: 7,
    notes: 'Cadencia fluida resistencia baja-media para elevar temperatura.'
  },
  {
    label: 'Elíptica',
    mode: 'Elíptica',
    durationMin: 8,
    notes: 'Ritmo constante usando brazos y piernas sin impacto articular.'
  },
  {
    label: 'Activación Core y Glúteo',
    mode: 'Activación core y glúteo',
    durationMin: 6,
    notes: 'Plancha frontal, puentes de glúteo y bird-dog controlados.'
  },
  {
    label: 'Libre / Coach',
    mode: 'Calentamiento libre',
    durationMin: 10,
    notes: ''
  }
];

export const COOLDOWN_PRESETS: Array<{ label: string; mode: string; durationMin: number; notes: string }> = [
  {
    label: 'Estiramiento Estático',
    mode: 'Estiramiento estático',
    durationMin: 6,
    notes: 'Mantén cada estiramiento 30-45 segundos respirando profundo y sin rebotes.'
  },
  {
    label: 'Caminata Suave',
    mode: 'Caminata suave en corredora',
    durationMin: 5,
    notes: 'Ritmo cómodo y plano (0% inclinación) para bajar pulsaciones gradualmente.'
  },
  {
    label: 'Respiración / Vuelta a la calma',
    mode: 'Respiración y descompresión',
    durationMin: 4,
    notes: 'Inhala 4s, exhala 6-8s relajando hombros y espalda baja.'
  },
  {
    label: 'Foam Roller / Liberación',
    mode: 'Foam roller / liberación miofascial',
    durationMin: 6,
    notes: 'Pasadas lentas sobre cuádriceps, glúteos, isquios y espalda alta.'
  },
  {
    label: 'Libre / Coach',
    mode: 'Enfriamiento libre',
    durationMin: 5,
    notes: ''
  }
];

export const hasActiveWarmup = (w?: WarmupConfig | null): boolean => {
  if (!w) return false;
  if (w.enabled === false) return false;
  return Boolean(
    w.enabled ||
      (w.mode && w.mode.trim()) ||
      (w.notes && w.notes.trim()) ||
      (w.videoUrl && w.videoUrl.trim()) ||
      (Array.isArray(w.items) && w.items.some(it => it.name && it.name.trim()))
  );
};

export const getWorkoutWarmup = (workout?: Partial<Workout> | null): WarmupConfig | undefined => {
  if (!workout) return undefined;
  const raw = workout.warmup ?? workout.exercises?.[0]?._tplWarmup;
  return raw ? raw : undefined;
};

export const packWarmupIntoExercises = (
  exercises: WorkoutExercise[],
  warmup?: WarmupConfig
): WorkoutExercise[] => {
  if (!Array.isArray(exercises) || exercises.length === 0) return exercises;
  const cleanWarmup = hasActiveWarmup(warmup) ? warmup : undefined;
  return exercises.map((ex, idx) => {
    if (idx === 0) {
      const next: WorkoutExercise = { ...ex };
      if (cleanWarmup) {
        next._tplWarmup = cleanWarmup;
      } else {
        delete next._tplWarmup;
      }
      return next;
    }
    if (ex._tplWarmup !== undefined) {
      const copy: WorkoutExercise = { ...ex };
      delete copy._tplWarmup;
      return copy;
    }
    return ex;
  });
};

export const getWorkoutCooldown = (workout?: Partial<Workout> | null): WarmupConfig | undefined => {
  if (!workout) return undefined;
  const raw = workout.cooldown ?? workout.exercises?.[0]?._tplCooldown;
  return raw ? raw : undefined;
};

export const packCooldownIntoExercises = (
  exercises: WorkoutExercise[],
  cooldown?: WarmupConfig
): WorkoutExercise[] => {
  if (!Array.isArray(exercises) || exercises.length === 0) return exercises;
  const cleanCooldown = hasActiveWarmup(cooldown) ? cooldown : undefined;
  return exercises.map((ex, idx) => {
    if (idx === 0) {
      const next: WorkoutExercise = { ...ex };
      if (cleanCooldown) {
        next._tplCooldown = cleanCooldown;
      } else {
        delete next._tplCooldown;
      }
      return next;
    }
    if (ex._tplCooldown !== undefined) {
      const copy: WorkoutExercise = { ...ex };
      delete copy._tplCooldown;
      return copy;
    }
    return ex;
  });
};

export const getBlockLoadUnit = (ex?: Pick<WorkoutExercise, 'loadUnit'> | null): LoadUnit => {
  if (ex?.loadUnit === 'lbs' || ex?.loadUnit === 'placas' || ex?.loadUnit === 'kg') {
    return ex.loadUnit;
  }
  return 'kg';
};

export const formatLoadUnitLabel = (unit: LoadUnit): string => {
  if (unit === 'lbs') return 'LBS';
  if (unit === 'placas') return 'PLACAS';
  return 'KG';
};

export const formatLoadUnitShort = (unit: LoadUnit): string => {
  if (unit === 'lbs') return 'lbs';
  if (unit === 'placas') return 'placas';
  return 'kg';
};

export const getBlockEquivalenceHint = (val: number | string, unit: LoadUnit): string => {
  if (unit === 'placas') return '';
  return getWeightEquivalenceHint(val, unit);
};

export const inferMuscleFocusFromTitle = (title: string): string => {
  const t = (title || '').toLowerCase();
  if (/kinetix|presencial|\bsede\b/.test(t)) return 'Presencial · Kinetix';
  const hits: string[] = [];
  if (/pecho|chest|push|empuje|press banca|pectoral/.test(t)) hits.push('Pecho');
  if (/espalda|back|pull|jalón|jalon|remo|dorsal/.test(t)) hits.push('Espalda');
  if (/pierna|leg|cuádricep|cuadricep|sentadilla|lower|tren inferior/.test(t)) hits.push('Pierna');
  if (/glúteo|gluteo|hip|femoral|isquio|cadera/.test(t)) hits.push('Glúteo / Femoral');
  if (/hombro|shoulder|deltoid|militar/.test(t)) hits.push('Hombro');
  if (/brazo|arm|bícep|bicep|trícep|tricep/.test(t)) hits.push('Brazo');
  if (/upper|tren superior|torso/.test(t) && hits.length === 0) hits.push('Tren Superior');
  if (/core|abs|abdomen|plancha/.test(t)) hits.push('Core');
  if (/full\s*body|cuerpo completo|funcional|hiit|cardio|metcon|conditioning|acondicion/.test(t)) {
    hits.push('Full Body / Funcional');
  }
  if (/movilidad|mobility|recovery|descanso|estiramiento/.test(t)) hits.push('Movilidad / Recuperación');
  return hits.length > 0 ? hits.slice(0, 3).join(' · ') : '';
};

export const getFocusTip = (focusLabel: string, title = ''): string => {
  const s = `${focusLabel} ${title}`.toLowerCase();
  if (/kinetix|presencial|\bsede\b/.test(s)) {
    return '📍 Entrenas presencial en Kinetix Functional Zone con tu coach.';
  }
  if (/pierna|glúteo|gluteo|femoral|isquio|lower|tren inferior|sentadilla/.test(s)) {
    return '👟 Lleva zapatos planos o de suela firme para mayor estabilidad.';
  }
  if (/pecho|push|empuje|pectoral/.test(s)) {
    return '🔥 Calienta bien hombros y muñecas antes de empezar.';
  }
  if (/espalda|pull|jalón|jalon|remo|dorsal/.test(s)) {
    return '🧤 Si manejas cargas altas, lleva straps o magnesio.';
  }
  if (/hombro|shoulder|deltoid/.test(s)) {
    return '🔥 Prioriza movilidad de hombro y banda ligera al iniciar.';
  }
  if (/full\s*body|cuerpo completo|funcional|hiit|cardio|metcon|acondicion/.test(s)) {
    return '👟 Lleva tenis cómodos, toalla y suficiente agua.';
  }
  if (/movilidad|mobility|recovery|descanso|estiramiento/.test(s)) {
    return '🧘 Usa ropa cómoda; el enfoque será soltar y recuperar.';
  }
  if (/brazo|bícep|bicep|trícep|tricep/.test(s)) {
    return '💧 Hidrátate bien y controla cada repetición.';
  }
  return '💧 Descansa bien, hidrátate y ven listo para entrenar.';
};
