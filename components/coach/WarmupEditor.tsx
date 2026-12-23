import React, { useState } from 'react';
import { Exercise, WarmupConfig, WarmupItem } from '../../types/kinetix';
import { WARMUP_PRESETS, hasActiveWarmup } from '../../lib/workoutMeta';

interface WarmupEditorProps {
  warmup?: WarmupConfig;
  availableExercises?: Exercise[];
  onChange: (next?: WarmupConfig) => void;
}

export const WarmupEditor: React.FC<WarmupEditorProps> = ({
  warmup,
  availableExercises = [],
  onChange
}) => {
  const [expanded, setExpanded] = useState<boolean>(hasActiveWarmup(warmup));
  const [itemSearch, setItemSearch] = useState('');

  const current: WarmupConfig = warmup || {
    enabled: false,
    mode: '',
    durationMin: 8,
    notes: '',
    videoUrl: '',
    items: []
  };

  const isEnabled = hasActiveWarmup(current);

  const update = (patch: Partial<WarmupConfig>) => {
    const next: WarmupConfig = { ...current, ...patch, enabled: patch.enabled ?? true };
    onChange(next);
  };

  const applyPreset = (preset: (typeof WARMUP_PRESETS)[number]) => {
    setExpanded(true);
    update({
      enabled: true,
      mode: preset.mode,
      durationMin: preset.durationMin,
      notes: preset.notes || current.notes || ''
    });
  };

  const addItem = (item: WarmupItem) => {
    const items = [...(current.items || []), item];
    update({ enabled: true, items });
  };

  const updateItem = (idx: number, patch: Partial<WarmupItem>) => {
    const items = [...(current.items || [])];
    items[idx] = { ...items[idx], ...patch };
    update({ enabled: true, items });
  };

  const removeItem = (idx: number) => {
    const items = (current.items || []).filter((_, i) => i !== idx);
    update({ enabled: true, items });
  };

  const warmupLibrary = availableExercises.filter(ex => {
    const g = (ex.muscleGroup || '').toLowerCase();
    const isWarmupCat = g.includes('movilidad') || g.includes('cardio') || g.includes('calentamiento') || g.includes('funcional');
    const q = itemSearch.trim().toLowerCase();
    if (!q) return isWarmupCat;
    return ex.name.toLowerCase().includes(q) || g.includes(q);
  });

  return (
    <div className={`rounded-[28px] border transition-all ${isEnabled ? 'bg-orange-950/15 border-orange-500/35' : 'bg-[#0F0F11] border-white/10'}`}>
      <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setExpanded(v => !v)}
          className="flex items-center gap-3 text-left min-w-0 flex-1"
        >
          <span className="w-9 h-9 rounded-xl bg-orange-500/15 border border-orange-500/30 flex items-center justify-center text-base shrink-0">
            🔥
          </span>
          <div className="min-w-0">
            <p className="text-xs font-black uppercase tracking-wider text-orange-300 flex items-center gap-2">
              Calentamiento / Activación (Libre)
              {isEnabled && (
                <span className="text-[9px] bg-orange-500/20 border border-orange-500/40 text-orange-200 px-2 py-0.5 rounded-full">
                  Activo {current.durationMin ? `· ${current.durationMin} min` : ''}
                </span>
              )}
            </p>
            <p className="text-[11px] text-white/50 truncate">
              {isEnabled
                ? `${current.mode || 'Libre'}${current.items?.length ? ` · ${current.items.length} ejercicio(s)` : ''}`
                : 'Opcional: movilidad articular, corredora, bici, elíptica, modo libre y videos'}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          {isEnabled && (
            <button
              type="button"
              onClick={() => {
                onChange(undefined);
                setExpanded(false);
              }}
              className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-red-600/80 text-white/50 hover:text-white text-[9px] font-black uppercase tracking-wider transition-all"
            >
              Quitar
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (!expanded && !isEnabled) {
                update({ enabled: true, mode: current.mode || 'Movilidad articular', durationMin: current.durationMin || 8 });
              }
              setExpanded(v => !v);
            }}
            className="px-3 py-1.5 rounded-xl bg-orange-500/20 hover:bg-orange-500 text-orange-200 hover:text-black border border-orange-500/35 text-[10px] font-black uppercase tracking-wider transition-all"
          >
            {expanded ? 'Ocultar ▲' : isEnabled ? 'Editar ▼' : '+ Agregar'}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="px-5 pb-5 pt-2 border-t border-white/10 space-y-4">
          {/* Atajos rápidos */}
          <div className="space-y-1.5">
            <span className="text-[9px] font-black uppercase tracking-widest text-white/40 block">
              Atajos rápidos (puedes editar todo libremente)
            </span>
            <div className="flex flex-wrap gap-1.5">
              {WARMUP_PRESETS.map(p => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => applyPreset(p)}
                  className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider border transition-all ${
                    current.mode === p.mode
                      ? 'bg-orange-500 text-black border-orange-400'
                      : 'bg-black/60 text-white/70 border-white/10 hover:border-orange-400/50 hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-6 space-y-1">
              <label className="text-[9px] font-black uppercase text-white/40 tracking-widest block">
                Modo / Tipo de Calentamiento
              </label>
              <input
                type="text"
                value={current.mode || ''}
                onChange={e => update({ mode: e.target.value })}
                placeholder="ej: Corredora 12% inclinación, Movilidad tren superior..."
                className="w-full bg-black border border-white/10 focus:border-orange-500 rounded-xl px-3.5 py-2.5 text-xs font-bold text-white outline-none"
              />
            </div>

            <div className="md:col-span-2 space-y-1">
              <label className="text-[9px] font-black uppercase text-white/40 tracking-widest block">
                Minutos
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={current.durationMin ? String(current.durationMin) : ''}
                onFocus={e => e.currentTarget.select()}
                onChange={e => {
                  const cleaned = e.target.value.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '');
                  const val = parseInt(cleaned, 10);
                  update({ durationMin: !isNaN(val) && val > 0 ? val : undefined });
                }}
                placeholder="8"
                className="w-full bg-black border border-white/10 focus:border-orange-500 rounded-xl px-3.5 py-2.5 text-xs font-bold text-white outline-none text-center"
              />
            </div>

            <div className="md:col-span-4 space-y-1">
              <label className="text-[9px] font-black uppercase text-white/40 tracking-widest block">
                Video YouTube (Opcional)
              </label>
              <input
                type="text"
                value={current.videoUrl || ''}
                onChange={e => update({ videoUrl: e.target.value })}
                placeholder="https://youtube.com/watch?v=..."
                className="w-full bg-black border border-white/10 focus:border-orange-500 rounded-xl px-3.5 py-2.5 text-xs text-white/90 outline-none"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[9px] font-black uppercase text-white/40 tracking-widest block">
              Indicaciones libres del Coach (velocidad, inclinación, rondas, sensaciones)
            </label>
            <textarea
              rows={2}
              value={current.notes || ''}
              onChange={e => update({ notes: e.target.value })}
              placeholder="Ej: 5 min caminadora a 5 km/h con 3% inclinación + 2 rondas de movilidad de hombro y cadera."
              className="w-full bg-black border border-white/10 focus:border-orange-500 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none resize-y"
            />
          </div>

          {/* Lista opcional de ejercicios / videos de calentamiento */}
          <div className="space-y-2 pt-2 border-t border-white/5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[9px] font-black uppercase tracking-widest text-white/45">
                Ejercicios / Videos de activación ({current.items?.length || 0})
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {availableExercises.length > 0 && (
                  <>
                    <input
                      type="text"
                      value={itemSearch}
                      onChange={e => setItemSearch(e.target.value)}
                      placeholder="Buscar movilidad/cardio..."
                      className="bg-black border border-white/10 focus:border-orange-500 rounded-lg px-2.5 py-1.5 text-[11px] text-white outline-none w-40"
                    />
                    <select
                      className="bg-black border border-orange-500/30 rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-orange-300 outline-none max-w-[200px]"
                      onChange={e => {
                        const found = availableExercises.find(x => x.id === e.target.value);
                        if (found) {
                          addItem({
                            name: found.name,
                            duration: '1×10 / 60s',
                            notes: found.technique,
                            videoUrl: found.videoUrl
                          });
                        }
                        e.target.value = '';
                      }}
                    >
                      <option value="">+ Desde biblioteca...</option>
                      {warmupLibrary.map(ex => (
                        <option key={ex.id} value={ex.id}>
                          {ex.muscleGroup}: {ex.name}
                        </option>
                      ))}
                    </select>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => addItem({ name: '', duration: '5 min', notes: '', videoUrl: '' })}
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-black uppercase tracking-wider text-white"
                >
                  + Paso libre
                </button>
              </div>
            </div>

            {(current.items || []).map((item, idx) => (
              <div key={idx} className="bg-black/60 border border-white/10 rounded-2xl p-3 space-y-2">
                <div className="flex flex-wrap gap-2 items-center">
                  <input
                    type="text"
                    value={item.name}
                    onChange={e => updateItem(idx, { name: e.target.value })}
                    placeholder="Nombre (ej: Corredora suave, Cadera 90/90)"
                    className="flex-1 min-w-[160px] bg-black border border-white/10 focus:border-orange-500 rounded-lg px-3 py-1.5 text-xs font-bold text-white outline-none"
                  />
                  <input
                    type="text"
                    value={item.duration || ''}
                    onChange={e => updateItem(idx, { duration: e.target.value })}
                    placeholder="Tiempo / Reps"
                    className="w-28 bg-black border border-white/10 focus:border-orange-500 rounded-lg px-2.5 py-1.5 text-xs text-orange-200 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => removeItem(idx)}
                    className="px-2.5 py-1.5 rounded-lg bg-red-900/30 hover:bg-red-600 text-red-300 hover:text-white text-[10px] font-black"
                    title="Quitar paso"
                  >
                    ✕
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={item.notes || ''}
                    onChange={e => updateItem(idx, { notes: e.target.value })}
                    placeholder="Indicación (ej: inclinación 3%, ritmo suave)"
                    className="bg-black border border-white/10 focus:border-orange-500 rounded-lg px-3 py-1.5 text-[11px] text-white/80 outline-none"
                  />
                  <input
                    type="text"
                    value={item.videoUrl || ''}
                    onChange={e => updateItem(idx, { videoUrl: e.target.value })}
                    placeholder="Link YouTube (opcional)"
                    className="bg-black border border-white/10 focus:border-orange-500 rounded-lg px-3 py-1.5 text-[11px] text-white/80 outline-none"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
