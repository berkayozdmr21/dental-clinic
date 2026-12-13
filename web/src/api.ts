import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

export type Doctor = { id: number; name: string; specialty: string; bio: string; color: string; active: boolean };
export type Service = { id: number; name: string; description: string; durationMinutes: number; active: boolean; careTips: string };
export type Hours = { day: string; isClosed: boolean; open: string; close: string; breakStart: string | null; breakEnd: string | null };
export type Clinic = { name: string; phone: string; address: string; mapUrl: string; hours: Hours[] };
export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;
export type Slot = { time: string; doctorIds: number[] };
export type DaySummary = { date: string; isClosed: boolean; freeCount: number };
export type Status = 'Pending' | 'Confirmed' | 'Completed' | 'Cancelled' | 'NoShow';
export type Appointment = {
  id: number; date: string; start: string; end: string; status: Status;
  doctorId: number; doctorName: string; doctorColor: string; serviceId: number; serviceName: string;
  patientName: string; patientPhone: string; note: string; source: string; canCancel: boolean; movedFrom: string; careTips: string; forName: string; attending: boolean; canAttend: boolean;
};
export type User = { id: number; fullName: string; phone: string; role: 'Patient' | 'Staff' | 'Doctor' };
type Session = { token: string; user: User } | null;

/* ---- oturum ---- */
const KEY = 'mine.session';
const sessionListeners = new Set<() => void>();
let session: Session = JSON.parse(localStorage.getItem(KEY) ?? 'null');

export function setSession(next: Session) {
  session = next;
  if (next) localStorage.setItem(KEY, JSON.stringify(next));
  else localStorage.removeItem(KEY);
  sessionListeners.forEach((l) => l());
}

export const useSession = () =>
  useSyncExternalStore((l) => { sessionListeners.add(l); return () => void sessionListeners.delete(l); }, () => session);

/* ---- istek ---- */
export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(session ? { Authorization: `Bearer ${session.token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Sunucuya ulaşılamadı.');
  }
  if (res.ok) return (res.status === 204 ? undefined : await res.json()) as T;
  const data = await res.json().catch(() => null);
  if (res.status === 401 && session) setSession(null);
  if (res.status === 429) throw new Error('Çok fazla deneme. Bir dakika sonra tekrar deneyin.');
  throw new Error(data?.error ?? (res.status >= 500 ? 'Sunucuya ulaşılamadı.' : 'İstek başarısız oldu.'));
}

/* ---- canlı güncelleme: tek EventSource, tüm ekranlar paylaşır ---- */
const liveListeners = new Set<() => void>();
let source: EventSource | null = null;

function subscribeLive(listener: () => void) {
  liveListeners.add(listener);
  if (!source) {
    source = new EventSource('/api/events');
    source.onmessage = () => liveListeners.forEach((l) => l());
  }
  return () => {
    liveListeners.delete(listener);
    if (liveListeners.size === 0) { source?.close(); source = null; }
  };
}

/** Veriyi çeker ve sunucuda bir şey değişince kendiliğinden tazeler. */
export function useApi<T>(path: string | null) {
  const [state, setState] = useState<{ path: string | null; data?: T; error?: string }>({ path });
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => subscribeLive(reload), [reload]);
  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    api<T>(path)
      .then((data) => !cancelled && setState({ path, data }))
      .catch((e: Error) => !cancelled && setState({ path, error: e.message }));
    return () => { cancelled = true; };
  }, [path, tick]);

  const current = state.path === path ? state : { data: undefined, error: undefined };
  return { data: current.data, error: current.error, reload };
}

/* ---- tarih yardımcıları ---- */
export const parseDate = (iso: string) => new Date(`${iso}T12:00:00`);
export const toIso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Klinik saatine göre bugünün tarihi. */
export const todayIso = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date());
export const addDays = (iso: string, n: number) => { const d = parseDate(iso); d.setDate(d.getDate() + n); return toIso(d); };
export const formatDate = (iso: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', weekday: 'long' }) =>
  parseDate(iso).toLocaleDateString('tr-TR', opts);

export const movedLabel = (from: string) => `${formatDate(from.slice(0, 10), { day: 'numeric', month: 'long' })} ${from.slice(11)} saatinden ertelendi`;

export const statusLabel: Record<Status, string> = {
  Pending: 'Onay bekliyor', Confirmed: 'Onaylandı', Completed: 'Tamamlandı', Cancelled: 'İptal', NoShow: 'Gelmedi',
};
export const dayLabel: Record<string, string> = {
  Monday: 'Pazartesi', Tuesday: 'Salı', Wednesday: 'Çarşamba', Thursday: 'Perşembe',
  Friday: 'Cuma', Saturday: 'Cumartesi', Sunday: 'Pazar',
};
export const initials = (name: string) =>
  name.replace(/^(Dr\.|Dt\.|Prof\.|Doç\.)\s*/g, '').replace(/^(Dt\.)\s*/, '').split(/\s+/).map((w) => w[0]).slice(0, 2).join('');

export type FamilyMember = { id: number; fullName: string };
export type Waiting = {
  id: number; date: string; serviceId: number; serviceName: string; doctorId: number | null; doctorName: string;
  familyMemberId: number | null; patientName: string; patientPhone: string; freeSlots: number;
};
export type Plan = { id: number; patientName: string; title: string; steps: { title: string; doneOn: string | null }[] };
