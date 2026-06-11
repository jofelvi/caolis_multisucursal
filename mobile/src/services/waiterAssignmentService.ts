import { api } from './api/apiClient';

interface WaiterAssignment {
  waiterId: string;
  waiterName: string;
}

interface RawUser {
  id?: string;
  _id?: string;
  name: string;
  role: string;
  isActive?: boolean;
}

interface RawOrder {
  id?: string;
  _id?: string;
  waiterId?: string | null;
  createdAt?: string;
}

function isTodayISO(iso: string | undefined): boolean {
  if (!iso) return false;
  const d = new Date(iso);
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

export const waiterAssignmentService = {
  /**
   * Retorna la lista de mesoneros activos.
   * NOTA: el filtro por check-in del dia se hara cuando attendance este en backend.
   * Por ahora devuelve todos los mesoneros con isActive=true.
   */
  async getActiveWaiters(): Promise<WaiterAssignment[]> {
    const users = await api.get<RawUser[]>('/api/users', { role: 'waiter' });
    return users
      .filter((u) => (u.isActive ?? true) && u.role === 'waiter')
      .map((u) => ({
        waiterId: String(u.id ?? u._id ?? ''),
        waiterName: u.name,
      }));
  },

  /**
   * Asigna un mesonero a una orden usando round-robin por carga diaria.
   */
  async assignWaiter(): Promise<WaiterAssignment | null> {
    const waiters = await this.getActiveWaiters();
    if (waiters.length === 0) return null;

    // Contar ordenes de hoy por mesonero
    let orders: RawOrder[] = [];
    try {
      orders = await api.get<RawOrder[]>('/api/orders');
    } catch {
      orders = [];
    }

    const loadByWaiter = new Map<string, number>();
    for (const w of waiters) loadByWaiter.set(w.waiterId, 0);

    for (const o of orders) {
      if (!isTodayISO(o.createdAt)) continue;
      const wId = o.waiterId;
      if (wId && loadByWaiter.has(wId)) {
        loadByWaiter.set(wId, (loadByWaiter.get(wId) ?? 0) + 1);
      }
    }

    let selected = waiters[0];
    let minLoad = loadByWaiter.get(selected.waiterId) ?? 0;
    for (const w of waiters) {
      const load = loadByWaiter.get(w.waiterId) ?? 0;
      if (load < minLoad) {
        minLoad = load;
        selected = w;
      }
    }

    return selected;
  },
};
