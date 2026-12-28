import { CalendarEvent, Workout, User } from '../types/kinetix';
import { storageService } from './storageService';
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient';

class CalendarService {
  private STORAGE_KEY = 'kinetix_calendar';
  private PENDING_UPSERT_KEY = 'kinetix_pending_cal_v1';
  private PENDING_DELETE_KEY = 'kinetix_pending_cal_del_v1';
  private flushInflight: Promise<void> | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        void this.flushPendingCalendarSync();
      });
    }
  }

  getLocalDateStr(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  private mapRowToEvent(row: any): CalendarEvent {
    return {
      id: row.id,
      type: row.type || 'workout',
      title: row.title || 'Entrenamiento Kinetix',
      start: row.start_at,
      end: row.end_at || row.start_at,
      allDay: row.all_day !== false,
      coachId: row.coach_id || 'jorge',
      athleteIds: Array.isArray(row.athlete_ids) ? row.athlete_ids : [],
      workoutTemplateId: row.workout_template_id || undefined,
      location: row.location || undefined
    };
  }

  private toCloudRow(e: CalendarEvent) {
    return {
      id: e.id,
      type: e.type,
      title: e.title,
      start_at: e.start,
      end_at: e.end,
      all_day: e.allDay,
      coach_id: e.coachId,
      athlete_ids: e.athleteIds,
      workout_template_id: e.workoutTemplateId || null,
      location: e.location || null
    };
  }

  private getPendingUpserts(): CalendarEvent[] {
    try {
      const raw = JSON.parse(localStorage.getItem(this.PENDING_UPSERT_KEY) || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  }

  private queuePendingUpserts(evts: CalendarEvent[]) {
    if (!evts.length) return;
    try {
      const map = new Map<string, CalendarEvent>();
      this.getPendingUpserts().forEach(e => map.set(e.id, e));
      evts.forEach(e => map.set(e.id, e));
      localStorage.setItem(this.PENDING_UPSERT_KEY, JSON.stringify(Array.from(map.values()).slice(-1000)));
    } catch {}
  }

  private dequeuePendingUpserts(ids: string[]) {
    if (!ids.length) return;
    try {
      const idSet = new Set(ids);
      const next = this.getPendingUpserts().filter(e => !idSet.has(e.id));
      if (next.length === 0) localStorage.removeItem(this.PENDING_UPSERT_KEY);
      else localStorage.setItem(this.PENDING_UPSERT_KEY, JSON.stringify(next));
    } catch {}
  }

  private getPendingDeletes(): string[] {
    try {
      const raw = JSON.parse(localStorage.getItem(this.PENDING_DELETE_KEY) || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  }

  private queuePendingDeletes(ids: string[]) {
    if (!ids.length) return;
    try {
      const idSet = new Set([...this.getPendingDeletes(), ...ids]);
      localStorage.setItem(this.PENDING_DELETE_KEY, JSON.stringify(Array.from(idSet).slice(-1000)));
      this.dequeuePendingUpserts(ids);
    } catch {}
  }

  async flushPendingCalendarSync(): Promise<void> {
    if (!isSupabaseConfigured || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
    if (this.flushInflight) return this.flushInflight;

    this.flushInflight = (async () => {
      const pendingDel = this.getPendingDeletes();
      if (pendingDel.length > 0) {
        try {
          const { error } = await supabase.from('kinetix_calendar').delete().in('id', pendingDel);
          if (!error) localStorage.removeItem(this.PENDING_DELETE_KEY);
        } catch {}
      }

      const pendingUp = this.getPendingUpserts();
      if (pendingUp.length > 0) {
        try {
          const { error } = await supabase.from('kinetix_calendar').upsert(pendingUp.map(e => this.toCloudRow(e)));
          if (!error) localStorage.removeItem(this.PENDING_UPSERT_KEY);
        } catch {}
      }
    })().finally(() => {
      this.flushInflight = null;
    });

    return this.flushInflight;
  }

  async pushEventsToCloudAsync(eventsToPush: CalendarEvent[]): Promise<{ synced: boolean; error?: string }> {
    if (!eventsToPush.length) return { synced: true };
    if (!isSupabaseConfigured) return { synced: true };
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this.queuePendingUpserts(eventsToPush);
      return { synced: false, error: 'Sin conexión a internet (en cola para subir al reconectar)' };
    }
    try {
      const rows = eventsToPush.map(e => this.toCloudRow(e));
      const { error } = await supabase.from('kinetix_calendar').upsert(rows);
      if (error) {
        console.warn('Calendar cloud upsert error:', error.message);
        this.queuePendingUpserts(eventsToPush);
        return { synced: false, error: error.message };
      }
      this.dequeuePendingUpserts(eventsToPush.map(e => e.id));
      return { synced: true };
    } catch (e: any) {
      this.queuePendingUpserts(eventsToPush);
      return { synced: false, error: e?.message || 'Error de red al subir calendario' };
    }
  }

  private pushEventsToCloud(eventsToPush: CalendarEvent[]) {
    void this.pushEventsToCloudAsync(eventsToPush);
  }

  private async deleteEventsFromCloudAsync(ids: string[]): Promise<void> {
    if (!ids.length || !isSupabaseConfigured) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this.queuePendingDeletes(ids);
      return;
    }
    try {
      const { error } = await supabase.from('kinetix_calendar').delete().in('id', ids);
      if (error) {
        this.queuePendingDeletes(ids);
      }
    } catch {
      this.queuePendingDeletes(ids);
    }
  }

  async syncCalendarFromCloud(athleteIdOrIds?: string | string[]): Promise<CalendarEvent[]> {
    const local = this.getEvents();
    if (!isSupabaseConfigured) return local;
    try {
      await this.flushPendingCalendarSync();
      const cutoffDate = new Date(Date.now() - 30 * 86400000);
      const cutoffIso = this.getLocalDateStr(cutoffDate);
      const { data, error } = await supabase
        .from('kinetix_calendar')
        .select('*')
        .gte('start_at', cutoffIso)
        .order('start_at', { ascending: true })
        .limit(5000);
      if (error || !data) {
        if (error) console.warn('syncCalendarFromCloud error:', error.message);
        return local;
      }

      const cloudEvents = data.map(r => this.mapRowToEvent(r));
      const serverTodayIso = storageService.getServerTodayIsoSync();
      const isClientUser = storageService.getUser()?.role === 'client';
      const idFilterList = Array.isArray(athleteIdOrIds)
        ? athleteIdOrIds.filter(Boolean)
        : athleteIdOrIds
        ? [athleteIdOrIds]
        : null;

      const filteredCloud = idFilterList
        ? cloudEvents.filter(e => {
            if (!e.athleteIds.some(aid => idFilterList.includes(aid))) return false;
            if (isClientUser) {
              const evtDay = String(e.start || '').slice(0, 10);
              return !evtDay || evtDay <= serverTodayIso;
            }
            return true;
          })
        : cloudEvents;

      const pendingDeleteSet = new Set(this.getPendingDeletes());
      const pendingUpserts = this.getPendingUpserts();

      // Guardar solo vista previa de solo lectura (fecha + título, SIN ejercicios ni IDs de plantilla) para que el atleta sepa qué toca mañana
      if (isClientUser && idFilterList) {
        const previewMap = new Map<string, { dateStr: string; title: string; type: CalendarEvent['type']; location?: string }>();
        cloudEvents.forEach(e => {
          if (!e.athleteIds.some(aid => idFilterList.includes(aid))) return;
          if (pendingDeleteSet.has(e.id)) return;
          const evtDay = String(e.start || '').slice(0, 10);
          if (!evtDay || evtDay <= serverTodayIso) return;
          if (e.type !== 'workout' && e.type !== 'rest') return;
          previewMap.set(evtDay, {
            dateStr: evtDay,
            title: String(e.title || '').trim(),
            type: e.type,
            location: e.location || undefined
          });
        });
        try {
          const sorted = Array.from(previewMap.values())
            .sort((a, b) => a.dateStr.localeCompare(b.dateStr))
            .slice(0, 14);
          localStorage.setItem('kinetix_upcoming_preview', JSON.stringify(sorted));
        } catch {}
      }

      // La nube es autoritativa para eventos >= cutoffIso, manteniendo cualquier evento local aún pendiente de subir
      const map = new Map<string, CalendarEvent>();
      filteredCloud.forEach(ce => {
        if (!pendingDeleteSet.has(ce.id)) map.set(ce.id, ce);
      });
      pendingUpserts.forEach(pe => {
        const d = (pe.start || '').slice(0, 10);
        if (d < cutoffIso) return;
        if (isClientUser && d > serverTodayIso) return;
        if (idFilterList && !pe.athleteIds.some(aid => idFilterList.includes(aid))) return;
        map.set(pe.id, pe);
      });

      const merged = Array.from(map.values());
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(merged));
      return merged;
    } catch (e) {
      return local;
    }
  }

  getUpcomingPreviews(): Array<{ dateStr: string; title: string; type: CalendarEvent['type']; location?: string }> {
    try {
      const todayIso = storageService.getServerTodayIsoSync();
      const raw = localStorage.getItem('kinetix_upcoming_preview');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((item: any) => item && typeof item.dateStr === 'string' && item.dateStr > todayIso);
    } catch {
      return [];
    }
  }

  getEvents(): CalendarEvent[] {
    try {
      const data = localStorage.getItem(this.STORAGE_KEY);
      return data ? JSON.parse(data) : [];
    } catch (e) {
      return [];
    }
  }

  saveEvent(event: CalendarEvent) {
    const events = this.getEvents().filter(e => e.id !== event.id);
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify([...events, event]));
    this.pushEventsToCloud([event]);
  }

  async saveEventAsync(event: CalendarEvent): Promise<{ synced: boolean; error?: string }> {
    const events = this.getEvents().filter(e => e.id !== event.id);
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify([...events, event]));
    return this.pushEventsToCloudAsync([event]);
  }

  async replaceAthleteDayEventAsync(
    athleteId: string,
    dateStr: string,
    event: CalendarEvent
  ): Promise<{ synced: boolean; error?: string }> {
    const existing = this.getEvents();
    const pushed: CalendarEvent[] = [];
    const replacedIds: string[] = [];
    const nextEvents: CalendarEvent[] = [];

    for (const e of existing) {
      if (e.id === event.id) continue;
      const sameDayAthlete =
        e.type === 'workout' &&
        e.start.startsWith(dateStr) &&
        e.athleteIds.includes(athleteId);
      if (!sameDayAthlete) {
        nextEvents.push(e);
        continue;
      }
      if (e.athleteIds.length > 1) {
        const detached = { ...e, athleteIds: e.athleteIds.filter(id => id !== athleteId) };
        nextEvents.push(detached);
        pushed.push(detached);
      } else {
        replacedIds.push(e.id);
      }
    }

    nextEvents.push(event);
    pushed.push(event);
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(nextEvents));

    if (replacedIds.length > 0) {
      this.dequeuePendingUpserts(replacedIds);
      await this.deleteEventsFromCloudAsync(replacedIds);
    }
    return this.pushEventsToCloudAsync(pushed);
  }

  deleteEvent(eventId: string) {
    const events = this.getEvents().filter(e => e.id !== eventId);
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(events));
    this.dequeuePendingUpserts([eventId]);
    void this.deleteEventsFromCloudAsync([eventId]);
  }

  clearDaySessions(athleteId: string, dateStr: string) {
    const all = this.getEvents();
    const toDelete: string[] = [];
    const events = all.filter(e => {
      const eDate = e.start.split('T')[0];
      const isTargetDay = eDate === dateStr;
      const isTargetAthlete = e.athleteIds.includes(athleteId);
      const isWorkout = e.type === 'workout';
      if (isTargetDay && isTargetAthlete && isWorkout) {
        toDelete.push(e.id);
        return false;
      }
      return true;
    });
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(events));
    if (toDelete.length > 0) {
      this.dequeuePendingUpserts(toDelete);
      void this.deleteEventsFromCloudAsync(toDelete);
    }
  }

  getScheduledSession(date: Date, userIdOrIds: string | string[]): string | null {
    const events = this.getEvents();
    const targetDateStr = this.getLocalDateStr(date);
    if (storageService.getUser()?.role === 'client' && targetDateStr > storageService.getServerTodayIsoSync()) {
      return null;
    }

    const ids = Array.isArray(userIdOrIds) ? userIdOrIds : [userIdOrIds];
    const session = events.find(e => {
      const eventDateStr = e.start.split('T')[0];
      return eventDateStr === targetDateStr && e.athleteIds.some(aid => ids.includes(aid)) && e.type === 'workout';
    });

    return session?.workoutTemplateId || null;
  }

  batchScheduleVenue(athleteId: string, startDateStr: string, weeks: number, targetDays: number[], isVenue: boolean): number {
    const events = this.getEvents();
    const pushed: CalendarEvent[] = [];
    let count = 0;
    const baseDate = new Date(`${startDateStr}T12:00:00`);

    for (let w = 0; w < weeks; w++) {
      targetDays.forEach(dayIdx => {
        const currentBase = new Date(baseDate);
        currentBase.setDate(baseDate.getDate() + (w * 7));
        const diff = dayIdx - currentBase.getDay();
        const targetDate = new Date(currentBase);
        targetDate.setDate(currentBase.getDate() + diff);

        const targetStr = this.getLocalDateStr(targetDate);

        const existingIdx = events.findIndex(e => e.start.startsWith(targetStr) && e.athleteIds.includes(athleteId));

        if (existingIdx >= 0) {
          events[existingIdx].location = isVenue ? 'Kinetix Functional Zone' : undefined;
          pushed.push(events[existingIdx]);
          count++;
        } else if (isVenue) {
          const id = `class-${athleteId}-${targetStr}`;
          const newEvent: CalendarEvent = {
            id: `evt-${id}`,
            type: 'workout',
            title: 'Kinetix Class',
            start: `${targetStr}T12:00:00`,
            end: `${targetStr}T13:00:00`,
            allDay: true,
            coachId: 'system',
            athleteIds: [athleteId],
            workoutTemplateId: id,
            location: 'Kinetix Functional Zone'
          };
          void storageService.saveUserSpecificWorkout({
            id: id, name: 'Kinetix Class', day: 1, exercises: [], isTemplate: false, scheduledDate: targetStr
          });
          events.push(newEvent);
          pushed.push(newEvent);
          count++;
        }
      });
    }
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(events));
    this.pushEventsToCloud(pushed);
    return count;
  }

  projectDateRange(
    template: Workout,
    user: User,
    days: number[],
    startStr: string,
    endStr: string,
    location?: string,
    options?: { preserveExisting?: boolean }
  ): {
    success: boolean;
    added: number;
    skipped: number;
    message: string;
    cloudPromise?: Promise<{ synced: boolean; error?: string }>;
  } {
    let events = this.getEvents();
    const pushed: CalendarEvent[] = [];
    const replacedIds: string[] = [];
    const startDate = new Date(`${startStr}T12:00:00`);
    const endDate = new Date(`${endStr}T12:00:00`);
    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime()) || endDate < startDate || days.length === 0) {
      return { success: false, added: 0, skipped: 0, message: 'Rango de fechas inválido' };
    }

    const daySet = new Set(days);
    const eventTitle = template.publicTitle || template.name;
    let added = 0;
    let skipped = 0;

    const cursor = new Date(startDate);
    let safety = 0;
    while (cursor <= endDate && safety < 180) {
      safety++;
      if (daySet.has(cursor.getDay())) {
        const dateStr = this.getLocalDateStr(cursor);
        const existingSameDay = events.filter(
          e => e.start.startsWith(dateStr) && e.athleteIds.includes(user.id) && e.type === 'workout'
        );

        if (options?.preserveExisting && existingSameDay.length > 0) {
          skipped++;
          cursor.setDate(cursor.getDate() + 1);
          continue;
        }

        const preservedLocation = location || existingSameDay.find(e => e.location)?.location;

        const nextEvents: CalendarEvent[] = [];
        for (const e of events) {
          const sameDayAthlete = e.start.startsWith(dateStr) && e.athleteIds.includes(user.id) && e.type === 'workout';
          if (!sameDayAthlete) {
            nextEvents.push(e);
            continue;
          }
          if (e.athleteIds.length > 1) {
            const detached = { ...e, athleteIds: e.athleteIds.filter(id => id !== user.id) };
            nextEvents.push(detached);
            pushed.push(detached);
          } else {
            replacedIds.push(e.id);
          }
        }
        events = nextEvents;

        const newEvt: CalendarEvent = {
          id: `meso-${user.id}-${dateStr}-${template.id}`,
          type: 'workout',
          title: eventTitle,
          start: `${dateStr}T12:00:00`,
          end: `${dateStr}T13:00:00`,
          allDay: true,
          coachId: 'jorge',
          athleteIds: [user.id],
          workoutTemplateId: template.id,
          location: preservedLocation
        };
        events.push(newEvt);
        pushed.push(newEvt);
        added++;
      }
      cursor.setDate(cursor.getDate() + 1);
    }

    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(events));
    const cloudPromise = (async () => {
      if (replacedIds.length > 0) {
        await this.deleteEventsFromCloudAsync(replacedIds);
      }
      return this.pushEventsToCloudAsync(pushed);
    })();
    return { success: true, added, skipped, message: 'Proyección exitosa', cloudPromise };
  }

  async projectDateRangeAsync(
    template: Workout,
    user: User,
    days: number[],
    startStr: string,
    endStr: string,
    location?: string,
    options?: { preserveExisting?: boolean }
  ): Promise<{ success: boolean; added: number; skipped: number; message: string; synced: boolean; error?: string }> {
    const res = this.projectDateRange(template, user, days, startStr, endStr, location, options);
    const cloud = res.cloudPromise ? await res.cloudPromise : { synced: true };
    return {
      success: res.success,
      added: res.added,
      skipped: res.skipped,
      message: res.message,
      synced: cloud.synced,
      error: cloud.error
    };
  }

  projectMesocycle(template: Workout, user: User, days: number[], startStr: string, weeks: number, location?: string, offsetDays: number = 0): any {
    let events = this.getEvents();
    const pushed: CalendarEvent[] = [];
    const replacedIds: string[] = [];
    const baseDate = new Date(`${startStr}T12:00:00`);
    baseDate.setDate(baseDate.getDate() + offsetDays);

    let added = 0;
    const eventTitle = template.publicTitle || template.name;

    for (let w = 0; w < weeks; w++) {
      days.forEach(dayIdx => {
        const currentBase = new Date(baseDate);
        currentBase.setDate(baseDate.getDate() + (w * 7));

        const diff = dayIdx - currentBase.getDay();
        const targetDate = new Date(currentBase);
        targetDate.setDate(currentBase.getDate() + diff);

        const dateStr = this.getLocalDateStr(targetDate);

        events = events.filter(e => {
          const sameDayAthlete = e.start.startsWith(dateStr) && e.athleteIds.includes(user.id) && e.type === 'workout';
          if (sameDayAthlete) replacedIds.push(e.id);
          return !sameDayAthlete;
        });

        const newEvt: CalendarEvent = {
          id: `meso-${user.id}-${dateStr}-${template.id}`,
          type: 'workout',
          title: eventTitle,
          start: `${dateStr}T12:00:00`,
          end: `${dateStr}T13:00:00`,
          allDay: true,
          coachId: 'jorge',
          athleteIds: [user.id],
          workoutTemplateId: template.id,
          location: location
        };
        events.push(newEvt);
        pushed.push(newEvt);
        added++;
      });
    }
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(events));
    if (replacedIds.length > 0) {
      void this.deleteEventsFromCloudAsync(replacedIds);
    }
    this.pushEventsToCloud(pushed);
    return { success: true, added, message: 'Proyección exitosa' };
  }

  async scheduleKinetixDaysAsync(
    athleteIds: string[],
    startStr: string,
    endStr: string,
    daysByAthlete: Record<string, number[]>,
    defaultDays: number[],
    options?: { title?: string; preserveExisting?: boolean; coachId?: string }
  ): Promise<{ success: boolean; added: number; skipped: number; synced: boolean; error?: string }> {
    const startDate = new Date(`${startStr}T12:00:00`);
    const endDate = new Date(`${endStr}T12:00:00`);
    if (!athleteIds.length || isNaN(startDate.getTime()) || isNaN(endDate.getTime()) || endDate < startDate) {
      return { success: false, added: 0, skipped: 0, synced: false, error: 'Selecciona personas y fechas válidas.' };
    }

    let events = this.getEvents();
    const pushed: CalendarEvent[] = [];
    const replacedIds: string[] = [];
    const isSingleDay = startStr === endStr;
    const eventTitle = (options?.title || '').trim() || 'Entrenamiento Presencial Kinetix';
    const coachId = options?.coachId || storageService.getUser()?.id || 'jorge';
    let added = 0;
    let skipped = 0;

    for (const athleteId of athleteIds) {
      const effectiveDays = isSingleDay
        ? [startDate.getDay()]
        : (daysByAthlete[athleteId] ?? defaultDays);
      if (!effectiveDays.length) continue;
      const daySet = new Set(effectiveDays);

      const cursor = new Date(startDate);
      let safety = 0;
      while (cursor <= endDate && safety < 180) {
        safety++;
        if (daySet.has(cursor.getDay())) {
          const dateStr = this.getLocalDateStr(cursor);
          const existingSameDay = events.filter(
            e => e.start.startsWith(dateStr) && e.athleteIds.includes(athleteId) && e.type === 'workout'
          );

          if (options?.preserveExisting && existingSameDay.length > 0) {
            skipped++;
            cursor.setDate(cursor.getDate() + 1);
            continue;
          }

          const nextEvents: CalendarEvent[] = [];
          for (const e of events) {
            const sameDayAthlete = e.start.startsWith(dateStr) && e.athleteIds.includes(athleteId) && e.type === 'workout';
            if (!sameDayAthlete) {
              nextEvents.push(e);
              continue;
            }
            if (e.athleteIds.length > 1) {
              const detached = { ...e, athleteIds: e.athleteIds.filter(id => id !== athleteId) };
              nextEvents.push(detached);
              pushed.push(detached);
            } else {
              replacedIds.push(e.id);
            }
          }
          events = nextEvents;

          const newEvt: CalendarEvent = {
            id: `kinetix-${athleteId}-${dateStr}`,
            type: 'workout',
            title: eventTitle,
            start: `${dateStr}T12:00:00`,
            end: `${dateStr}T13:00:00`,
            allDay: true,
            coachId,
            athleteIds: [athleteId],
            workoutTemplateId: undefined,
            location: 'Kinetix Functional Zone'
          };
          events.push(newEvt);
          pushed.push(newEvt);
          added++;
        }
        cursor.setDate(cursor.getDate() + 1);
      }
    }

    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(events));
    const uniqueReplaced = Array.from(new Set(replacedIds.filter(id => !pushed.some(p => p.id === id))));
    if (uniqueReplaced.length > 0) {
      await this.deleteEventsFromCloudAsync(uniqueReplaced);
    }
    const cloud = pushed.length > 0 ? await this.pushEventsToCloudAsync(pushed) : { synced: true };
    return {
      success: true,
      added,
      skipped,
      synced: cloud.synced,
      error: cloud.error
    };
  }
}

export const calendarService = new CalendarService();
