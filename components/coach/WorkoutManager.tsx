import React, { useState, useEffect, useRef } from 'react';
import { Workout, WorkoutExercise, User, Exercise } from '../../types/kinetix';
import { storageService } from '../../services/storageService';
import { calendarService } from '../../services/calendarService';
import { ExerciseBlockEditor } from './ExerciseBlockEditor';
import { WarmupEditor } from './WarmupEditor';
import { getWorkoutWarmup, packWarmupIntoExercises, getWorkoutCooldown, packCooldownIntoExercises } from '../../lib/workoutMeta';
import { ExerciseLibrary } from '../admin/ExerciseLibrary';
import { exportWorkoutsToCSV, downloadWorkoutsTemplateCSV, parseWorkoutsFromCSV, exportWorkoutsToXML } from '../../lib/csvExport';
import { registerBackHandler } from '../../lib/backInterceptor';

export const WorkoutManager: React.FC = () => {
  const [view, setView] = useState<'list' | 'editor' | 'assign' | 'meso' | 'library' | 'kinetix'>('list');
  const [templates, setTemplates] = useState<Workout[]>([]);
  const [libraryExercises, setLibraryExercises] = useState<Exercise[]>(() => storageService.getExercises());
  const [listUndoStack, setListUndoStack] = useState<Workout[][]>([]);
  const [editingTemplate, setEditingTemplate] = useState<Workout | null>(null);
  const [isViewOnly, setIsViewOnly] = useState(false);
  const [editorUndoStack, setEditorUndoStack] = useState<Workout[]>([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [assignTarget, setAssignTarget] = useState<Workout | null>(null);
  const [kinetixTitle, setKinetixTitle] = useState<string>('Entrenamiento Presencial Kinetix');
  const [assignLocation, setAssignLocation] = useState<'' | 'Kinetix Functional Zone'>('');
  const [athletes, setAthletes] = useState<User[]>([]);
  const [selectedAthleteIds, setSelectedAthleteIds] = useState<string[]>([]);
  const [exerciseCount, setExerciseCount] = useState<number>(0);
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'general' | 'travel' | 'personalizado'>('all');
  const [tagFilter, setTagFilter] = useState<'all' | 'fuerza' | 'potencia' | 'hipertrofia' | 'metabolico' | 'movilidad'>('all');
  const [durationFilter, setDurationFilter] = useState<'all' | 'short' | 'medium' | 'long'>('all');
  const [tplSearch, setTplSearch] = useState('');
  const [tplPage, setTplPage] = useState(1);
  const TPL_PAGE_SIZE = 25;
  const [athleteSearch, setAthleteSearch] = useState('');
  const [assignRoleFilter, setAssignRoleFilter] = useState<'all' | 'athletes' | 'staff'>('all');
  const [editorExSearch, setEditorExSearch] = useState('');
  const getTodayStr = () => storageService.getServerTodayIsoSync();
  const isValidIsoDate = (iso?: string) => {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
    const year = Number(iso.slice(0, 4));
    if (year < 2020 || year > 2100) return false;
    return !isNaN(new Date(`${iso}T12:00:00`).getTime());
  };
  const addDaysIso = (iso: string, days: number) => {
    if (!isValidIsoDate(iso)) return getTodayStr();
    const d = new Date(`${iso}T12:00:00`);
    d.setDate(d.getDate() + days);
    return calendarService.getLocalDateStr(d);
  };
  const getEndOfMonthIso = (iso: string) => {
    if (!isValidIsoDate(iso)) return getTodayStr();
    const d = new Date(`${iso}T12:00:00`);
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
    return calendarService.getLocalDateStr(last);
  };
  const [projConfig, setProjConfig] = useState(() => {
    const today = getTodayStr();
    return {
      startDate: today,
      endDate: getEndOfMonthIso(today),
      durationPreset: 'month_end' as 'today' | '1w' | '2w' | 'month_end' | '4w' | '8w' | 'custom',
      weeks: 4,
      days: [1, 3, 5] as number[],
      perAthleteDays: {} as Record<string, number[]>,
      useCalendar: true,
      preserveExisting: false,
      incWeight: 2.5,
      incReps: 0
    };
  });

  const [incWeightDraft, setIncWeightDraft] = useState<string>('2.5');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [archivePreview, setArchivePreview] = useState<{
    workouts: Workout[];
    oldEventsCount: number;
    cutoffIso: string;
  } | null>(null);
  const [isArchiving, setIsArchiving] = useState(false);
  const csvInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { refreshData(); }, []);
  useEffect(() => {
    const onCloudSynced = () => {
      if (view === 'list') {
        setAthletes(storageService.ensureOwnerProfilesLocal());
        void storageService.getTemplates(undefined, { forceCloud: false }).then(list => {
          setTemplates(sortTemplatesNewestFirst(list.filter(t => t.isTemplate !== false)));
        });
      }
    };
    window.addEventListener('kinetix:cloud-synced', onCloudSynced);
    return () => window.removeEventListener('kinetix:cloud-synced', onCloudSynced);
  }, [view]);
  useEffect(() => { setTplPage(1); }, [tplSearch, categoryFilter, tagFilter, durationFilter]);
  useEffect(() => {
    if (!archivePreview && view === 'list') return;
    return registerBackHandler(() => {
      if (archivePreview) {
        setArchivePreview(null);
        return true;
      }
      if (view !== 'list') {
        setIsViewOnly(false);
        setView('list');
        void refreshData();
        return true;
      }
      return false;
    });
  }, [view, archivePreview]);

  const TAG_OPTIONS = [
    { id: 'fuerza', label: '💪 Fuerza', badgeClass: 'bg-red-500/15 border-red-500/35 text-red-300' },
    { id: 'potencia', label: '⚡ Potencia', badgeClass: 'bg-amber-500/15 border-amber-500/35 text-amber-300' },
    { id: 'hipertrofia', label: '🧱 Hipertrofia', badgeClass: 'bg-cyan-500/15 border-cyan-500/35 text-cyan-300' },
    { id: 'metabolico', label: '🔥 Metabólico', badgeClass: 'bg-orange-500/15 border-orange-500/35 text-orange-300' },
    { id: 'movilidad', label: '🧘 Movilidad', badgeClass: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300' }
  ] as const;

  const normalizeTxt = (val?: string) =>
    (val || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  const estimateTemplateDuration = (tpl: Workout): number => {
    const explicit = tpl.estimatedDurationMin ?? tpl.exercises?.[0]?._tplDuration;
    if (explicit && explicit > 0) return Math.round(explicit);
    const exs = tpl.exercises || [];
    if (exs.length === 0) return 0;
    let totalMin = 4; // calentamiento / transición inicial
    for (const ex of exs) {
      if (ex.method === 'tabata') {
        const rounds = ex.tabataConfig?.rounds || 8;
        const work = ex.tabataConfig?.workTimeSec || 20;
        const rest = ex.tabataConfig?.restTimeSec || 10;
        totalMin += (rounds * (work + rest)) / 60 + 2;
      } else if (ex.method === 'emom') {
        totalMin += (ex.emomConfig?.durationMin || 10) + 2;
      } else {
        const sets = ex.targetSets || 3;
        const restSec = ex.targetRest ?? 90;
        const isSuperset = ex.method === 'biserie' || ex.method === 'triserie' || ex.method === 'giant_set';
        const chainFactor = isSuperset ? 1.45 : 1;
        totalMin += sets * (0.75 * chainFactor + restSec / 60) + 1.5;
      }
    }
    return Math.max(15, Math.round(totalMin / 5) * 5);
  };

  const getTemplateTags = (tpl: Workout): string[] => {
    const explicit = tpl.tags?.length
      ? tpl.tags
      : tpl.exercises?.[0]?._tplTags?.length
      ? tpl.exercises[0]._tplTags
      : null;
    if (explicit && explicit.length > 0) return explicit;

    const detected = new Set<string>();
    const titleBlob = normalizeTxt(`${tpl.name} ${tpl.publicTitle || ''}`);
    const exs = tpl.exercises || [];

    if (/fuerza|max|5x5|powerlifting|ahap|top set|pesado|basico/.test(titleBlob)) detected.add('fuerza');
    if (/potencia|explosiv|halterofilia|clean|snatch|jerk|pliometr|salto|velocidad/.test(titleBlob)) detected.add('potencia');
    if (/hipertrofia|volumen|torso|pierna|upper|lower|push|pull|empuje|traccion|brazo|full body|estetica/.test(titleBlob)) detected.add('hipertrofia');
    if (/metabol|hiit|tabata|emom|cardio|circuito|quema|viaje|vacaciones/.test(titleBlob) || tpl.category === 'travel') detected.add('metabolico');
    if (/movilidad|flexibilidad|estiramiento|recovery|activacion|yoga|descarga/.test(titleBlob)) detected.add('movilidad');

    for (const ex of exs) {
      const exBlob = normalizeTxt(ex.name);
      const libMatch = libraryExercises.find(le => le.id === ex.exerciseId);
      const groupBlob = normalizeTxt(libMatch?.muscleGroup);
      const repsNum = parseInt(String(ex.targetReps || '').replace(/[^0-9]/g, ''), 10);

      if (ex.method === 'ahap' || ex.method === 'topset_backoff' || ex.method === 'clusters' || ex.setType === 'top_set' || (repsNum > 0 && repsNum <= 6)) {
        detected.add('fuerza');
      }
      if (ex.exerciseId?.startsWith('hal-') || /clean|snatch|jerk|push press|thruster|swing|salto|box jump|med ball|explosiv/.test(exBlob)) {
        detected.add('potencia');
      }
      if (ex.method === 'dropset' || ex.method === 'biserie' || ex.method === 'triserie' || ex.method === 'giant_set' || ex.method === 'restpause' || (repsNum >= 8 && repsNum <= 15)) {
        detected.add('hipertrofia');
      }
      if (ex.method === 'tabata' || ex.method === 'emom' || ex.exerciseId?.startsWith('fn-') || /burpee|battle rope|cardio|metabolic|sprint/.test(`${exBlob} ${groupBlob}`)) {
        detected.add('metabolico');
      }
      if (ex.exerciseId?.startsWith('flx-') || /movilidad|flexibilidad|estiramiento|cat-cow|pigeon|world greatest|cossack/.test(`${exBlob} ${groupBlob}`)) {
        detected.add('movilidad');
      }
    }

    if (detected.size === 0 && exs.length > 0) detected.add('hipertrofia');
    return Array.from(detected);
  };

  const getTemplateOrderScore = (tpl: Workout): number => {
    if (tpl.id.startsWith('tpl-')) {
      const n = Number(tpl.id.replace('tpl-', ''));
      if (Number.isFinite(n)) return n;
    }
    if (tpl.id.startsWith('preset-')) return 0;
    return 1;
  };

  const sortTemplatesNewestFirst = (list: Workout[]): Workout[] => {
    return [...list].sort((a, b) => getTemplateOrderScore(b) - getTemplateOrderScore(a));
  };

  const refreshData = async () => {
    setAthletes(storageService.ensureOwnerProfilesLocal());
    let cloudTemplatesArrived = false;
    const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
    const [all, , syncedExercises] = await Promise.all([
      storageService.getTemplates(undefined, {
        forceCloud: isOnline,
        onRevalidate: (fresh) => {
          cloudTemplatesArrived = true;
          setTemplates(sortTemplatesNewestFirst(fresh.filter(t => t.isTemplate !== false)));
        }
      }),
      storageService.syncAthletesFromCloud(),
      storageService.syncExercisesFromCloud(),
      calendarService.syncCalendarFromCloud()
    ]);
    if (!cloudTemplatesArrived) {
      setTemplates(sortTemplatesNewestFirst(all.filter(t => t.isTemplate !== false)));
    }
    setAthletes(storageService.ensureOwnerProfilesLocal());
    setLibraryExercises(syncedExercises);
    setExerciseCount(syncedExercises.length);
  };

  const handlePrepareArchive = async () => {
    setIsArchiving(true);
    const info = await storageService.fetchArchivableRoutines(60);
    setIsArchiving(false);
    if (info.workouts.length === 0 && info.oldEventsCount === 0) {
      notify('✨ Base limpia: no hay rutinas personalizadas o eventos con más de 60 días.');
      return;
    }
    setArchivePreview(info);
  };

  const handleConfirmArchiveAndDownload = async () => {
    if (!archivePreview) return;
    setIsArchiving(true);
    if (archivePreview.workouts.length > 0) {
      exportWorkoutsToCSV(archivePreview.workouts, `kinetix_archivo_${archivePreview.cutoffIso}.csv`);
    }
    const { deletedWorkouts } = await storageService.purgeArchivedRoutines(
      archivePreview.workouts.map(w => w.id),
      archivePreview.cutoffIso
    );
    setArchivePreview(null);
    setIsArchiving(false);
    await refreshData();
    notify(`🗄️ Archivo Excel descargado y depurados ${deletedWorkouts} registros antiguos (>60 días) sin tocar plantillas maestras.`);
  };

  const notify = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  const pushListUndo = (snapshot: Workout[]) => {
    setListUndoStack(prev => [...prev.slice(-10), JSON.parse(JSON.stringify(snapshot))]);
  };

  const handleListUndo = async () => {
    if (listUndoStack.length === 0) return;
    const prev = listUndoStack[listUndoStack.length - 1];
    setListUndoStack(s => s.slice(0, -1));
    await storageService.replaceAllTemplates(prev);
    await refreshData();
    notify('↩ Cambio en rutinas deshecho.');
  };

  const updateEditingWithUndo = (nextTemplate: Workout) => {
    if (editingTemplate) {
      setEditorUndoStack(prev => [...prev.slice(-15), JSON.parse(JSON.stringify(editingTemplate))]);
    }
    setEditingTemplate(nextTemplate);
  };

  const handleEditorUndo = () => {
    if (editorUndoStack.length === 0) return;
    const prev = editorUndoStack[editorUndoStack.length - 1];
    setEditorUndoStack(s => s.slice(0, -1));
    setEditingTemplate(prev);
  };

  const prepareTemplateForSave = (tpl: Workout): Workout => {
    const prepared: Workout = JSON.parse(JSON.stringify(tpl));
    prepared.isTemplate = true;
    if (Array.isArray(prepared.exercises) && prepared.exercises.length > 0) {
      prepared.exercises = prepared.exercises.map((ex, idx) => {
        if (idx === 0) {
          return {
            ...ex,
            _tplTags: prepared.tags && prepared.tags.length > 0 ? prepared.tags : undefined,
            _tplDuration: prepared.estimatedDurationMin && prepared.estimatedDurationMin > 0 ? prepared.estimatedDurationMin : undefined
          };
        }
        const copy = { ...ex };
        delete copy._tplTags;
        delete copy._tplDuration;
        return copy;
      });
      prepared.exercises = packWarmupIntoExercises(prepared.exercises, prepared.warmup);
      prepared.exercises = packCooldownIntoExercises(prepared.exercises, prepared.cooldown);
    }
    return prepared;
  };

  const handleSaveTemplate = async () => {
    if (!editingTemplate || !editingTemplate.name.trim()) {
      setErrorMsg('Ingresa un nombre para la rutina antes de guardar.');
      setTimeout(() => setErrorMsg(null), 3500);
      return;
    }
    const prepared = prepareTemplateForSave(editingTemplate);
    pushListUndo(templates);
    const saveRes = await storageService.saveTemplate(prepared);
    await refreshData();
    setView('list');
    setEditingTemplate(null);
    setEditorUndoStack([]);
    if (saveRes && !saveRes.synced) {
      setErrorMsg(`"${prepared.name}" guardada solo local (${saveRes.error || 'falló nube Supabase'}).`);
      setTimeout(() => setErrorMsg(null), 6000);
    } else {
      notify(`✅ Rutina "${prepared.name}" guardada y sincronizada en la nube.`);
    }
  };

  const handleDeleteTemplate = async (id: string, name: string) => {
    pushListUndo(templates);
    await storageService.deleteTemplate(id);
    setConfirmDeleteId(null);
    await refreshData();
    notify(`🗑 Rutina "${name}" eliminada. Puedes usar "Deshacer" para recuperarla.`);
  };

  const handleDuplicateTemplate = async (tpl: Workout) => {
    pushListUndo(templates);
    const copy: Workout = JSON.parse(JSON.stringify(tpl));
    copy.id = `tpl-${Date.now()}`;
    copy.name = `${tpl.name} (Copia)`;
    copy.isTemplate = true;
    await storageService.saveTemplate(copy);
    await refreshData();
    notify(`📑 Rutina duplicada: "${copy.name}".`);
  };

  const handleImportWorkoutsCSV = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const text = ev.target?.result as string;
      const imported = parseWorkoutsFromCSV(text, storageService.getExercises());
      if (imported.length === 0) {
        setErrorMsg('No se encontraron rutinas válidas en el archivo Excel/CSV.');
        setTimeout(() => setErrorMsg(null), 3500);
        return;
      }
      pushListUndo(templates);
      for (const w of imported) {
        await storageService.saveTemplate(w);
      }
      await refreshData();
      notify(`📊 Excel importado: ${imported.length} rutina(s) cargadas correctamente.`);
    };
    reader.readAsText(file, 'UTF-8');
    e.target.value = '';
  };

  const applyDurationPreset = (
    preset: 'today' | '1w' | '2w' | 'month_end' | '4w' | '8w' | 'custom',
    baseStart?: string
  ) => {
    if (baseStart !== undefined && !isValidIsoDate(baseStart)) return;
    const start = baseStart || projConfig.startDate;
    if (!isValidIsoDate(start)) return;
    let end = projConfig.endDate;
    if (preset === 'today') end = start;
    else if (preset === '1w') end = addDaysIso(start, 6);
    else if (preset === '2w') end = addDaysIso(start, 13);
    else if (preset === 'month_end') end = getEndOfMonthIso(start);
    else if (preset === '4w') end = addDaysIso(start, 27);
    else if (preset === '8w') end = addDaysIso(start, 55);
    else if (!isValidIsoDate(end) || end < start) end = start;

    const sMs = new Date(`${start}T12:00:00`).getTime();
    const eMs = new Date(`${end}T12:00:00`).getTime();
    const spanDays = Math.max(1, Math.round((eMs - sMs) / 86400000) + 1);
    const weeks = Math.max(1, Math.min(12, Math.ceil(spanDays / 7)));
    setProjConfig(prev => ({ ...prev, startDate: start, endDate: end, durationPreset: preset, weeks }));
  };

  const countRangeMatches = (startStr: string, endStr: string, days: number[]): number => {
    const s = new Date(`${startStr}T12:00:00`);
    const e = new Date(`${endStr}T12:00:00`);
    if (isNaN(s.getTime()) || isNaN(e.getTime()) || e < s || days.length === 0) return 0;
    const set = new Set(days);
    const cur = new Date(s);
    let count = 0;
    let guard = 0;
    while (cur <= e && guard < 180) {
      guard++;
      if (set.has(cur.getDay())) count++;
      cur.setDate(cur.getDate() + 1);
    }
    return count;
  };

  const getEffectiveDaysForPerson = (personId: string): number[] => {
    return projConfig.perAthleteDays[personId] ?? projConfig.days;
  };

  const togglePersonDay = (personId: string, dayId: number) => {
    setProjConfig(prev => {
      const current = prev.perAthleteDays[personId] ?? prev.days;
      const next = current.includes(dayId) ? current.filter(d => d !== dayId) : [...current, dayId];
      return {
        ...prev,
        perAthleteDays: { ...prev.perAthleteDays, [personId]: next }
      };
    });
  };

  const countConflictsForSelection = (): number => {
    if (selectedAthleteIds.length === 0) return 0;
    const events = calendarService.getEvents();
    if (!projConfig.useCalendar && (view === 'assign' || view === 'kinetix')) {
      return selectedAthleteIds.filter(aid =>
        events.some(ev => ev.type === 'workout' && ev.start.startsWith(projConfig.startDate) && ev.athleteIds.includes(aid))
      ).length;
    }
    const s = new Date(`${projConfig.startDate}T12:00:00`);
    const e = new Date(`${projConfig.endDate}T12:00:00`);
    if (isNaN(s.getTime()) || isNaN(e.getTime()) || e < s) return 0;
    let conflicts = 0;
    for (const aid of selectedAthleteIds) {
      const daySet = new Set(getEffectiveDaysForPerson(aid));
      if (daySet.size === 0) continue;
      const cur = new Date(s);
      let guard = 0;
      while (cur <= e && guard < 180) {
        guard++;
        if (daySet.has(cur.getDay())) {
          const dIso = calendarService.getLocalDateStr(cur);
          if (events.some(ev => ev.type === 'workout' && ev.start.startsWith(dIso) && ev.athleteIds.includes(aid))) {
            conflicts++;
          }
        }
        cur.setDate(cur.getDate() + 1);
      }
    }
    return conflicts;
  };

  const openAssignOrMeso = (tpl: Workout, targetView: 'assign' | 'meso') => {
    const today = getTodayStr();
    setProjConfig(prev => ({
      ...prev,
      startDate: today,
      endDate: getEndOfMonthIso(today),
      durationPreset: 'month_end',
      perAthleteDays: {},
      useCalendar: true
    }));
    setAssignTarget(tpl);
    setAssignLocation('');
    setView(targetView);
  };

  const openKinetixScheduler = () => {
    const today = getTodayStr();
    setProjConfig(prev => ({
      ...prev,
      startDate: today,
      endDate: getEndOfMonthIso(today),
      durationPreset: 'month_end',
      perAthleteDays: {},
      useCalendar: true
    }));
    setKinetixTitle('Entrenamiento Presencial Kinetix');
    setAssignTarget(null);
    setView('kinetix');
  };

  const handleScheduleKinetixDays = async () => {
    if (selectedAthleteIds.length === 0) {
      setErrorMsg('Selecciona al menos una persona (atleta o coach).');
      setTimeout(() => setErrorMsg(null), 3500);
      return;
    }
    if (projConfig.useCalendar) {
      const missingDays = selectedAthleteIds.some(id => getEffectiveDaysForPerson(id).length === 0);
      if (missingDays) {
        setErrorMsg('Selecciona al menos un día semanal (general o por persona).');
        setTimeout(() => setErrorMsg(null), 3500);
        return;
      }
    }
    const effectiveEnd = projConfig.useCalendar ? projConfig.endDate : projConfig.startDate;
    const res = await calendarService.scheduleKinetixDaysAsync(
      selectedAthleteIds,
      projConfig.startDate,
      effectiveEnd,
      projConfig.perAthleteDays,
      projConfig.days,
      {
        title: kinetixTitle,
        preserveExisting: projConfig.preserveExisting
      }
    );
    await refreshData();
    if (!res.success) {
      setErrorMsg(res.error || 'No se pudieron agendar los días Kinetix.');
      setTimeout(() => setErrorMsg(null), 5000);
      return;
    }
    if (!res.synced && res.error) {
      setErrorMsg(`Guardado local (${res.added} día(s)), pero falló nube Supabase: ${res.error}`);
      setTimeout(() => setErrorMsg(null), 6500);
    } else {
      notify(`📍 Kinetix agendado: ${res.added} día(s) presencial(es) para ${selectedAthleteIds.length} persona(s)${res.skipped > 0 ? ` · ${res.skipped} día(s) respetados` : ''}.`);
    }
    setView('list');
    setSelectedAthleteIds([]);
  };

  const handleCreateMesocycle = async () => {
      if (!assignTarget || selectedAthleteIds.length === 0) {
          setErrorMsg("Selecciona al menos una persona (atleta o coach).");
          setTimeout(() => setErrorMsg(null), 3500);
          return;
      }
      const missingDays = selectedAthleteIds.some(id => getEffectiveDaysForPerson(id).length === 0);
      if (missingDays) {
          setErrorMsg("Selecciona al menos un día semanal (general o por persona).");
          setTimeout(() => setErrorMsg(null), 3500);
          return;
      }
      
      const cloudErrors: string[] = [];
      if (assignTarget.isTemplate !== false) {
          const masterSync = await storageService.saveTemplate(prepareTemplateForSave(assignTarget));
          if (!masterSync.synced && masterSync.error) cloudErrors.push(masterSync.error);
      }

      for (const athleteId of selectedAthleteIds) {
          const personDays = getEffectiveDaysForPerson(athleteId);
          const mesocycleSessions = storageService.cloneWithProgression(
              assignTarget, 
              athleteId,
              projConfig.weeks, 
              projConfig.incWeight, 
              projConfig.incReps
          );

          for (const session of mesocycleSessions) {
              const sRes = await storageService.saveTemplate(session);
              if (!sRes.synced && sRes.error) cloudErrors.push(sRes.error);
          }

          for (let weekIdx = 0; weekIdx < mesocycleSessions.length; weekIdx++) {
              const session = mesocycleSessions[weekIdx];
              const weekStart = addDaysIso(projConfig.startDate, weekIdx * 7);
              const weekEnd = addDaysIso(weekStart, 6) < projConfig.endDate ? addDaysIso(weekStart, 6) : projConfig.endDate;
              const calRes = await calendarService.projectDateRangeAsync(
                  session,
                  { id: athleteId } as any,
                  personDays,
                  weekStart,
                  weekEnd,
                  assignLocation || undefined,
                  { preserveExisting: projConfig.preserveExisting }
              );
              if (!calRes.synced && calRes.error) cloudErrors.push(calRes.error);
          }
      }

      await refreshData();
      if (cloudErrors.length > 0) {
          setErrorMsg(`Guardado local, pero falló nube Supabase: ${cloudErrors[0]}`);
          setTimeout(() => setErrorMsg(null), 6500);
      } else {
          notify(`✅ Mesociclo (${projConfig.startDate} → ${projConfig.endDate}) sincronizado en nube para ${selectedAthleteIds.length} persona(s).`);
      }
      setView('list');
      setSelectedAthleteIds([]);
  };

  const handleAssignDirect = async () => {
      if (!assignTarget || selectedAthleteIds.length === 0) {
          setErrorMsg("Selecciona al menos un atleta o coach.");
          setTimeout(() => setErrorMsg(null), 3500);
          return;
      }
      if (projConfig.useCalendar) {
          const hasAnyInvalid = selectedAthleteIds.some(id => countRangeMatches(projConfig.startDate, projConfig.endDate, getEffectiveDaysForPerson(id)) === 0);
          if (hasAnyInvalid) {
              setErrorMsg("Elige al menos un día semanal que coincida dentro del rango de fechas.");
              setTimeout(() => setErrorMsg(null), 3500);
              return;
          }
      }
      
      let totalScheduled = 0;
      let totalSkipped = 0;
      const cloudErrors: string[] = [];

      if (assignTarget.isTemplate !== false) {
          const masterSync = await storageService.saveTemplate(prepareTemplateForSave(assignTarget));
          if (!masterSync.synced && masterSync.error) cloudErrors.push(masterSync.error);
      }

      for (const athleteId of selectedAthleteIds) {
          const instance: Workout = JSON.parse(JSON.stringify(assignTarget));
          instance.id = `direct-${athleteId}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
          instance.assignedTo = athleteId;
          instance.isTemplate = false;
          instance.location = assignLocation || undefined;
          if (!projConfig.useCalendar) {
            instance.scheduledDate = projConfig.startDate;
          }
          
          const tplRes = await storageService.saveTemplate(instance);
          if (!tplRes.synced && tplRes.error) cloudErrors.push(tplRes.error);

          if (projConfig.useCalendar) {
            const personDays = getEffectiveDaysForPerson(athleteId);
            const res = await calendarService.projectDateRangeAsync(
                instance, 
                { id: athleteId } as any, 
                personDays,
                projConfig.startDate, 
                projConfig.endDate,
                assignLocation || undefined,
                { preserveExisting: projConfig.preserveExisting }
            );
            totalScheduled += res.added;
            totalSkipped += res.skipped;
            if (!res.synced && res.error) cloudErrors.push(res.error);
          } else {
            const res = await calendarService.projectDateRangeAsync(
                instance,
                { id: athleteId } as any,
                [new Date(`${projConfig.startDate}T12:00:00`).getDay()],
                projConfig.startDate,
                projConfig.startDate,
                assignLocation || undefined,
                { preserveExisting: projConfig.preserveExisting }
            );
            totalScheduled += res.added;
            totalSkipped += res.skipped;
            if (!res.synced && res.error) cloudErrors.push(res.error);
          }
      }
      
      if (cloudErrors.length > 0) {
          setErrorMsg(`Asignado local (${totalScheduled} sesiones), pero falló subida a Supabase: ${cloudErrors[0]}`);
          setTimeout(() => setErrorMsg(null), 6500);
      } else {
          notify(
            projConfig.useCalendar
              ? `✅ Propagada y sincronizada en nube a ${selectedAthleteIds.length} persona(s) · ${totalScheduled} sesiones (${projConfig.startDate} → ${projConfig.endDate})${totalSkipped > 0 ? ` · ${totalSkipped} días ocupados respetados` : ''}.`
              : `⚡ Asignada y sincronizada para hoy ${projConfig.startDate} a ${selectedAthleteIds.length} persona(s).`
          );
      }
      await refreshData();
      setView('list');
      setSelectedAthleteIds([]);
  };

  const WEEK_DAYS = [
      { id: 1, label: 'L' }, { id: 2, label: 'M' }, { id: 3, label: 'X' }, 
      { id: 4, label: 'J' }, { id: 5, label: 'V' }, { id: 6, label: 'S' }, { id: 0, label: 'D' }
  ];

  const toggleDay = (id: number) => {
    setProjConfig(prev => ({
        ...prev,
        days: prev.days.includes(id) ? prev.days.filter(d => d !== id) : [...prev.days, id]
    }));
  };

  const moveBlock = (idx: number, direction: -1 | 1) => {
    if (!editingTemplate) return;
    const arr = [...editingTemplate.exercises];
    const target = idx + direction;
    if (target < 0 || target >= arr.length) return;
    [arr[idx], arr[target]] = [arr[target], arr[idx]];
    updateEditingWithUndo({ ...editingTemplate, exercises: arr });
  };

  const addBlock = (exerciseId?: string) => {
    if (!editingTemplate) return;
    const allExs = storageService.getExercises();
    const chosen = (exerciseId ? allExs.find(e => e.id === exerciseId) : allExs[0]) || allExs[0] || { id: 'ch-01', name: 'Press de Banca Plano con Barra', muscleGroup: 'Pecho', videoUrl: '', technique: '' };
    const newEx: WorkoutExercise = {
        exerciseId: chosen.id,
        name: chosen.name,
        targetSets: 3,
        targetReps: '10',
        targetLoad: '',
        targetRest: 90,
        targetRir: '2',
        tempo: '3-0-1-0',
        setType: 'straight',
        coachCue: chosen.technique,
        method: 'standard',
        videoUrl: chosen.videoUrl
    };
    updateEditingWithUndo({
        ...editingTemplate,
        exercises: [...(editingTemplate.exercises || []), newEx]
    });
  };

  return (
    <div className="pt-6 md:pt-8 pb-32 px-4 md:px-8 max-w-7xl mx-auto min-h-screen">
       <div className="mb-8 flex flex-col lg:flex-row justify-between items-start lg:items-end gap-4">
          <div>
             <p className="text-[10px] font-black text-red-600 uppercase tracking-[0.4em] mb-1">Control Total Coach & Dueña</p>
             <h1 className="text-3xl md:text-5xl font-black uppercase italic tracking-tighter text-white leading-tight">
                {view === 'list' ? 'Gestor de Rutinas' : view === 'editor' ? (isViewOnly ? 'Modo Visualización' : 'Diseñador de Rutinas') : view === 'meso' ? 'Planificador de Mesociclos' : view === 'library' ? 'Biblioteca de Ejercicios' : view === 'kinetix' ? 'Días en Kinetix' : 'Asignar Rutina'}
             </h1>
          </div>
          {view === 'list' && (
             <div className="flex flex-wrap gap-2.5">
                {listUndoStack.length > 0 && (
                  <button
                    onClick={handleListUndo}
                    className="px-4 py-3 rounded-xl bg-amber-500/15 hover:bg-amber-500 text-amber-300 hover:text-black border border-amber-500/40 text-[10px] font-black uppercase tracking-wider transition-all min-h-[44px]"
                  >
                    ↩ Deshacer ({listUndoStack.length})
                  </button>
                )}
                <button
                  onClick={async () => {
                    const cloudCheck = await storageService.inspectCloudTemplatesRaw();
                    const fresh = await storageService.getTemplates(undefined, { forceCloud: true });
                    await calendarService.syncCalendarFromCloud();
                    const masters = sortTemplatesNewestFirst(fresh.filter(t => t.isTemplate !== false));
                    setTemplates(masters);
                    if (!cloudCheck.ok) {
                      setErrorMsg(`Error Supabase: ${cloudCheck.error || 'sin conexión'}${cloudCheck.pendingLocalCount > 0 ? ` (${cloudCheck.pendingLocalCount} pendiente(s) por subir en este dispositivo)` : ''}`);
                      setTimeout(() => setErrorMsg(null), 7000);
                    } else if (cloudCheck.customMasters.length === 0 && cloudCheck.assignedCount === 0) {
                      notify(`☁️ Supabase OK (${cloudCheck.totalCloud} filas), pero aún no hay rutinas personalizadas subidas desde ningún dispositivo.`);
                    } else {
                      notify(`☁️ Supabase en vivo: ${cloudCheck.customMasters.length} rutina(s) propia(s) + ${cloudCheck.assignedCount} asignada(s)${cloudCheck.pendingLocalCount > 0 ? ` · ${cloudCheck.pendingLocalCount} pendiente(s)` : ''}.`);
                    }
                  }}
                  className="px-4 py-3 rounded-xl bg-cyan-500/10 hover:bg-cyan-500 text-cyan-300 hover:text-black border border-cyan-500/30 text-[10px] font-black uppercase tracking-wider transition-all min-h-[44px]"
                  title="Traer y fusionar todas las rutinas desde Supabase"
                >
                  ☁️ Sincronizar
                </button>
                <button
                  onClick={async () => {
                    await storageService.restorePresetTemplates();
                    await refreshData();
                    notify('✅ Rutinas base Kinetix restauradas en tu biblioteca.');
                  }}
                  className="px-4 py-3 rounded-xl bg-white/5 hover:bg-white/15 text-white/80 hover:text-white border border-white/15 text-[10px] font-black uppercase tracking-wider transition-all min-h-[44px]"
                  title="Asegura tener visibles las 8 rutinas base Kinetix"
                >
                  🔄 Restaurar Base
                </button>
                <button
                  onClick={() => downloadWorkoutsTemplateCSV()}
                  className="px-4 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-white/70 hover:text-white border border-white/10 text-[10px] font-black uppercase tracking-wider transition-all min-h-[44px]"
                >
                  📄 Plantilla Excel
                </button>
                <input type="file" accept=".csv,text/csv" ref={csvInputRef} onChange={handleImportWorkoutsCSV} className="hidden" />
                <button
                  onClick={() => csvInputRef.current?.click()}
                  className="px-4 py-3 rounded-xl bg-cyan-500/15 hover:bg-cyan-500 text-cyan-300 hover:text-black border border-cyan-500/40 text-[10px] font-black uppercase tracking-wider transition-all min-h-[44px]"
                >
                  ⬆ Subir Excel
                </button>
                <button
                  onClick={() => {
                    exportWorkoutsToCSV(templates);
                    notify('📥 Rutinas exportadas a Excel (.csv).');
                  }}
                  className="px-4 py-3 rounded-xl bg-emerald-500/15 hover:bg-emerald-500 text-emerald-300 hover:text-black border border-emerald-500/40 text-[10px] font-black uppercase tracking-wider transition-all min-h-[44px]"
                >
                  ⬇ Exportar Excel
                </button>
                <button
                  onClick={() => {
                    exportWorkoutsToXML(templates);
                    notify('📦 Rutinas exportadas en formato XML.');
                  }}
                  className="px-4 py-3 rounded-xl bg-violet-500/15 hover:bg-violet-500 text-violet-300 hover:text-black border border-violet-500/40 text-[10px] font-black uppercase tracking-wider transition-all min-h-[44px]"
                >
                  ⬇ Exportar XML
                </button>
                <button
                  onClick={handlePrepareArchive}
                  disabled={isArchiving}
                  className="px-4 py-3 rounded-xl bg-amber-500/10 hover:bg-amber-500 text-amber-300 hover:text-black border border-amber-500/30 text-[10px] font-black uppercase tracking-wider transition-all min-h-[44px] disabled:opacity-40"
                  title="Descarga en Excel y limpia rutinas personalizadas de hace +60 días para mantener ligera la nube"
                >
                  {isArchiving ? 'Revisando...' : '🗄️ Archivar >60d'}
                </button>
                <button 
                  onClick={() => setView('library')} 
                  className="bg-red-600/15 border border-red-500/40 text-red-300 hover:bg-red-600 hover:text-white px-4 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-2 min-h-[44px]"
                >
                  <span>📚</span> Ejercicios ({exerciseCount})
                </button>
                <button
                  type="button"
                  onClick={openKinetixScheduler}
                  className="bg-amber-500/15 hover:bg-amber-500 text-amber-300 hover:text-black border border-amber-500/40 px-4 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-1.5 min-h-[44px]"
                  title="Marcar días presenciales en Kinetix Functional Zone para 1 o varias personas sin agregar ejercicios"
                >
                  <span>📍</span> Día Kinetix
                </button>
                <button 
                  onClick={() => {
                    setIsViewOnly(false);
                    setEditorUndoStack([]);
                    setEditingTemplate({ id: `tpl-${Date.now()}`, name: '', publicTitle: '', category: 'general', day: 1, exercises: [], isTemplate: true }); 
                    setView('editor');
                  }} 
                  className="bg-red-600 hover:bg-red-500 text-white px-5 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest shadow-lg transition-all min-h-[44px]"
                >
                  + Nueva Rutina
                </button>
             </div>
          )}
          {view !== 'list' && (
             <div className="flex flex-wrap gap-2">
                {view === 'editor' && (
                  <button
                    type="button"
                    onClick={() => setIsViewOnly(v => !v)}
                    className={`px-4 py-3 rounded-xl text-[10px] font-black uppercase tracking-wider border transition-all min-h-[44px] ${
                      isViewOnly
                        ? 'bg-cyan-500 text-black border-cyan-400 shadow-lg'
                        : 'bg-cyan-500/15 hover:bg-cyan-500 text-cyan-300 hover:text-black border-cyan-500/40'
                    }`}
                    title={isViewOnly ? 'Desbloquear edición de la rutina' : 'Bloquear inputs para revisar estructura sin riesgo de editar'}
                  >
                    {isViewOnly ? '✎ Habilitar Edición' : '👁️ Modo Visualización'}
                  </button>
                )}
                {view === 'editor' && !isViewOnly && editorUndoStack.length > 0 && (
                  <button
                    onClick={handleEditorUndo}
                    className="px-4 py-3 rounded-xl bg-amber-500/15 hover:bg-amber-500 text-amber-300 hover:text-black border border-amber-500/40 text-[10px] font-black uppercase tracking-wider transition-all min-h-[44px]"
                  >
                    ↩ Deshacer Edición ({editorUndoStack.length})
                  </button>
                )}
                {view === 'editor' && !isViewOnly && editingTemplate && editingTemplate.name.trim() && (
                  <button
                    type="button"
                    onClick={async () => {
                      const prepared = prepareTemplateForSave(editingTemplate);
                      const saveRes = await storageService.saveTemplate(prepared);
                      if (!saveRes.synced) {
                        setErrorMsg(`No se pudo subir a Supabase (${saveRes.error || 'red'}), revisa conexión.`);
                        setTimeout(() => setErrorMsg(null), 5000);
                      }
                      await refreshData();
                      openAssignOrMeso(prepared, 'assign');
                    }}
                    className="px-5 py-3 rounded-xl bg-cyan-600/20 hover:bg-cyan-600 text-cyan-300 hover:text-white border border-cyan-500/40 text-[10px] font-black uppercase tracking-wider transition-all min-h-[44px]"
                  >
                    Guardar y Asignar →
                  </button>
                )}
                <button onClick={() => { setIsViewOnly(false); setView('list'); refreshData(); }} className="bg-white/5 border border-white/10 hover:bg-white hover:text-black px-6 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all min-h-[44px]">← Regresar a Rutinas</button>
             </div>
          )}
       </div>

       {/* BARRA FIJA MÓVIL PARA REGRESAR DESDE CUALQUIER SUBPANTALLA SIN HACER SCROLL */}
       {view !== 'list' && (
         <div className="sticky top-[96px] lg:top-[64px] z-[300] mb-5 bg-[#0F0F11]/95 backdrop-blur-xl border border-white/15 rounded-2xl px-3 py-2.5 flex items-center justify-between gap-2 shadow-xl">
           <button
             type="button"
             onClick={() => { setIsViewOnly(false); setView('list'); void refreshData(); }}
             className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white hover:text-black text-[10px] font-black uppercase tracking-wider text-white transition-all shrink-0"
           >
             ← Regresar a Rutinas
           </button>
           <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
             {view === 'editor' && (
               <button
                 type="button"
                 onClick={() => setIsViewOnly(v => !v)}
                 className={`px-3 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider border shrink-0 transition-all ${
                   isViewOnly
                     ? 'bg-cyan-500 text-black border-cyan-400'
                     : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40'
                 }`}
               >
                 {isViewOnly ? '✎ Editar' : '👁️ Ver'}
               </button>
             )}
             {view === 'editor' && !isViewOnly && (
               <button
                 type="button"
                 onClick={handleSaveTemplate}
                 className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-black uppercase tracking-wider shrink-0 transition-all"
               >
                 Guardar ✓
               </button>
             )}
           </div>
         </div>
       )}

       {/* NOTIFICACIONES TOAST & ERROR */}
       {toastMsg && (
         <div className="mb-6 p-4 rounded-2xl bg-green-500/10 border border-green-500/30 text-green-400 text-xs font-black uppercase tracking-wider animate-in fade-in flex items-center justify-between">
           <span>{toastMsg}</span>
           <button onClick={() => setToastMsg(null)} className="text-white/40 hover:text-white text-xs px-2">✕</button>
         </div>
       )}
       {errorMsg && (
         <div className="mb-6 p-4 rounded-2xl bg-red-600/10 border border-red-500/30 text-red-400 text-xs font-black uppercase tracking-wider animate-in fade-in flex items-center justify-between">
           <span>⚠️ {errorMsg}</span>
           <button onClick={() => setErrorMsg(null)} className="text-white/40 hover:text-white text-xs px-2">✕</button>
         </div>
       )}
       {archivePreview && (
         <div className="mb-6 p-5 rounded-2xl bg-amber-950/50 border border-amber-500/40 space-y-3 animate-in fade-in">
           <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
             <div>
               <p className="text-xs font-black uppercase tracking-wider text-amber-300">
                 🗄️ Archivo Histórico anterior a {archivePreview.cutoffIso}
               </p>
               <p className="text-xs text-white/75 mt-1">
                 Se encontraron <strong>{archivePreview.workouts.length}</strong> rutinas personalizadas antiguas y <strong>{archivePreview.oldEventsCount}</strong> eventos de calendario pasados. Primero se descargará el respaldo en Excel (.csv) y luego se liberará ese espacio en Supabase (sin tocar plantillas maestras ni PRs).
               </p>
             </div>
             <div className="flex items-center gap-2 shrink-0">
               <button
                 type="button"
                 onClick={() => setArchivePreview(null)}
                 className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-black uppercase text-white"
               >
                 Cancelar
               </button>
               <button
                 type="button"
                 disabled={isArchiving}
                 onClick={handleConfirmArchiveAndDownload}
                 className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-black uppercase tracking-wider disabled:opacity-40"
               >
                 {isArchiving ? 'Procesando...' : '⬇ Descargar Excel y Limpiar'}
               </button>
             </div>
           </div>
         </div>
       )}

       {view === 'list' && (
         <div className="space-y-5">
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={tplSearch}
                onChange={e => setTplSearch(e.target.value)}
                placeholder="🔍 Buscar rutina por nombre..."
                className="flex-1 bg-[#0F0F11] border border-white/10 focus:border-cyan-500 rounded-2xl px-4 py-3 text-xs font-bold text-white placeholder-white/30 outline-none"
              />
              <div className="flex bg-white/5 rounded-2xl p-1 gap-1 overflow-x-auto no-scrollbar">
                 {[
                   { id: 'all', label: 'Todas las Rutinas' },
                   { id: 'travel', label: '🏖️ Vacaciones / Viaje' },
                   { id: 'personalizado', label: '⭐ Personalizados Jorge' },
                   { id: 'general', label: 'Pesas & Funcional' }
                 ].map(cat => (
                   <button 
                     key={cat.id} 
                     onClick={() => setCategoryFilter(cat.id as any)}
                     className={`px-4 py-2.5 rounded-xl text-[9px] font-black uppercase tracking-wider whitespace-nowrap transition-all ${categoryFilter === cat.id ? 'bg-white text-black' : 'text-white/40 hover:text-white'}`}
                   >
                     {cat.label}
                   </button>
                 ))}
              </div>
            </div>

            {/* FILTROS POR ETIQUETAS Y DURACIÓN ESTIMADA */}
            <div className="bg-[#0F0F11] border border-white/10 rounded-2xl p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[9px] font-black uppercase tracking-widest text-white/40 mr-1">Etiqueta:</span>
                  <button
                    type="button"
                    onClick={() => setTagFilter('all')}
                    className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all ${
                      tagFilter === 'all' ? 'bg-white text-black' : 'bg-white/5 text-white/60 hover:text-white'
                    }`}
                  >
                    Todas
                  </button>
                  {TAG_OPTIONS.map(t => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTagFilter(tagFilter === t.id ? 'all' : t.id)}
                      className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider border transition-all ${
                        tagFilter === t.id
                          ? 'bg-red-600 text-white border-red-500 shadow-md'
                          : 'bg-white/5 text-white/65 border-white/10 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[9px] font-black uppercase tracking-widest text-white/40 mr-1">Duración:</span>
                  {[
                    { id: 'all', label: '⏱ Todas' },
                    { id: 'short', label: '≤ 35m' },
                    { id: 'medium', label: '36–55m' },
                    { id: 'long', label: '+55m' }
                  ].map(d => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setDurationFilter(d.id as any)}
                      className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider border transition-all ${
                        durationFilter === d.id
                          ? 'bg-cyan-500 text-black border-cyan-400'
                          : 'bg-white/5 text-white/65 border-white/10 hover:text-white'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              {(tplSearch.trim() || categoryFilter !== 'all' || tagFilter !== 'all' || durationFilter !== 'all') && (
                <div className="flex items-center justify-between pt-2 border-t border-white/10 text-[10px]">
                  <span className="text-white/50 font-semibold">Filtros activos aplicados en biblioteca maestra</span>
                  <button
                    type="button"
                    onClick={() => {
                      setTplSearch('');
                      setCategoryFilter('all');
                      setTagFilter('all');
                      setDurationFilter('all');
                    }}
                    className="text-cyan-400 hover:text-white font-black uppercase tracking-wider"
                  >
                    ✕ Limpiar filtros
                  </button>
                </div>
              )}
            </div>

            {(() => {
              const filteredTemplates = templates.filter(tpl => {
                const q = normalizeTxt(tplSearch.trim());
                const tplTags = getTemplateTags(tpl);
                const estMin = estimateTemplateDuration(tpl);
                if (q) {
                  const hay = normalizeTxt(`${tpl.name} ${tpl.publicTitle || ''} ${tplTags.join(' ')}`);
                  if (!hay.includes(q)) return false;
                }
                if (categoryFilter === 'travel' && !(tpl.category === 'travel' || normalizeTxt(tpl.name).includes('viaje') || normalizeTxt(tpl.name).includes('vacaciones'))) return false;
                if (categoryFilter === 'personalizado' && !(tpl.category === 'personalizado' || normalizeTxt(tpl.name).includes('personalizado'))) return false;
                if (categoryFilter === 'general' && tpl.category !== 'general') return false;
                if (tagFilter !== 'all' && !tplTags.includes(tagFilter)) return false;
                if (durationFilter === 'short' && estMin > 35) return false;
                if (durationFilter === 'medium' && (estMin < 36 || estMin > 55)) return false;
                if (durationFilter === 'long' && estMin <= 55) return false;
                return true;
              });
              const totalTplPages = Math.max(1, Math.ceil(filteredTemplates.length / TPL_PAGE_SIZE));
              const safeTplPage = Math.min(tplPage, totalTplPages);
              const pagedTemplates = filteredTemplates.slice((safeTplPage - 1) * TPL_PAGE_SIZE, safeTplPage * TPL_PAGE_SIZE);

              return (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-white/55 font-bold">
                    <span>
                      Mostrando <strong className="text-white">{pagedTemplates.length}</strong> de <strong className="text-white">{filteredTemplates.length}</strong> rutinas maestras
                    </span>
                    {totalTplPages > 1 && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={safeTplPage <= 1}
                          onClick={() => setTplPage(p => Math.max(1, p - 1))}
                          className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-30 text-[10px] font-black uppercase text-white"
                        >
                          ←
                        </button>
                        <span className="font-mono text-white/80 tabular-nums">Pág. {safeTplPage}/{totalTplPages}</span>
                        <button
                          type="button"
                          disabled={safeTplPage >= totalTplPages}
                          onClick={() => setTplPage(p => Math.min(totalTplPages, p + 1))}
                          className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-30 text-[10px] font-black uppercase text-white"
                        >
                          →
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="space-y-3">
                    {pagedTemplates.map(tpl => {
                      const libIdSet = new Set(libraryExercises.map(e => e.id));
                      const hasUnavailable = (tpl.exercises || []).some(block =>
                        !!block?.isUnavailable ||
                        (!!block?.exerciseId && !libIdSet.has(block.exerciseId) && !storageService.resolveExerciseId(block.exerciseId, block.name, libraryExercises)) ||
                        (!!block?.pair?.exerciseId && !libIdSet.has(block.pair.exerciseId) && !storageService.resolveExerciseId(block.pair.exerciseId, block.pair.name, libraryExercises))
                      );
                      const tplTags = getTemplateTags(tpl);
                      const estMin = estimateTemplateDuration(tpl);
                      const totalSets = (tpl.exercises || []).reduce((acc, ex) => acc + (ex.targetSets || 3), 0);
                      return (
                      <div key={tpl.id} className="group flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-[#0F0F11] border border-white/10 hover:border-white/25 p-5 md:p-6 rounded-3xl transition-all">
                          <div className="space-y-1.5">
                              <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-white/40">
                                 <span className={tpl.category === 'travel' ? 'text-cyan-400' : tpl.category === 'personalizado' ? 'text-amber-400' : 'text-red-400'}>
                                   {tpl.category === 'travel' ? '🏖️ Vacaciones' : tpl.category === 'personalizado' ? '⭐ Jorge 1-on-1' : 'Kinetix Master'}
                                 </span>
                                 <span>·</span>
                                 <span>{tpl.exercises?.length || 0} Ejercicios</span>
                                 <span>·</span>
                                 <span className="text-white/60">{totalSets} series</span>
                                 <span>·</span>
                                 <span className="text-cyan-300 font-black">⏱ ~{estMin} min</span>
                                 {hasUnavailable && (
                                   <span className="px-2 py-0.5 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[9px] font-black">
                                     ⚠️ Reasignar ejercicio no disponible
                                   </span>
                                 )}
                              </div>
                              <h3 className="text-xl font-black uppercase italic tracking-tight text-white">{tpl.name}</h3>
                              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                {tplTags.map(tagId => {
                                  const meta = TAG_OPTIONS.find(o => o.id === tagId);
                                  if (!meta) return null;
                                  return (
                                    <span key={tagId} className={`px-2 py-0.5 rounded-lg border text-[9px] font-black uppercase tracking-wider ${meta.badgeClass}`}>
                                      {meta.label}
                                    </span>
                                  );
                                })}
                                {tpl.publicTitle && tpl.publicTitle !== tpl.name && (
                                  <span className="text-[10px] text-white/35 ml-1">Vista Atleta: {tpl.publicTitle}</span>
                                )}
                              </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-end">
                              {confirmDeleteId === tpl.id ? (
                                <div className="flex items-center gap-2 bg-red-950/80 border border-red-600/50 px-3 py-2 rounded-xl">
                                  <span className="text-[9px] font-black text-red-200 uppercase">¿Eliminar rutina?</span>
                                  <button onClick={() => handleDeleteTemplate(tpl.id, tpl.name)} className="px-3 py-1 bg-red-600 text-white text-[9px] font-black rounded-lg uppercase">Sí, Borrar</button>
                                  <button onClick={() => setConfirmDeleteId(null)} className="px-3 py-1 bg-white/10 text-white text-[9px] font-black rounded-lg uppercase">Cancelar</button>
                                </div>
                              ) : (
                                <>
                                  <button onClick={() => { setIsViewOnly(true); setEditorUndoStack([]); setEditingTemplate(JSON.parse(JSON.stringify(tpl))); setView('editor'); }} className="px-3.5 py-2.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500 text-cyan-300 hover:text-black border border-cyan-500/30 text-[10px] font-black uppercase tracking-wider transition-all min-h-[42px]" title="Modo Visualización (Solo Lectura)">👁️ Ver</button>
                                  <button onClick={() => { setIsViewOnly(false); setEditorUndoStack([]); setEditingTemplate(JSON.parse(JSON.stringify(tpl))); setView('editor'); }} className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white text-white hover:text-black text-[10px] font-black uppercase tracking-wider transition-all min-h-[42px]" title="Editar">✎ Editar</button>
                                  <button onClick={() => handleDuplicateTemplate(tpl)} className="px-3.5 py-2.5 rounded-xl bg-white/5 hover:bg-white/15 text-white/70 hover:text-white text-[10px] font-black uppercase tracking-wider border border-white/10 transition-all min-h-[42px]" title="Duplicar">📑 Clonar</button>
                                  <button onClick={() => openAssignOrMeso(tpl, 'meso')} className="px-3.5 py-2.5 rounded-xl bg-blue-600/15 hover:bg-blue-600 text-blue-400 hover:text-white text-[10px] font-black uppercase tracking-wider border border-blue-500/30 transition-all min-h-[42px]">🏗 Meso</button>
                                  <button onClick={() => openAssignOrMeso(tpl, 'assign')} className="px-3.5 py-2.5 rounded-xl bg-emerald-600/15 hover:bg-emerald-600 text-emerald-400 hover:text-white text-[10px] font-black uppercase tracking-wider border border-emerald-500/30 transition-all min-h-[42px]">📅 Asignar</button>
                                  <button onClick={() => setConfirmDeleteId(tpl.id)} className="px-3 py-2.5 rounded-xl bg-red-600/15 hover:bg-red-600 text-red-400 hover:text-white text-[10px] font-black uppercase border border-red-500/20 transition-all min-h-[42px]" title="Eliminar">🗑</button>
                                </>
                              )}
                          </div>
                      </div>
                      );
                    })}
                    {filteredTemplates.length === 0 && (
                      <div className="py-12 text-center border border-dashed border-white/10 rounded-3xl text-xs font-black uppercase text-white/35">
                        No hay rutinas con este filtro
                      </div>
                    )}
                  </div>
                  {totalTplPages > 1 && (
                    <div className="flex items-center justify-between gap-3 bg-[#0F0F11] border border-white/10 rounded-2xl px-4 py-3">
                      <button
                        type="button"
                        disabled={safeTplPage <= 1}
                        onClick={() => setTplPage(p => Math.max(1, p - 1))}
                        className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-30 text-[10px] font-black uppercase tracking-wider text-white transition-all"
                      >
                        ← Anterior
                      </button>
                      <span className="text-xs font-mono font-bold text-white/70 tabular-nums">
                        Página {safeTplPage} / {totalTplPages} · {filteredTemplates.length} rutinas
                      </span>
                      <button
                        type="button"
                        disabled={safeTplPage >= totalTplPages}
                        onClick={() => setTplPage(p => Math.min(totalTplPages, p + 1))}
                        className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-30 text-[10px] font-black uppercase tracking-wider text-white transition-all"
                      >
                        Siguiente →
                      </button>
                    </div>
                  )}
                </>
              );
            })()}
         </div>
       )}

       {(view === 'assign' || view === 'meso' || view === 'kinetix') && (assignTarget || view === 'kinetix') && (
         <div className="animate-in zoom-in-95 max-w-2xl mx-auto bg-[#0F0F11] border border-white/10 p-6 md:p-9 rounded-[36px] shadow-2xl">
            <h2 className="text-2xl md:text-3xl font-black uppercase italic mb-1 tracking-tighter">
              {view === 'meso' ? 'Planificador de Mesociclo' : view === 'kinetix' ? '📍 Agendar Días Kinetix' : 'Asignar / Propagar Rutina'}
            </h2>
            {view === 'kinetix' ? (
              <div className="mb-6 space-y-2.5">
                <p className="text-xs text-amber-300 font-bold">
                  Presencial en Kinetix Functional Zone · Sin ejercicios requeridos
                </p>
                <input
                  type="text"
                  value={kinetixTitle}
                  onChange={e => setKinetixTitle(e.target.value)}
                  placeholder="Ej: Entrenamiento Presencial Kinetix"
                  className="w-full bg-black border border-white/10 focus:border-amber-400 rounded-xl px-4 py-2.5 text-xs font-bold text-white placeholder-white/30 outline-none"
                />
                <p className="text-[11px] text-white/50 leading-snug">
                  El atleta verá únicamente el aviso de entrenamiento presencial en sede ese día (no le pedirá ejercicios ni aparecerá como descanso).
                </p>
              </div>
            ) : (
              <p className="text-xs text-cyan-400 font-bold mb-6">Rutina: {assignTarget?.name}</p>
            )}
            <div className="space-y-6">
               <div className="space-y-3">
                   <div className="flex flex-wrap justify-between items-center gap-2">
                       <label className="text-[9px] font-black uppercase text-white/40 tracking-widest">
                         Personas Objetivo (Atletas, Coaches y Dueños)
                       </label>
                       <div className="flex gap-2">
                           <button
                             type="button"
                             onClick={() => {
                               const visibleIds = athletes
                                 .filter(a => {
                                   if (assignRoleFilter === 'athletes' && (a.role === 'coach' || a.role === 'owner')) return false;
                                   if (assignRoleFilter === 'staff' && a.role !== 'coach' && a.role !== 'owner') return false;
                                   const q = athleteSearch.trim().toLowerCase();
                                   return !q || a.name.toLowerCase().includes(q) || (a.username || '').toLowerCase().includes(q);
                                 })
                                 .map(a => a.id);
                               setSelectedAthleteIds(prev => Array.from(new Set([...prev, ...visibleIds])));
                             }}
                             className="text-[9px] font-black text-red-400 uppercase tracking-wider bg-red-500/10 px-3 py-1.5 rounded-lg border border-red-500/20 hover:bg-red-500 hover:text-white transition-all"
                           >
                             Todos
                           </button>
                           <button type="button" onClick={() => setSelectedAthleteIds([])} className="text-[9px] font-black text-white/50 uppercase tracking-wider bg-white/5 px-3 py-1.5 rounded-lg border border-white/10 hover:bg-white/10 transition-all">Ninguno</button>
                       </div>
                   </div>
                   <div className="flex flex-wrap gap-1.5">
                     {[
                       { id: 'all', label: 'Todos' },
                       { id: 'athletes', label: 'Atletas' },
                       { id: 'staff', label: '🛡️ Coaches & Dueños' }
                     ].map(tab => (
                       <button
                         key={tab.id}
                         type="button"
                         onClick={() => setAssignRoleFilter(tab.id as any)}
                         className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all ${
                           assignRoleFilter === tab.id ? 'bg-white text-black' : 'bg-white/5 text-white/55 hover:text-white'
                         }`}
                       >
                         {tab.label}
                       </button>
                     ))}
                   </div>
                   <input
                     type="text"
                     value={athleteSearch}
                     onChange={e => setAthleteSearch(e.target.value)}
                     placeholder="🔍 Buscar atleta, coach o @usuario..."
                     className="w-full bg-black border border-white/10 focus:border-cyan-500 rounded-xl px-4 py-2.5 text-xs font-bold text-white placeholder-white/30 outline-none"
                   />
                   <div className="bg-black border border-white/10 rounded-3xl p-3.5 max-h-52 overflow-y-auto custom-scrollbar space-y-2">
                       {athletes
                         .filter(a => {
                           if (assignRoleFilter === 'athletes' && (a.role === 'coach' || a.role === 'owner')) return false;
                           if (assignRoleFilter === 'staff' && a.role !== 'coach' && a.role !== 'owner') return false;
                           const q = athleteSearch.trim().toLowerCase();
                           if (!q) return true;
                           return a.name.toLowerCase().includes(q) || (a.username || '').toLowerCase().includes(q);
                         })
                         .map(a => {
                           const isSelected = selectedAthleteIds.includes(a.id);
                           return (
                               <div 
                                   key={a.id} 
                                   onClick={() => setSelectedAthleteIds(isSelected ? selectedAthleteIds.filter(id => id !== a.id) : [...selectedAthleteIds, a.id])}
                                   className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-all ${isSelected ? 'bg-red-600/15 border-red-600/50 text-white' : 'bg-white/[0.02] border-transparent hover:bg-white/5 text-white/60'}`}
                               >
                                   <div className="min-w-0 pr-2">
                                     <div className="flex items-center gap-2 flex-wrap">
                                       <span className="text-xs font-bold uppercase truncate">{a.name}</span>
                                       {a.role === 'owner' && (
                                         <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[8px] font-black uppercase">👑 Dueño</span>
                                       )}
                                       {a.role === 'coach' && (
                                         <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 text-[8px] font-black uppercase">🛡️ Coach</span>
                                       )}
                                     </div>
                                     <span className="text-[10px] font-mono text-cyan-400/80">
                                       @{a.username || a.email.split('@')[0]} {a.isUnlimited ? '· ∞ Sin Corte' : ''} {a.isActive === false ? '· PAUSADO' : ''}
                                     </span>
                                   </div>
                                   <div className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 ${isSelected ? 'bg-red-600 border-red-600' : 'border-white/20'}`}>
                                       {isSelected && <span className="text-[10px] font-bold text-white">✓</span>}
                                   </div>
                               </div>
                           );
                       })}
                   </div>
               </div>

               {(view === 'assign' || view === 'kinetix') && (
                 <div className="grid grid-cols-2 gap-2 bg-black/60 border border-white/10 p-1.5 rounded-2xl">
                   <button
                     type="button"
                     onClick={() => setProjConfig(p => ({ ...p, useCalendar: true }))}
                     className={`py-2.5 px-3 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all ${
                       projConfig.useCalendar ? (view === 'kinetix' ? 'bg-amber-400 text-black' : 'bg-cyan-500 text-black') : 'text-white/55 hover:text-white'
                     }`}
                   >
                     📅 Varios Días (Calendario)
                   </button>
                   <button
                     type="button"
                     onClick={() => setProjConfig(p => ({ ...p, useCalendar: false, endDate: p.startDate }))}
                     className={`py-2.5 px-3 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all ${
                       !projConfig.useCalendar ? 'bg-amber-400 text-black' : 'text-white/55 hover:text-white'
                     }`}
                   >
                     ⚡ Solo 1 Día
                   </button>
                 </div>
               )}

               {(view === 'assign' || view === 'meso') && (
                 <div className="grid grid-cols-2 gap-2 bg-black/60 border border-white/10 p-1.5 rounded-2xl">
                   <button
                     type="button"
                     onClick={() => setAssignLocation('')}
                     className={`py-2.5 px-3 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all ${
                       !assignLocation ? 'bg-white text-black' : 'text-white/55 hover:text-white'
                     }`}
                   >
                     🏠 Rutina Normal (App)
                   </button>
                   <button
                     type="button"
                     onClick={() => setAssignLocation('Kinetix Functional Zone')}
                     className={`py-2.5 px-3 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all ${
                       assignLocation === 'Kinetix Functional Zone' ? 'bg-amber-400 text-black' : 'text-white/55 hover:text-white'
                     }`}
                   >
                     📍 En Sede Kinetix
                   </button>
                 </div>
               )}

               {(!projConfig.useCalendar && (view === 'assign' || view === 'kinetix')) ? (
                 <div className="space-y-2 bg-black/40 border border-white/10 rounded-2xl p-4">
                   <label className="text-[9px] font-black uppercase text-white/45 tracking-widest block">Fecha única de aplicación</label>
                   <input
                     type="date"
                     value={projConfig.startDate}
                     onChange={e => {
                       const val = e.target.value;
                       if (!isValidIsoDate(val)) return;
                       setProjConfig(prev => ({ ...prev, startDate: val, endDate: val }));
                     }}
                     className="w-full bg-black border border-white/10 rounded-xl p-3 text-sm font-bold text-white"
                   />
                   <p className="text-[11px] text-white/50">
                     {view === 'kinetix'
                       ? 'Se marca únicamente ese día como presencial en Kinetix para las personas elegidas.'
                       : 'Se asigna únicamente ese día sin propagar semanas en el calendario.'}
                   </p>
                 </div>
               ) : (
                 <>
                   {/* DURACIÓN EXPLÍCITA: PRESETS + RANGO DE FECHAS */}
                   <div className="space-y-3 bg-black/40 border border-white/10 rounded-2xl p-4">
                     <label className="text-[9px] font-black uppercase text-white/45 tracking-widest block">
                       ¿Por cuánto tiempo aplica? (Vigencia en Calendario)
                     </label>
                     <div className="flex flex-wrap gap-1.5">
                       {[
                         { id: '1w', label: '1 Semana' },
                         { id: '2w', label: '2 Semanas' },
                         { id: 'month_end', label: '📆 Resto de este Mes' },
                         { id: '4w', label: '4 Semanas (1 Mes)' },
                         { id: '8w', label: '8 Semanas' }
                       ].map(opt => (
                         <button
                           key={opt.id}
                           type="button"
                           onClick={() => applyDurationPreset(opt.id as any)}
                           className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider border transition-all ${
                             projConfig.durationPreset === opt.id
                               ? 'bg-cyan-500 text-black border-cyan-400'
                               : 'bg-white/5 text-white/65 border-white/10 hover:text-white'
                           }`}
                         >
                           {opt.label}
                         </button>
                       ))}
                     </div>
                     <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                       <div className="space-y-1.5">
                         <label className="text-[9px] font-black uppercase text-white/40 tracking-widest block">Desde (Inicio)</label>
                         <input
                           type="date"
                           value={projConfig.startDate}
                           onChange={e => applyDurationPreset(projConfig.durationPreset, e.target.value)}
                           className="w-full bg-black border border-white/10 rounded-xl p-3 text-sm font-bold text-white"
                         />
                       </div>
                       <div className="space-y-1.5">
                         <label className="text-[9px] font-black uppercase text-white/40 tracking-widest block">Hasta (Fecha Límite)</label>
                         <input
                           type="date"
                           min={projConfig.startDate}
                           value={projConfig.endDate}
                           onChange={e => {
                             const rawEnd = e.target.value;
                             if (!isValidIsoDate(rawEnd)) return;
                             const nextEnd = rawEnd < projConfig.startDate ? projConfig.startDate : rawEnd;
                             const sMs = new Date(`${projConfig.startDate}T12:00:00`).getTime();
                             const eMs = new Date(`${nextEnd}T12:00:00`).getTime();
                             const spanDays = Math.max(1, Math.round((eMs - sMs) / 86400000) + 1);
                             const weeks = Math.max(1, Math.min(12, Math.ceil(spanDays / 7)));
                             setProjConfig(prev => ({ ...prev, endDate: nextEnd, durationPreset: 'custom', weeks }));
                           }}
                           className="w-full bg-black border border-white/10 rounded-xl p-3 text-sm font-bold text-white"
                         />
                       </div>
                     </div>
                   </div>

                   {/* DÍAS GENERALES */}
                   <div className="space-y-2.5">
                       <div className="flex items-center justify-between gap-2">
                         <label className="text-[9px] font-black uppercase text-white/40 tracking-widest">
                           Días Generales (Aplican a todos por defecto)
                         </label>
                         <span className="text-[10px] font-bold text-cyan-300 tabular-nums">
                           ~{countRangeMatches(projConfig.startDate, projConfig.endDate, projConfig.days)} sesiones/persona
                         </span>
                       </div>
                       <div className="flex justify-between gap-1.5">
                           {WEEK_DAYS.map(d => (
                               <button key={d.id} type="button" onClick={() => toggleDay(d.id)} className={`flex-1 h-11 rounded-xl text-[11px] font-black transition-all ${projConfig.days.includes(d.id) ? 'bg-red-600 text-white shadow-lg' : 'bg-white/5 text-white/40 hover:text-white'}`}>
                                   {d.label}
                               </button>
                           ))}
                       </div>
                   </div>

                   {/* AJUSTE OPCIONAL POR PERSONA */}
                   {selectedAthleteIds.length > 0 && (
                     <div className="space-y-2.5 bg-black/40 border border-white/10 rounded-2xl p-4">
                       <div className="flex items-center justify-between gap-2">
                         <span className="text-[9px] font-black uppercase tracking-widest text-white/50">
                           Ajuste Individual por Persona (Opcional)
                         </span>
                         {Object.keys(projConfig.perAthleteDays).length > 0 && (
                           <button
                             type="button"
                             onClick={() => setProjConfig(p => ({ ...p, perAthleteDays: {} }))}
                             className="text-[9px] font-black uppercase text-cyan-400 hover:text-white"
                           >
                             ↺ Usar generales en todos
                           </button>
                         )}
                       </div>
                       <div className="space-y-2 max-h-48 overflow-y-auto custom-scrollbar pr-1">
                         {selectedAthleteIds.map(id => {
                           const person = athletes.find(a => a.id === id);
                           if (!person) return null;
                           const customDays = projConfig.perAthleteDays[id];
                           const effectiveDays = customDays ?? projConfig.days;
                           const personCount = countRangeMatches(projConfig.startDate, projConfig.endDate, effectiveDays);
                           return (
                             <div key={id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2">
                               <div className="min-w-0">
                                 <p className="text-[11px] font-black text-white truncate">
                                   {person.name} {customDays ? <span className="text-amber-300 text-[9px]">(Personalizado)</span> : <span className="text-white/40 text-[9px]">(General)</span>}
                                 </p>
                                 <p className="text-[9px] text-cyan-300 font-bold">{personCount} sesiones en rango</p>
                               </div>
                               <div className="flex items-center gap-1 shrink-0">
                                 {WEEK_DAYS.map(d => (
                                   <button
                                     key={d.id}
                                     type="button"
                                     onClick={() => togglePersonDay(id, d.id)}
                                     className={`w-7 h-7 rounded-lg text-[9px] font-black transition-all ${
                                       effectiveDays.includes(d.id) ? 'bg-cyan-500 text-black' : 'bg-white/5 text-white/35 hover:text-white'
                                     }`}
                                   >
                                     {d.label}
                                   </button>
                                 ))}
                               </div>
                             </div>
                           );
                         })}
                       </div>
                     </div>
                   )}
                 </>
               )}

               {view === 'meso' && (
                 <div className="grid grid-cols-1 gap-3">
                   <div>
                     <label className="text-[9px] font-black uppercase text-white/40 block mb-1">Sobrecarga Progresiva (+KG por semana · {projConfig.weeks} sem.)</label>
                     <input
                       type="text"
                       inputMode="decimal"
                       placeholder="0"
                       value={incWeightDraft}
                       onChange={e => {
                         const cleaned = e.target.value.replace(/^0+(?=\d)/, '');
                         setIncWeightDraft(cleaned);
                         setProjConfig({ ...projConfig, incWeight: parseFloat(cleaned) || 0 });
                       }}
                       className="w-full bg-black border border-white/10 rounded-xl p-3 text-sm font-bold text-white placeholder:text-white/25"
                     />
                   </div>
                 </div>
               )}

               {selectedAthleteIds.length > 0 && (() => {
                 const conflictCount = countConflictsForSelection();
                 return (
                   <label className={`flex items-start gap-3 p-3.5 rounded-2xl border cursor-pointer transition-all ${
                     conflictCount > 0
                       ? 'bg-amber-950/25 border-amber-500/35 text-amber-200'
                       : 'bg-white/[0.03] border-white/10 text-white/70'
                   }`}>
                     <input
                       type="checkbox"
                       checked={projConfig.preserveExisting}
                       onChange={e => setProjConfig(p => ({ ...p, preserveExisting: e.target.checked }))}
                       className="mt-0.5 accent-cyan-400 w-4 h-4 shrink-0"
                     />
                     <div className="text-[11px] leading-snug">
                       <span className="font-black uppercase tracking-wide block text-white">
                         🛡️ No sobrescribir días que ya tienen rutina
                       </span>
                       <span className="text-[10px] opacity-80">
                         {conflictCount > 0
                           ? `Detectados ${conflictCount} día(s) ya ocupados en el calendario de tus seleccionados. Si la dejas desmarcada se actualizarán; si la marcas, solo se llenarán los días libres.`
                           : 'Sin cruces detectados en este rango; útil para proteger rutinas personalizadas previas.'}
                       </span>
                     </div>
                   </label>
                 );
               })()}

               <button
                 onClick={view === 'meso' ? handleCreateMesocycle : view === 'kinetix' ? handleScheduleKinetixDays : handleAssignDirect}
                 className={`w-full py-5 rounded-2xl font-black uppercase tracking-[0.25em] text-[10px] shadow-xl transition-all ${
                   view === 'kinetix' ? 'bg-amber-400 hover:bg-amber-300 text-black' : 'bg-red-600 hover:bg-red-500 text-white'
                 }`}
               >
                   {view === 'meso'
                     ? `GENERAR MESOCICLO (${projConfig.startDate} → ${projConfig.endDate})`
                     : view === 'kinetix'
                     ? projConfig.useCalendar
                       ? `📍 MARCAR DÍAS KINETIX (${selectedAthleteIds.length})`
                       : `📍 MARCAR KINETIX (${projConfig.startDate} · ${selectedAthleteIds.length})`
                     : projConfig.useCalendar
                     ? `PROPAGAR EN CALENDARIO (${selectedAthleteIds.length})`
                     : `ASIGNAR SOLO HOY (${selectedAthleteIds.length})`}
               </button>
            </div>
         </div>
       )}

       {view === 'editor' && editingTemplate && isViewOnly && (
         <div className="animate-in fade-in space-y-5">
           <div className="bg-cyan-950/25 border border-cyan-500/40 rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
             <div className="space-y-1">
               <p className="text-[10px] font-black uppercase tracking-[0.25em] text-cyan-300">
                 👁️ Modo Visualización (Solo Lectura · Sin Riesgo de Edición)
               </p>
               <h2 className="text-2xl md:text-3xl font-black uppercase italic text-white">
                 {editingTemplate.name || 'Rutina sin nombre'}
               </h2>
               <div className="flex flex-wrap items-center gap-2 text-xs text-white/65">
                 {editingTemplate.publicTitle && editingTemplate.publicTitle !== editingTemplate.name && (
                   <span>Vista Atleta: <strong className="text-white">{editingTemplate.publicTitle}</strong></span>
                 )}
                 <span>· {editingTemplate.exercises?.length || 0} bloques</span>
                 <span>· {(editingTemplate.exercises || []).reduce((acc, ex) => acc + (ex.targetSets || 3), 0)} series</span>
                 <span className="text-cyan-300 font-bold">· ⏱ ~{estimateTemplateDuration(editingTemplate)} min</span>
               </div>
               <div className="flex flex-wrap gap-1.5 pt-1">
                 {getTemplateTags(editingTemplate).map(tagId => {
                   const meta = TAG_OPTIONS.find(o => o.id === tagId);
                   if (!meta) return null;
                   return (
                     <span key={tagId} className={`px-2.5 py-0.5 rounded-lg border text-[9px] font-black uppercase ${meta.badgeClass}`}>
                       {meta.label}
                     </span>
                   );
                 })}
               </div>
             </div>
             <div className="flex flex-wrap gap-2 shrink-0">
               <button
                 type="button"
                 onClick={() => openAssignOrMeso(editingTemplate, 'assign')}
                 className="px-4 py-2.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/40 text-[10px] font-black uppercase tracking-wider transition-all"
               >
                 📅 Asignar
               </button>
               <button
                 type="button"
                 onClick={() => setIsViewOnly(false)}
                 className="px-4 py-2.5 rounded-xl bg-white text-black hover:bg-cyan-400 text-[10px] font-black uppercase tracking-wider transition-all"
               >
                 ✎ Activar Edición
               </button>
             </div>
           </div>

           <div className="space-y-3">
             {(editingTemplate.exercises || []).map((ex, idx) => (
               <div key={idx} className="bg-[#0F0F11] border border-white/10 rounded-3xl p-5 space-y-2.5">
                 <div className="flex flex-wrap items-center justify-between gap-2">
                   <div className="flex items-center gap-3">
                     <span className="w-8 h-8 rounded-xl bg-white/10 text-xs font-black text-white flex items-center justify-center tabular-nums">
                       {idx + 1}
                     </span>
                     <div>
                       <h3 className="text-base font-black uppercase italic text-white">{ex.name}</h3>
                       {ex.pair && (
                         <p className="text-xs font-bold text-cyan-300">
                           + {ex.pair.name}
                           {ex.supersetChain && ex.supersetChain.length > 0
                             ? ` + ${ex.supersetChain.map(s => s.name).join(' + ')}`
                             : ''}
                         </p>
                       )}
                     </div>
                   </div>
                   <div className="flex flex-wrap gap-1.5">
                     {ex.method && ex.method !== 'standard' && (
                       <span className="px-2.5 py-1 rounded-lg bg-red-600/20 border border-red-500/35 text-red-300 text-[9px] font-black uppercase">
                         {ex.method}
                       </span>
                     )}
                     {ex.setType && ex.setType !== 'straight' && (
                       <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-300 text-[9px] font-black uppercase">
                         {ex.setType === 'custom' ? (ex.customSetType || 'Especial') : ex.setType.replace('_', ' ')}
                       </span>
                     )}
                   </div>
                 </div>

                 <div className="flex flex-wrap gap-2 text-[11px] font-bold text-white/80 tabular-nums">
                   <span className="px-2.5 py-1 rounded-lg bg-black/60 border border-white/10">
                     Series/Reps: {ex.targetSets} × {ex.targetReps}
                   </span>
                   {ex.targetLoad && ex.targetLoad !== '0' && (
                     <span className="px-2.5 py-1 rounded-lg bg-black/60 border border-white/10 text-cyan-300">
                       Carga: {ex.targetLoad} kg
                     </span>
                   )}
                   {ex.targetRest !== undefined && (
                     <span className="px-2.5 py-1 rounded-lg bg-black/60 border border-white/10">
                       Descanso: {ex.targetRest}s
                     </span>
                   )}
                   {ex.targetRir && (
                     <span className="px-2.5 py-1 rounded-lg bg-yellow-500/10 border border-yellow-500/30 text-yellow-300">
                       RIR {ex.targetRir}
                     </span>
                   )}
                   {ex.targetRpe && (
                     <span className="px-2.5 py-1 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300">
                       RPE {ex.targetRpe}
                     </span>
                   )}
                   {ex.tempo && (
                     <span className="px-2.5 py-1 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-300">
                       Tempo {ex.tempo}
                     </span>
                   )}
                   {ex.intensityPercent && (
                     <span className="px-2.5 py-1 rounded-lg bg-pink-500/10 border border-pink-500/30 text-pink-300">
                       {ex.intensityPercent} 1RM
                     </span>
                   )}
                 </div>

                 {ex.method === 'tabata' && ex.tabataConfig && (
                   <p className="text-xs text-orange-300 font-semibold">
                     ⏱ Tabata: {ex.tabataConfig.rounds} rondas ({ex.tabataConfig.workTimeSec}s trabajo / {ex.tabataConfig.restTimeSec}s descanso)
                   </p>
                 )}
                 {ex.method === 'emom' && ex.emomConfig && (
                   <p className="text-xs text-orange-300 font-semibold">
                     ⏱ EMOM: {ex.emomConfig.durationMin} minutos
                   </p>
                 )}
                 {ex.coachCue && (
                   <p className="text-xs text-white/65 bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 leading-relaxed">
                     💡 <strong className="text-white/80">Indicación:</strong> {ex.coachCue}
                   </p>
                 )}
               </div>
             ))}

             {(!editingTemplate.exercises || editingTemplate.exercises.length === 0) && (
               <div className="text-center py-12 border border-dashed border-white/10 rounded-3xl text-xs font-black uppercase text-white/35">
                 Esta rutina aún no tiene ejercicios asignados.
               </div>
             )}
           </div>
         </div>
       )}

       {view === 'editor' && editingTemplate && !isViewOnly && (
           <div className="animate-in slide-in-from-bottom-10 space-y-6">
               <div className="bg-[#0F0F11] border border-white/10 rounded-[32px] p-6 md:p-8 space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div>
                            <label className="text-[9px] font-black uppercase text-white/40 tracking-widest block mb-1.5">Nombre Interno (Coach)</label>
                            <input type="text" className="w-full bg-black border border-white/10 rounded-xl p-4 text-base font-black italic uppercase text-white outline-none focus:border-red-500" value={editingTemplate.name} onChange={e => updateEditingWithUndo({...editingTemplate, name: e.target.value})} placeholder="Ej: Torso Fuerza A" />
                        </div>
                        <div>
                            <label className="text-[9px] font-black uppercase text-white/40 tracking-widest block mb-1.5">Título Visible para Atleta</label>
                            <input type="text" className="w-full bg-black border border-white/10 rounded-xl p-4 text-base font-bold text-white outline-none focus:border-cyan-500" value={editingTemplate.publicTitle || ''} onChange={e => updateEditingWithUndo({...editingTemplate, publicTitle: e.target.value})} placeholder="Ej: Empuje & Tracción" />
                        </div>
                        <div>
                            <label className="text-[9px] font-black uppercase text-white/40 tracking-widest block mb-1.5">Categoría</label>
                            <select 
                              value={editingTemplate.category || 'general'} 
                              onChange={e => updateEditingWithUndo({...editingTemplate, category: e.target.value as any})}
                              className="w-full bg-black border border-white/10 rounded-xl p-4 text-sm font-bold text-white outline-none focus:border-red-500"
                            >
                              <option value="general">Pesas & Funcional</option>
                              <option value="personalizado">⭐ Personalizado Jorge</option>
                              <option value="travel">🏖️ Vacaciones / Viaje</option>
                            </select>
                        </div>
                    </div>
                    {/* ETIQUETAS & DURACIÓN ESTIMADA EN EL EDITOR */}
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-2 border-t border-white/10 items-center">
                      <div className="md:col-span-8 space-y-1.5">
                        <label className="text-[9px] font-black uppercase text-white/40 tracking-widest block">
                          Etiquetas de Clasificación (Opcional · si se omite se detecta automático)
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                          {TAG_OPTIONS.map(opt => {
                            const activeTags = editingTemplate.tags ?? editingTemplate.exercises?.[0]?._tplTags ?? [];
                            const isSelected = activeTags.includes(opt.id);
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  const nextTags = isSelected
                                    ? activeTags.filter(t => t !== opt.id)
                                    : [...activeTags, opt.id];
                                  updateEditingWithUndo({ ...editingTemplate, tags: nextTags });
                                }}
                                className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase border transition-all ${
                                  isSelected
                                    ? 'bg-red-600 text-white border-red-500'
                                    : 'bg-black text-white/55 border-white/15 hover:text-white'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <div className="md:col-span-4 space-y-1.5">
                        <label className="text-[9px] font-black uppercase text-white/40 tracking-widest block">
                          Duración Estimada (min · Auto: ~{estimateTemplateDuration(editingTemplate)}m)
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          placeholder={`${estimateTemplateDuration(editingTemplate)}`}
                          value={editingTemplate.estimatedDurationMin ?? editingTemplate.exercises?.[0]?._tplDuration ?? ''}
                          onFocus={e => e.currentTarget.select()}
                          onChange={e => {
                            const cleaned = e.target.value.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '');
                            const val = parseInt(cleaned, 10);
                            updateEditingWithUndo({
                              ...editingTemplate,
                              estimatedDurationMin: !isNaN(val) && val > 0 ? val : undefined
                            });
                          }}
                          className="w-full bg-black border border-white/10 rounded-xl px-4 py-3 text-sm font-bold text-white outline-none focus:border-cyan-500"
                        />
                      </div>
                    </div>
               </div>

               <WarmupEditor
                 warmup={getWorkoutWarmup(editingTemplate)}
                 availableExercises={libraryExercises}
                 onChange={nextWarmup =>
                   updateEditingWithUndo({
                     ...editingTemplate,
                     warmup: nextWarmup
                   })
                 }
               />

               <div className="space-y-4">
                   <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-2">
                       <h2 className="text-xs font-black uppercase tracking-[0.3em] text-white/50">Bloques ({editingTemplate.exercises?.length || 0})</h2>
                       <div className="flex flex-wrap items-center gap-2">
                           <input
                             type="text"
                             value={editorExSearch}
                             onChange={e => setEditorExSearch(e.target.value)}
                             placeholder="🔍 Buscar y añadir ejercicio..."
                             className="bg-black border border-white/15 focus:border-cyan-500 rounded-xl px-3.5 py-2.5 text-xs font-bold text-white placeholder-white/30 outline-none min-w-[200px]"
                           />
                           <select
                             className="bg-black border border-white/15 rounded-xl px-3 py-2.5 text-xs font-bold text-cyan-300 outline-none max-w-[220px]"
                             onChange={e => {
                               if (!e.target.value) return;
                               addBlock(e.target.value);
                               e.target.value = '';
                             }}
                           >
                             <option value="">+ Elegir ejercicio...</option>
                             {libraryExercises
                               .filter(ex => {
                                 const q = editorExSearch.trim().toLowerCase();
                                 if (!q) return true;
                                 return ex.name.toLowerCase().includes(q) || ex.muscleGroup.toLowerCase().includes(q);
                               })
                               .map(ex => (
                                 <option key={ex.id} value={ex.id}>
                                   {ex.muscleGroup}: {ex.name}
                                 </option>
                               ))}
                           </select>
                           <button type="button" onClick={() => addBlock()} className="bg-red-600 hover:bg-red-500 text-white px-5 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all min-h-[44px]">
                               + Bloque Rápido
                           </button>
                           <button
                             type="button"
                             onClick={() => setView('library')}
                             className="bg-white/5 hover:bg-white/15 border border-white/15 text-white/80 hover:text-white px-4 py-3 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all min-h-[44px]"
                           >
                             📚 Biblioteca
                           </button>
                       </div>
                   </div>

                   <div className="space-y-4">
                       {(editingTemplate.exercises || []).map((ex, idx) => (
                           <div key={idx} className="relative bg-[#0B0B0E] rounded-[32px] border border-white/5 p-2">
                               <div className="flex justify-end gap-2 px-3 pt-2 pb-1">
                                   <button type="button" onClick={() => moveBlock(idx, -1)} disabled={idx === 0} className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/15 disabled:opacity-30 text-xs font-black text-white">↑ Subir</button>
                                   <button type="button" onClick={() => moveBlock(idx, 1)} disabled={idx === editingTemplate.exercises.length - 1} className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/15 disabled:opacity-30 text-xs font-black text-white">↓ Bajar</button>
                                   <button 
                                       type="button"
                                       onClick={() => {
                                           const filtered = editingTemplate.exercises.filter((_, i) => i !== idx);
                                           updateEditingWithUndo({ ...editingTemplate, exercises: filtered });
                                       }} 
                                       className="bg-red-900/25 hover:bg-red-600 text-red-400 hover:text-white px-3.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider border border-red-500/20 transition-all"
                                   >
                                       Eliminar Bloque
                                   </button>
                               </div>
                               <ExerciseBlockEditor 
                                   exercise={ex}
                                   availableExercises={libraryExercises}
                                   onUpdate={(updated) => {
                                       const newExs = [...editingTemplate.exercises];
                                       newExs[idx] = updated;
                                       updateEditingWithUndo({ ...editingTemplate, exercises: newExs });
                                   }}
                               />
                           </div>
                       ))}
                   </div>

                   {(!editingTemplate.exercises || editingTemplate.exercises.length === 0) && (
                       <div className="text-center py-14 border border-dashed border-white/10 rounded-[32px]">
                           <p className="text-xs font-black uppercase text-white/30 tracking-widest">No hay ejercicios en esta rutina.</p>
                           <button type="button" onClick={() => addBlock()} className="mt-4 bg-white/10 hover:bg-white hover:text-black text-white px-6 py-3.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all">
                               + Añadir Primer Ejercicio
                           </button>
                       </div>
                   )}
               </div>

               <WarmupEditor
                 variant="cooldown"
                 warmup={getWorkoutCooldown(editingTemplate)}
                 availableExercises={libraryExercises}
                 onChange={nextCooldown =>
                   updateEditingWithUndo({
                     ...editingTemplate,
                     cooldown: nextCooldown
                   })
                 }
               />

               <button onClick={handleSaveTemplate} className="w-full py-6 bg-emerald-600 hover:bg-emerald-500 rounded-[28px] text-xs font-black uppercase tracking-[0.4em] text-white shadow-xl transition-all">
                 GUARDAR RUTINA MASTER
               </button>
           </div>
       )}

       {view === 'library' && (
         <div className="space-y-6 animate-in fade-in duration-300">
           <ExerciseLibrary isEmbedded={true} onBack={() => { setView('list'); void refreshData(); }} />
         </div>
       )}
    </div>
  );
};
