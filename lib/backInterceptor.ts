// Pila LIFO de manejadores para el botón físico / gesto "Atrás" del celular (popstate)

type BackHandler = () => boolean;

const handlers: Array<{ id: number; fn: BackHandler }> = [];
const listeners = new Set<() => void>();
let nextId = 1;

const notifyListeners = () => {
  listeners.forEach(cb => {
    try {
      cb();
    } catch {}
  });
};

export function registerBackHandler(fn: BackHandler): () => void {
  const id = nextId++;
  handlers.push({ id, fn });
  notifyListeners();
  return () => {
    const idx = handlers.findIndex(h => h.id === id);
    if (idx >= 0) {
      handlers.splice(idx, 1);
      notifyListeners();
    }
  };
}

export function triggerTopBackHandler(): boolean {
  for (let i = handlers.length - 1; i >= 0; i--) {
    try {
      if (handlers[i].fn()) {
        return true;
      }
    } catch {}
  }
  return false;
}

export function hasActiveBackHandlers(): boolean {
  return handlers.length > 0;
}

export function subscribeBackHandlers(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}
