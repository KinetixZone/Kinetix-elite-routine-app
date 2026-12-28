
import React, { useState, useEffect, useCallback } from 'react';
import { Workout, User, ProgressState } from './types/kinetix';
import { LiveTracker } from './components/workout/LiveTracker';
import { AthleteHome } from './components/player/AthleteHome';
import { CoachHome } from './components/coach/CoachHome'; 
import { AthleteCRM } from './components/coach/AthleteCRM'; 
import { ExerciseLibrary } from './components/admin/ExerciseLibrary';
import { WorkoutManager } from './components/coach/WorkoutManager';
import { AdminDashboard } from './components/admin/AdminDashboard'; 
import { AuthScreen } from './components/auth/AuthScreen';
import { UnitConverterModal } from './components/ui/UnitConverterModal';
import { calendarService } from './services/calendarService';
import { storageService } from './services/storageService';
import { supabase, isSupabaseConfigured } from './lib/supabaseClient';
import {
  registerBackHandler,
  triggerTopBackHandler,
  hasActiveBackHandlers,
  subscribeBackHandlers
} from './lib/backInterceptor';

const EMPTY_WORKOUT: Workout = {
  id: 'empty-state',
  name: 'Descanso Total',
  day: 0,
  exercises: [] 
};

const DEFAULT_WORKOUT: Workout = {
  id: 'workout-1',
  name: 'Kinetix Elite Demo',
  day: 1,
  exercises: [
    {
      exerciseId: 'hal-01',
      name: 'Clean & Jerk',
      targetSets: 3,
      targetReps: '3',
      method: 'ahap',
      targetRest: 90,
      videoUrl: 'https://www.youtube.com/embed/J2YH8S6-Pss'
    }
  ]
};

type AppView = 'home' | 'manager' | 'tracker' | 'crm' | 'library' | 'athlete_home' | 'admin_dashboard';

const VIEW_LABELS: Record<AppView, string> = {
  home: 'Dashboard',
  crm: 'Atletas',
  manager: 'Rutinas',
  library: 'Ejercicios',
  tracker: 'Sesión en Vivo',
  admin_dashboard: 'Sistema Core',
  athlete_home: 'Atleta'
};

const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [view, setView] = useState<AppView>('athlete_home');
  const [navHistory, setNavHistory] = useState<AppView[]>([]);
  const [forwardHistory, setForwardHistory] = useState<AppView[]>([]);
  const [currentWorkout, setCurrentWorkout] = useState<Workout>(EMPTY_WORKOUT);
  const [availableTemplates, setAvailableTemplates] = useState<Workout[]>([]); 
  const [isLoading, setIsLoading] = useState(true);
  const [showUnitConverter, setShowUnitConverter] = useState(false);
  const [crmBadgeCount, setCrmBadgeCount] = useState(0);
  const [subHandlersActive, setSubHandlersActive] = useState(() => hasActiveBackHandlers());
  const lastFocusSyncRef = React.useRef<number>(0);

  const CRM_LAST_SEEN_KEY = 'kinetix_crm_last_seen_at';

  const computeCrmBadgeCount = useCallback(() => {
    if (!user || user.role === 'client') {
      setCrmBadgeCount(0);
      return;
    }
    try {
      const todayIso = storageService.getServerTodayIsoSync();
      const rawSeen = localStorage.getItem(CRM_LAST_SEEN_KEY);
      const lastSeenMs = rawSeen
        ? new Date(rawSeen).getTime()
        : new Date(`${todayIso}T00:00:00`).getTime();

      const updatedAthleteIds = new Set<string>();
      const allLogs = storageService.getAllLogs();
      for (const log of allLogs) {
        if (!log.athleteId || !log.timestamp) continue;
        if (log.exerciseId === 'kinetix-session-reopen') continue;
        const tsMs = new Date(log.timestamp).getTime() || 0;
        if (tsMs <= lastSeenMs) continue;
        const hasFeedback = !!log.feedback && (!!log.feedback.rpe || !!log.feedback.notes?.trim());
        const isCompletion =
          log.exerciseId === 'kinetix-session-done' ||
          log.exerciseId === 'kinetix-class-log' ||
          Number(log.weight || 0) > 0 ||
          Number(log.reps || 0) > 0;
        if (hasFeedback || isCompletion) {
          updatedAthleteIds.add(log.athleteId);
        }
      }

      const audits = storageService.getSecurityAudits();
      Object.values(audits).forEach(audit => {
        if (!audit?.athleteId) return;
        const hasNewCompletion = (audit.recentOpens || []).some(
          o => o.completed && o.completedAt && (new Date(o.completedAt).getTime() || 0) > lastSeenMs
        );
        const hasNewFeedback = (audit.recentFeedbacks || []).some(
          f => f.at && (new Date(f.at).getTime() || 0) > lastSeenMs
        );
        if (hasNewCompletion || hasNewFeedback) {
          updatedAthleteIds.add(audit.athleteId);
        }
      });

      setCrmBadgeCount(updatedAthleteIds.size);
    } catch {
      setCrmBadgeCount(0);
    }
  }, [user]);

  const navHistoryRef = React.useRef(navHistory);
  navHistoryRef.current = navHistory;
  const forwardHistoryRef = React.useRef(forwardHistory);
  forwardHistoryRef.current = forwardHistory;

  const navigateTo = useCallback((nextView: AppView) => {
    if (nextView === 'crm') {
      try {
        localStorage.setItem(CRM_LAST_SEEN_KEY, new Date().toISOString());
      } catch {}
      setCrmBadgeCount(0);
    }
    const curr = viewRef.current;
    if (curr === nextView) return;
    setNavHistory(h => [...h.slice(-15), curr]);
    setForwardHistory([]);
    setView(nextView);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const rootView: AppView = user?.role === 'client' ? 'athlete_home' : 'home';

  const goBack = useCallback(() => {
    if (triggerTopBackHandler()) {
      return;
    }
    const hist = navHistoryRef.current;
    const curr = viewRef.current;
    if (hist.length === 0) {
      if (curr !== rootView) {
        setForwardHistory(f => [curr, ...f.slice(0, 14)]);
        setView(rootView);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }
    const prev = hist[hist.length - 1];
    setNavHistory(hist.slice(0, -1));
    setForwardHistory(f => [curr, ...f.slice(0, 14)]);
    setView(prev);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [rootView]);

  const goForward = useCallback(() => {
    const fwd = forwardHistoryRef.current;
    if (fwd.length === 0) return;
    const next = fwd[0];
    const curr = viewRef.current;
    setForwardHistory(fwd.slice(1));
    setNavHistory(h => [...h.slice(-15), curr]);
    setView(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    return subscribeBackHandlers(() => setSubHandlersActive(hasActiveBackHandlers()));
  }, []);

  useEffect(() => {
    if (!showUnitConverter) return;
    return registerBackHandler(() => {
      setShowUnitConverter(false);
      return true;
    });
  }, [showUnitConverter]);

  const canStepBack = !!user && (subHandlersActive || navHistory.length > 0 || view !== rootView);
  const canStepBackRef = React.useRef(canStepBack);
  canStepBackRef.current = canStepBack;
  const goBackRef = React.useRef(goBack);
  goBackRef.current = goBack;

  useEffect(() => {
    if (typeof window === 'undefined' || !user) return;
    if (canStepBack && !window.history.state?.kxGuard) {
      window.history.pushState({ kxGuard: true }, '');
    }
  }, [canStepBack, user]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!window.history.state?.kxRoot && !window.history.state?.kxGuard) {
      window.history.replaceState({ kxRoot: true }, '');
    }
    const handlePopState = () => {
      if (canStepBackRef.current) {
        goBackRef.current();
        setTimeout(() => {
          if (canStepBackRef.current && !window.history.state?.kxGuard) {
            window.history.pushState({ kxGuard: true }, '');
          }
        }, 0);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    const initApp = async () => {
        storageService.init(DEFAULT_WORKOUT);
        const serverTodayIso = await storageService.fetchServerTodayIso();
        const localUser = storageService.getUser();
        if (localUser) {
            const syncedList = await storageService.syncAthletesFromCloud();
            const fresh = syncedList.find(
              u => u.id === localUser.id || (localUser.email && u.email.toLowerCase() === localUser.email.toLowerCase())
            );
            const emailLow = (fresh?.email || localUser.email || '').trim().toLowerCase();
            const unameLow = (fresh?.username || localUser.username || '').trim().toLowerCase();
            const isDefaultOwnerIdentity =
              localUser.role === 'owner' ||
              fresh?.role === 'owner' ||
              localUser.id === 'owner-leslie' ||
              localUser.id === 'owner-jorge' ||
              emailLow === 'leslie23tr@gmail.com' ||
              emailLow === 'les_barrera@outlook.com' ||
              emailLow === 'jorge02gonzalez@outlook.com' ||
              unameLow === 'leslie' ||
              unameLow === 'jorge';

            if (!isDefaultOwnerIdentity) {
                if (fresh) {
                    const expired = storageService.isMembershipExpired(fresh, serverTodayIso);
                    if (fresh.isActive === false || expired) {
                        storageService.logout();
                        setIsLoading(false);
                        return;
                    }
                    storageService.saveUser(fresh);
                    setUser(fresh);
                    setView(fresh.role === 'client' ? 'athlete_home' : 'home');
                    setIsLoading(false);
                    return;
                }
                if (localUser.isActive === false || storageService.isMembershipExpired(localUser, serverTodayIso)) {
                    storageService.logout();
                    setIsLoading(false);
                    return;
                }
            } else {
                const baseOwner = fresh || localUser;
                const mergedOwner: User = { ...baseOwner, role: 'owner', accessTier: 'owner', isUnlimited: true, isActive: true };
                storageService.saveUser(mergedOwner);
                setUser(mergedOwner);
                setView('home');
                setIsLoading(false);
                return;
            }
            setUser(localUser);
            if (localUser.role === 'client') setView('athlete_home');
            else setView('home');
        }
        setIsLoading(false);
    };
    initApp();
  }, []);

  const refreshWorkoutContext = useCallback(async (forceCloudSync = false) => {
    if (!user) return;
    const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
    const athleteScope = user.role === 'client' ? user.id : undefined;
    const matchingIds = storageService.getMatchingUserIds(user);
    const calScope = user.role === 'client' ? matchingIds : undefined;
    const serverTodayIso = await storageService.fetchServerTodayIso();

    const applyScheduledWorkout = async (sourceTemplates: Workout[]) => {
      const today = new Date(`${serverTodayIso}T12:00:00`);
      const scheduledWorkoutId = calendarService.getScheduledSession(today, matchingIds);
      const hasKinetixOnlyToday = !scheduledWorkoutId && calendarService.getEvents().some(e =>
        e.type === 'workout' &&
        !e.workoutTemplateId &&
        String(e.start || '').startsWith(serverTodayIso) &&
        e.athleteIds.some(aid => matchingIds.includes(aid)) &&
        (String(e.location || '').toLowerCase().includes('kinetix') || /kinetix|presencial|\bsede\b/i.test(e.title || ''))
      );
      if (hasKinetixOnlyToday) {
        setCurrentWorkout(EMPTY_WORKOUT);
        return;
      }

      let resolvedWorkout: Workout | undefined;

      if (scheduledWorkoutId) {
        resolvedWorkout =
          sourceTemplates.find(t => t.id === scheduledWorkoutId) ||
          storageService.getWorkoutById(scheduledWorkoutId) ||
          (await storageService.getTemplateByIdCloud(scheduledWorkoutId));
      }

      if (!resolvedWorkout) {
        const matchSet = new Set(matchingIds);
        resolvedWorkout = sourceTemplates.find(
          t =>
            !!t.assignedTo &&
            matchSet.has(t.assignedTo) &&
            String(t.scheduledDate || '').slice(0, 10) === serverTodayIso
        );
      }

      const isFutureRoutine =
        user.role === 'client' &&
        resolvedWorkout?.scheduledDate &&
        String(resolvedWorkout.scheduledDate).slice(0, 10) > serverTodayIso;

      if (resolvedWorkout && !isFutureRoutine) {
        setCurrentWorkout(resolvedWorkout);
        return;
      }
      setCurrentWorkout(EMPTY_WORKOUT);
    };

    let cloudApplied = false;
    let latestTemplates: Workout[] = [];
    const [templates] = await Promise.all([
      storageService.getTemplates(athleteScope, {
        forceCloud: forceCloudSync || isOnline,
        onRevalidate: (fresh) => {
          cloudApplied = true;
          latestTemplates = fresh;
          setAvailableTemplates(fresh);
          void applyScheduledWorkout(fresh);
        }
      }),
      calendarService.syncCalendarFromCloud(calScope),
      storageService.syncLogsFromCloud(athleteScope),
      storageService.syncAthletesFromCloud(),
      user.role !== 'client' ? storageService.syncSecurityAuditsFromCloud() : Promise.resolve({})
    ]);
    if (!cloudApplied) {
      setAvailableTemplates(templates);
      await applyScheduledWorkout(templates);
    } else {
      // Volver a evaluar con el calendario recién sincronizado por si reemplazó una rutina por Día Kinetix
      await applyScheduledWorkout(latestTemplates.length > 0 ? latestTemplates : templates);
    }
    computeCrmBadgeCount();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('kinetix:cloud-synced'));
    }
  }, [user, computeCrmBadgeCount]);

  useEffect(() => {
    if (!user) return;
    if (view === 'crm') {
      try {
        localStorage.setItem(CRM_LAST_SEEN_KEY, new Date().toISOString());
      } catch {}
      setCrmBadgeCount(0);
      return;
    }
    if (view === 'athlete_home' || view === 'home' || view === 'manager') {
      void refreshWorkoutContext(true);
    } else if (user.role !== 'client') {
      computeCrmBadgeCount();
    }
  }, [user, view, refreshWorkoutContext, computeCrmBadgeCount]);

  const viewRef = React.useRef(view);
  viewRef.current = view;

  useEffect(() => {
    if (!user) return;
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleSync = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        if (viewRef.current !== 'tracker') {
          void refreshWorkoutContext(true);
        }
      }, 450);
    };

    const handleResumeSync = () => {
      if (document.visibilityState && document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastFocusSyncRef.current < 3000) return;
      lastFocusSyncRef.current = now;
      void refreshWorkoutContext(true);
    };
    window.addEventListener('focus', handleResumeSync);
    window.addEventListener('online', handleResumeSync);
    document.addEventListener('visibilitychange', handleResumeSync);

    let realtimeChannel: ReturnType<typeof supabase.channel> | null = null;
    if (isSupabaseConfigured) {
      realtimeChannel = supabase
        .channel('kinetix-realtime-sync')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'kinetix_templates' }, scheduleSync)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'kinetix_calendar' }, scheduleSync)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'athletes' }, scheduleSync)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'workout_logs' }, scheduleSync)
        .subscribe();
    }

    const silentPoll = setInterval(() => {
      if (
        document.visibilityState === 'visible' &&
        (typeof navigator === 'undefined' || navigator.onLine) &&
        viewRef.current !== 'tracker'
      ) {
        void refreshWorkoutContext(true);
      }
    }, 25_000);

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      clearInterval(silentPoll);
      window.removeEventListener('focus', handleResumeSync);
      window.removeEventListener('online', handleResumeSync);
      document.removeEventListener('visibilitychange', handleResumeSync);
      if (realtimeChannel) {
        void supabase.removeChannel(realtimeChannel);
      }
    };
  }, [user, refreshWorkoutContext]);

  const handleLoginSuccess = (newUser: User) => {
      setUser(newUser);
      setNavHistory([]);
      setForwardHistory([]);
      if (newUser.role === 'client') setView('athlete_home');
      else setView('home');
  };

  const handleLogout = () => {
      storageService.logout();
      setUser(null);
      setNavHistory([]);
      setForwardHistory([]);
      setCurrentWorkout(EMPTY_WORKOUT);
      setView('athlete_home');
  };

  const handleStartSession = (workout: Workout) => {
      if (user?.role === 'client') {
        const serverTodayIso = storageService.getServerTodayIsoSync();
        const isFutureRoutine =
          workout.scheduledDate && String(workout.scheduledDate).slice(0, 10) > serverTodayIso;
        if (isFutureRoutine || storageService.isSessionComplete(workout.id, user.id)) {
          void refreshWorkoutContext();
          return;
        }
      }
      if (user?.role === 'client') {
        setCurrentWorkout(workout);
        setView('tracker');
      } else {
        setCurrentWorkout(workout);
        navigateTo('tracker');
      }
  };

  const handleFinishWorkout = async (progress: ProgressState) => {
    const enrichedLogs = progress.workoutLogs.map(log => ({
      ...log,
      athleteId: log.athleteId || user?.id,
      workoutId: log.workoutId || currentWorkout.id,
      workoutName: log.workoutName || currentWorkout.publicTitle || currentWorkout.name
    }));
    await storageService.saveSessionLogs(enrichedLogs);
    await storageService.markSessionComplete(currentWorkout.id, user?.id, progress.sessionFeedback);
    await refreshWorkoutContext();
    const cameFromAthleteHome = navHistory.includes('athlete_home');
    setNavHistory(h => h.filter(v => v !== 'tracker'));
    setForwardHistory(f => f.filter(v => v !== 'tracker'));
    setView(user?.role === 'client' || cameFromAthleteHome ? 'athlete_home' : 'home');
  };

  if (isLoading) return (
    <div className="min-h-screen bg-[#050507] flex flex-col items-center justify-center text-white font-black overflow-hidden">
        <div className="relative mb-8">
            <div className="absolute inset-0 bg-red-600 blur-[60px] opacity-20 animate-pulse"></div>
            <div className="relative text-7xl md:text-8xl italic tracking-tighter">K</div>
        </div>
        <div className="flex flex-col items-center gap-2">
            <div className="h-[2px] w-24 bg-red-600 animate-[loading_1.5s_ease-in-out_infinite]"></div>
            <p className="text-[10px] uppercase tracking-[0.8em] text-white/40 animate-pulse mt-4">Cargando Obsidian Elite OS</p>
        </div>
        <style>{`
            @keyframes loading {
                0% { transform: scaleX(0); opacity: 0; }
                50% { transform: scaleX(1); opacity: 1; }
                100% { transform: scaleX(0); opacity: 0; }
            }
        `}</style>
    </div>
  );

  if (!user) return <AuthScreen onLoginSuccess={handleLoginSuccess} />;

  if (user.role === 'client' || view === 'athlete_home' || view === 'tracker') {
      return (
        <div className="min-h-screen bg-[#050507] text-white">
            {view === 'tracker' ? (
                <LiveTracker
                  workout={currentWorkout}
                  user={user}
                  onFinish={handleFinishWorkout}
                  onExit={() => {
                    setNavHistory(h => h.filter(v => v !== 'tracker'));
                    setForwardHistory(f => f.filter(v => v !== 'tracker'));
                    setView('athlete_home');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                />
            ) : (
                <AthleteHome 
                    user={user} 
                    currentWorkout={currentWorkout} 
                    availableWorkouts={availableTemplates}
                    onStartSession={handleStartSession}
                    onLogout={handleLogout}
                    onUserUpdate={setUser}
                    onBackToStaff={user.role !== 'client' ? () => navigateTo('home') : undefined}
                    onRefreshCloud={() => refreshWorkoutContext(true)}
                />
            )}
        </div>
      );
  }

  return (
    <div className="min-h-screen bg-[#050507] text-white pb-24 md:pb-28">
        {/* Barra Superior de Identidad de Coach / Dueño (Legible y responsiva en móvil y compu) */}
        <header className="sticky top-0 z-[400] bg-[#050507]/95 backdrop-blur-xl border-b border-white/10 px-3 md:px-6 py-2.5 space-y-2 lg:space-y-0 lg:flex lg:items-center lg:justify-between lg:gap-4">
            <div className="flex items-center justify-between gap-2 min-w-0">
                <div className="flex items-center gap-2.5 min-w-0">
                    <div className="relative w-9 h-9 rounded-xl bg-black border border-cyan-500/40 p-0.5 overflow-hidden shadow-[0_0_12px_rgba(0,240,255,0.25)] flex items-center justify-center shrink-0">
                        <img 
                            src="/assets/aistudio/1759185151992_02f8a860.jpg" 
                            alt="Kinetix Logo" 
                            className="w-full h-full object-cover rounded-lg"
                        />
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-black uppercase text-white tracking-wider leading-tight">
                                {user.role === 'owner' && !user.name.includes('👑') ? `👑 ${user.name}` : user.name}
                            </span>
                            <span className="px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider bg-red-600/20 text-red-400 border border-red-500/40 shrink-0">
                                {user.name.toLowerCase().includes('jorge') ? 'HEAD COACH & DUEÑO' : user.name.toLowerCase().includes('leslie') ? 'DUEÑA & COACH' : user.role === 'owner' ? 'DUEÑO & COACH' : 'COACH'}
                            </span>
                        </div>
                        <p className="text-[10px] font-bold text-white/50 uppercase tracking-wider leading-tight mt-0.5">
                            <span className="text-cyan-400 font-black">Kinetix</span> · {VIEW_LABELS[view]}
                        </p>
                    </div>
                </div>

                {/* Botón Salir siempre visible en la esquina derecha en móvil */}
                <button 
                    onClick={handleLogout} 
                    className="lg:hidden px-3 py-2 rounded-xl bg-white/5 hover:bg-red-950/60 text-white/75 hover:text-red-400 text-[10px] font-black uppercase tracking-wider border border-white/10 transition-all shrink-0"
                    title="Cerrar Sesión"
                >
                    Salir
                </button>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 lg:pb-0 lg:overflow-visible lg:flex-wrap justify-start lg:justify-end">
                {/* Navegación Global Anterior / Siguiente para Coach y Dueños */}
                <div className="flex items-center gap-1 bg-white/5 border border-white/10 rounded-xl p-0.5">
                    <button
                        type="button"
                        onClick={goBack}
                        disabled={!canStepBack}
                        className="px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider text-white/90 hover:bg-white/15 disabled:opacity-25 transition-all"
                        title="Regresar a la vista anterior"
                    >
                        ← Regresar
                    </button>
                    <button
                        type="button"
                        onClick={goForward}
                        disabled={forwardHistory.length === 0}
                        className="px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider text-white/90 hover:bg-white/15 disabled:opacity-25 transition-all"
                        title="Ir a la vista siguiente"
                    >
                        Siguiente →
                    </button>
                </div>

                {/* Enlace a App de Control de Pagos (EXCLUSIVO DUEÑOS: LESLIE & JORGE) */}
                {user.role === 'owner' && (
                    <a 
                        href="https://kinetix-control.vercel.app/" 
                        target="_blank" 
                        rel="noopener noreferrer" 
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-cyan-950/40 hover:bg-cyan-600 text-cyan-300 hover:text-white text-[10px] font-black uppercase tracking-wider border border-cyan-500/30 transition-all"
                        title="Control de Pagos & Membresías (Solo Dueños)"
                    >
                        <span>💳</span> <span>Pagos</span>
                    </a>
                )}

                {/* Acceso a la rutina propia del Coach / Dueño */}
                <button
                    type="button"
                    onClick={() => navigateTo('athlete_home')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-950/40 hover:bg-emerald-600 text-emerald-300 hover:text-white text-[10px] font-black uppercase tracking-wider border border-emerald-500/35 transition-all"
                    title="Ver y entrenar tu propia rutina asignada"
                >
                    <span>🏋️</span> <span>Mi Rutina</span>
                </button>

                {/* Enlace a App de Cargas, RM & Peso */}
                <a 
                    href="https://kinetix-progress.vercel.app/" 
                    target="_blank" 
                    rel="noopener noreferrer" 
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-red-950/40 hover:bg-red-600 text-red-300 hover:text-white text-[10px] font-black uppercase tracking-wider border border-red-500/30 transition-all"
                    title="Seguimiento de Cargas & RM (kinetix-progress.vercel.app)"
                >
                    <span>📈</span> <span>RM</span>
                </a>

                {/* Calculadora de Unidades KG ⇄ LBS */}
                <button 
                    onClick={() => setShowUnitConverter(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white text-white hover:text-black text-[10px] font-black uppercase tracking-wider border border-white/20 transition-all"
                    title="Convertir Kilogramos y Libras"
                >
                    <span>⚖️</span> <span>KG⇄LBS</span>
                </button>

                <button 
                    onClick={handleLogout} 
                    className="hidden lg:inline-flex px-3 py-1.5 rounded-xl bg-white/5 hover:bg-red-950/60 text-white/70 hover:text-red-400 text-[10px] font-black uppercase tracking-wider border border-white/10 transition-all"
                    title="Cerrar Sesión"
                >
                    Salir
                </button>
            </div>
        </header>

        <nav className="fixed bottom-3 md:bottom-5 left-1/2 -translate-x-1/2 w-[calc(100%-1rem)] max-w-2xl bg-[#0F0F11]/95 backdrop-blur-3xl border border-white/15 px-1.5 sm:px-5 py-2.5 md:py-3.5 rounded-3xl flex items-center justify-around gap-0.5 sm:gap-1 z-[500] shadow-[0_20px_50px_rgba(0,0,0,0.85)]">
            <button onClick={() => navigateTo('home')} className={`flex-1 flex flex-col items-center gap-0.5 py-1 rounded-2xl transition-all ${view === 'home' ? 'text-red-500 bg-red-500/10' : 'text-white/55 hover:text-white'}`}>
                <span className="text-base md:text-xl">📊</span>
                <span className="text-[8px] sm:text-[9px] font-black uppercase tracking-wide">Inicio</span>
            </button>
            <button onClick={() => navigateTo('crm')} className={`relative flex-1 flex flex-col items-center gap-0.5 py-1 rounded-2xl transition-all ${view === 'crm' ? 'text-red-500 bg-red-500/10' : 'text-white/55 hover:text-white'}`}>
                <span className="relative text-base md:text-xl">
                  👥
                  {crmBadgeCount > 0 && view !== 'crm' && (
                    <span
                      className="absolute -top-1 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[9px] font-black leading-none flex items-center justify-center shadow-[0_0_8px_rgba(239,68,68,0.85)] animate-pulse"
                      title={`${crmBadgeCount} atleta(s) con sesión o feedback nuevo`}
                    >
                      {crmBadgeCount > 9 ? '9+' : crmBadgeCount}
                    </span>
                  )}
                </span>
                <span className="text-[8px] sm:text-[9px] font-black uppercase tracking-wide">Atletas</span>
            </button>
            <button onClick={() => navigateTo('manager')} className={`flex-1 flex flex-col items-center gap-0.5 py-1 rounded-2xl transition-all ${view === 'manager' ? 'text-red-500 bg-red-500/10' : 'text-white/55 hover:text-white'}`}>
                <span className="text-base md:text-xl">📐</span>
                <span className="text-[8px] sm:text-[9px] font-black uppercase tracking-wide">Rutinas</span>
            </button>
            <button onClick={() => navigateTo('library')} className={`flex-1 flex flex-col items-center gap-0.5 py-1 rounded-2xl transition-all ${view === 'library' ? 'text-cyan-400 bg-cyan-500/10' : 'text-white/55 hover:text-white'}`}>
                <span className="text-base md:text-xl">📚</span>
                <span className="text-[8px] sm:text-[9px] font-black uppercase tracking-wide">Ejercicios</span>
            </button>
            <button onClick={() => navigateTo('athlete_home')} className={`flex-1 flex flex-col items-center gap-0.5 py-1 rounded-2xl transition-all text-emerald-300 hover:bg-emerald-500/10`}>
                <span className="text-base md:text-xl">🏋️</span>
                <span className="text-[8px] sm:text-[9px] font-black uppercase tracking-wide whitespace-nowrap">Mi Rutina</span>
            </button>
            {(user.role === 'admin' || user.role === 'owner') && (
                <button onClick={() => navigateTo('admin_dashboard')} className={`flex-1 flex flex-col items-center gap-0.5 py-1 rounded-2xl transition-all ${view === 'admin_dashboard' ? 'text-blue-400 bg-blue-500/10' : 'text-white/55 hover:text-white'}`}>
                    <span className="text-base md:text-xl">⚙️</span>
                    <span className="text-[8px] sm:text-[9px] font-black uppercase tracking-wide">Sistema</span>
                </button>
            )}
        </nav>

        <main className="animate-in fade-in duration-500">
            {view === 'home' && <CoachHome onViewChange={navigateTo} currentUser={user} />}
            {view === 'crm' && <AthleteCRM onSwitchUser={refreshWorkoutContext} currentUser={user} onCurrentUserUpdate={setUser} />}
            {view === 'library' && <ExerciseLibrary onBack={goBack} />}
            {view === 'manager' && <WorkoutManager />}
            {view === 'admin_dashboard' && <AdminDashboard currentUser={user} onNavigate={navigateTo} />}
        </main>

        {/* Modal Convertidor de Unidades KG ⇄ LBS */}
        <UnitConverterModal isOpen={showUnitConverter} onClose={() => setShowUnitConverter(false)} />
    </div>
  );
};

export default App;
