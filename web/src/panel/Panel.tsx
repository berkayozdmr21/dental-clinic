import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  addDays, api, Appointment, Clinic, dayLabel, DaySummary, Doctor, formatDate, Hours, movedLabel, parseDate, Service,
  Slot, Status, statusLabel, todayIso, useApi, useSession,
} from '../api';
import AuthForm from '../components/AuthForm';
import Patients from './Patients';
import Summary from './Summary';
import Recall from './Recall';
import Plans from './Plans';
import Waitlist from './Waitlist';
import TimePicker from '../components/TimePicker';

const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const PX = 1.5; // dakika başına piksel
type TimeOff = { id: number; doctorId: number | null; doctorName: string; date: string; start: string; end: string; reason: string };

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} onClose={onClose}>
      <div className="modal-head"><h2>{title}</h2><button className="link" onClick={onClose} aria-label="Kapat">✕</button></div>
      {children}
    </dialog>
  );
}

/** Formu gönderir, hatayı gösterir. */
function useSubmit() {
  const [error, setError] = useState('');
  const run = async (action: () => Promise<unknown>) => {
    setError('');
    try { await action(); return true; }
    catch (e) { setError((e as Error).message); return false; }
  };
  return { error, run };
}

const formData = (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
};

function MoveForm({ appointment: a, doctors, onSaved }: { appointment: Appointment; doctors: Doctor[]; onSaved: (date: string) => void }) {
  const [doctorId, setDoctor] = useState(a.doctorId);
  const [picked, setPicked] = useState(a.date);
  const [chosen, setChosen] = useState('');
  const action = useSubmit();
  const days = useApi<DaySummary[]>(`/admin/appointments/${a.id}/days?doctorId=${doctorId}`);
  const date = days.data?.find((d) => d.date === picked && d.freeCount > 0)?.date ?? days.data?.find((d) => d.freeCount > 0)?.date ?? '';
  const day = useApi<{ slots: Slot[] }>(date ? `/admin/appointments/${a.id}/slots?date=${date}&doctorId=${doctorId}` : null);
  const time = day.data?.slots.some((s) => s.time === chosen) ? chosen : '';
  return (
    <div className="stack reschedule">
      <label>Hekim<select value={doctorId} onChange={(e) => { setDoctor(Number(e.target.value)); setChosen(''); }}>
        {doctors.filter((d) => d.active).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
      </select></label>
      <TimePicker days={days.data} date={date} onDate={(d) => { setPicked(d); setChosen(''); }} slots={day.data?.slots} time={time} onTime={setChosen} />
      {action.error && <p className="error" role="alert">{action.error}</p>}
      <button className="btn dark" disabled={!time} onClick={async () => {
        if (await action.run(() => api(`/admin/appointments/${a.id}/move`, 'POST', { date, time, doctorId }))) onSaved(date);
      }}>{time ? `${formatDate(date, { day: 'numeric', month: 'long' })} ${time} saatine taşı` : 'Bir saat seç'}</button>
    </div>
  );
}

function Calendar() {
  const [date, setDate] = useState(() => {
    const t = todayIso();
    return parseDate(t).getDay() === 0 ? addDays(t, 1) : t;
  });
  const appointments = useApi<Appointment[]>(`/admin/appointments?date=${date}`);
  const doctors = useApi<Doctor[]>('/admin/doctors');
  const services = useApi<Service[]>('/services');
  const clinic = useApi<Clinic>('/clinic');
  const offs = useApi<TimeOff[]>('/admin/time-off');
  const [adding, setAdding] = useState<{ doctor: Doctor; time: string } | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [moving, setMoving] = useState(false);
  const action = useSubmit();
  const manager = useSession()?.user.role === 'Staff';

  const day = clinic.data?.hours.find((h) => h.day === DAYS[parseDate(date).getDay()]);
  const open = day && !day.isClosed ? minutes(day.open) : 0;
  const close = day && !day.isClosed ? minutes(day.close) : 0;
  const chosen = appointments.data?.find((a) => a.id === selected);
  const live = appointments.data?.filter((a) => a.status !== 'Cancelled') ?? [];
  const pending = live.filter((a) => a.status === 'Pending').length;
  const columns = doctors.data?.filter((d) => d.active || live.some((a) => a.doctorId === d.id)) ?? [];
  const box = (start: string, end: string) => ({
    top: (minutes(start) - open) * PX, height: (minutes(end) - minutes(start)) * PX - 4,
  });

  const setStatus = async (status: Status) => {
    if (await action.run(() => api(`/admin/appointments/${selected}/status`, 'PATCH', { status }))) {
      setSelected(null);
      appointments.reload();
    }
  };

  return (
    <>
      <div className="toolbar">
        <div><h2>{formatDate(date)}</h2><span className="muted">{live.length} randevu{pending > 0 && ` · ${pending} onay bekliyor`}</span></div>
        <div className="row">
          <button className="btn line" onClick={() => setDate(addDays(date, -1))} aria-label="Önceki gün">←</button>
          <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Tarih" />
          <button className="btn line" onClick={() => setDate(addDays(date, 1))} aria-label="Sonraki gün">→</button>
        </div>
      </div>
      {(appointments.error || action.error) && <p className="error" role="alert">{appointments.error || action.error}</p>}
      {day?.isClosed && <p className="card">Klinik bu gün kapalı.</p>}
      {day && !day.isClosed && (
        <div className="calendar">
          <div className="hours-col">
            <h3>&nbsp;</h3>
            <div style={{ height: (close - open) * PX }}>
              {Array.from({ length: Math.ceil((close - open) / 60) }, (_, i) => (
                <span key={i} style={{ top: i * 60 * PX }}>{clock(open + i * 60)}</span>
              ))}
            </div>
          </div>
          {columns.map((d) => (
            <div className="col" key={d.id}>
              <h3 style={{ borderColor: d.color }}>{d.name}</h3>
              <div className="track" style={{ height: (close - open) * PX }}>
                {/* Telefonla arayan hastayı yalnızca klinik yönetimi ekler. */}
                {manager && Array.from({ length: Math.floor((close - open) / 30) }, (_, i) => open + i * 30).map((m) => (
                  <button key={m} className="empty" style={{ top: (m - open) * PX, height: 30 * PX - 4 }}
                    onClick={() => setAdding({ doctor: d, time: clock(m) })} aria-label={`${d.name} ${clock(m)} randevu ekle`}>
                    + {clock(m)}
                  </button>
                ))}
                {day.breakStart && day.breakEnd && <div className="block-off" style={box(day.breakStart, day.breakEnd)}>Öğle arası</div>}
                {offs.data?.filter((o) => o.date === date && (o.doctorId === null || o.doctorId === d.id)).map((o) => {
                  const from = clock(Math.max(open, minutes(o.start))), to = clock(Math.min(close, minutes(o.end)));
                  return from < to && <div key={o.id} className="block-off" style={box(from, to)}>İzin{o.reason && ` · ${o.reason}`}</div>;
                })}
                {live.filter((a) => a.doctorId === d.id).map((a) => (
                  <button key={a.id} className={`appt ${a.status}`} style={box(a.start, a.end)} onClick={() => { setSelected(a.id); setMoving(false); }}>
                    <strong>{a.start} · {a.patientName}</strong>
                    <span>{a.serviceName} · {statusLabel[a.status]}{a.attending && ' · ✓ geliyor'}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {chosen && (
        <Modal title={chosen.patientName} onClose={() => setSelected(null)}>
          <p><strong>{chosen.start}–{chosen.end}</strong> · {chosen.serviceName} · {chosen.doctorName}</p>
          <p><a href={`tel:+90${chosen.patientPhone}`}>0{chosen.patientPhone}</a> · {statusLabel[chosen.status]} · {chosen.source === 'mobile' ? 'mobil' : chosen.source}{chosen.attending && ' · ✓ geleceğini bildirdi'}</p>
          {chosen.note && <p className="card compact">{chosen.note}</p>}
          {chosen.movedFrom && <p className="muted">{movedLabel(chosen.movedFrom)}</p>}
          <div className="row">
            {chosen.status === 'Pending' && <button className="btn dark" onClick={() => setStatus('Confirmed')}>Onayla</button>}
            <button className="btn line" onClick={() => setStatus('Completed')}>Tamamlandı</button>
            <button className="btn line" onClick={() => setStatus('NoShow')}>Gelmedi</button>
            <button className="btn danger" onClick={() => setStatus('Cancelled')}>İptal et</button>
            {manager && (chosen.status === 'Pending' || chosen.status === 'Confirmed') && (
              <button className="btn line" onClick={() => setMoving(!moving)}>{moving ? 'Taşımaktan vazgeç' : 'Taşı'}</button>
            )}
          </div>
          {moving && <MoveForm appointment={chosen} doctors={doctors.data ?? []} onSaved={(to) => { setSelected(null); setMoving(false); setDate(to); appointments.reload(); }} />}
          <Plans key={chosen.patientPhone + chosen.patientName} phone={chosen.patientPhone} name={chosen.patientName} />
        </Modal>
      )}

      {adding && <AddAppointment {...adding} date={date} services={services.data ?? []}
        onClose={() => setAdding(null)} onSaved={() => { setAdding(null); appointments.reload(); }} />}
    </>
  );
}

function AddAppointment({ doctor, time, date, services, onClose, onSaved }: {
  doctor: Doctor; time: string; date: string; services: Service[]; onClose: () => void; onSaved: () => void;
}) {
  const { error, run } = useSubmit();
  return (
    <Modal title={`${time} · ${doctor.name}`} onClose={onClose}>
      <form className="stack" onSubmit={async (e) => {
        const data = formData(e);
        const body = { ...data, serviceId: Number(data.serviceId), doctorId: doctor.id, date, time };
        if (await run(() => api('/admin/appointments', 'POST', body))) onSaved();
      }}>
        <label>Tedavi<select name="serviceId">{services.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.durationMinutes} dk)</option>)}</select></label>
        <label>Hasta adı<input name="patientName" required minLength={3} /></label>
        <label>Telefon<input name="patientPhone" type="tel" required /></label>
        <label>Not<input name="note" maxLength={300} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn dark">Randevuyu kaydet</button>
      </form>
    </Modal>
  );
}

function DoctorForm({ item, onSaved }: { item?: Doctor; onSaved: () => void }) {
  const { error, run } = useSubmit();
  return (
    <form className="card stack" onSubmit={async (e) => {
      const form = e.currentTarget;
      const data = formData(e);
      const body = { ...data, active: data.active === 'on' };
      if (await run(() => api(item ? `/admin/doctors/${item.id}` : '/admin/doctors', item ? 'PUT' : 'POST', body))) {
        if (!item) form.reset();
        onSaved();
      }
    }}>
      <h3>{item?.name ?? 'Yeni hekim'}</h3>
      <label>Ad<input name="name" defaultValue={item?.name} required /></label>
      <label>Uzmanlık<input name="specialty" defaultValue={item?.specialty} required /></label>
      <label>Tanıtım<textarea name="bio" rows={2} defaultValue={item?.bio} /></label>
      <label>Takvim rengi<input name="color" type="color" defaultValue={item?.color ?? '#0E6F66'} /></label>
      <label className="check"><input name="active" type="checkbox" defaultChecked={item?.active ?? true} /> Randevu alıyor</label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn dark">{item ? 'Kaydet' : 'Ekle'}</button>
    </form>
  );
}

function ServiceForm({ item, onSaved }: { item?: Service; onSaved: () => void }) {
  const { error, run } = useSubmit();
  return (
    <form className="card stack" onSubmit={async (e) => {
      const form = e.currentTarget;
      const data = formData(e);
      const body = { ...data, durationMinutes: Number(data.durationMinutes), active: data.active === 'on' };
      if (await run(() => api(item ? `/admin/services/${item.id}` : '/admin/services', item ? 'PUT' : 'POST', body))) {
        if (!item) form.reset();
        onSaved();
      }
    }}>
      <h3>{item?.name ?? 'Yeni tedavi'}</h3>
      <label>Ad<input name="name" defaultValue={item?.name} required /></label>
      <label>Açıklama<input name="description" defaultValue={item?.description} /></label>
      <label>Tedavi sonrası bakım önerileri (her satır bir madde)<textarea name="careTips" rows={5} maxLength={1000} defaultValue={item?.careTips} /></label>
      <label>Süre (dk)<input name="durationMinutes" type="number" min={30} max={240} step={30} defaultValue={item?.durationMinutes ?? 30} required /></label>
      <label className="check"><input name="active" type="checkbox" defaultChecked={item?.active ?? true} /> Yayında</label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn dark">{item ? 'Kaydet' : 'Ekle'}</button>
    </form>
  );
}

/** Hekimin yalnızca kendi takvimini göreceği giriş hesabı. */
function DoctorAccount({ doctor }: { doctor: Doctor }) {
  const { data, reload } = useApi<{ phone: string | null }>(`/admin/doctors/${doctor.id}/account`);
  const [saved, setSaved] = useState(false);
  const action = useSubmit();
  if (!data) return null;
  const path = `/admin/doctors/${doctor.id}/account`;
  return (
    <form className="card stack" key={data.phone ?? 'new'} onChange={() => setSaved(false)} onSubmit={async (e) => {
      const form = e.currentTarget;
      const body = formData(e);
      if (await action.run(() => api(path, 'PUT', body))) {
        (form.elements.namedItem('password') as HTMLInputElement).value = '';
        setSaved(true);
        reload();
      }
    }}>
      <h3>{doctor.name} · giriş</h3>
      <p className="muted">{data.phone ? 'Hekim bu telefonla girer ve yalnızca kendi takvimini görür.' : 'Henüz hesabı yok.'}</p>
      <label>Cep telefonu<input name="phone" type="tel" defaultValue={data.phone ? `0${data.phone}` : ''} required /></label>
      <label>{data.phone ? 'Yeni şifre' : 'Şifre'}<input name="password" type="password" autoComplete="new-password" minLength={8} required /></label>
      {action.error && <p className="error" role="alert">{action.error}</p>}
      {saved && <p className="ok" role="status">Kaydedildi.</p>}
      <button className="btn dark">{data.phone ? 'Hesabı güncelle' : 'Hesap aç'}</button>
      {data.phone && <button type="button" className="link" onClick={() => action.run(() => api(path, 'DELETE')).then(reload)}>Hesabı kaldır</button>}
    </form>
  );
}

function Doctors() {
  const { data, reload } = useApi<Doctor[]>('/admin/doctors');
  return (
    <>
      <div className="grid wide">{data?.map((d) => <DoctorForm key={d.id} item={d} onSaved={reload} />)}<DoctorForm onSaved={reload} /></div>
      <h2 className="small">Giriş hesapları</h2>
      <div className="grid wide">{data?.map((d) => <DoctorAccount key={d.id} doctor={d} />)}</div>
    </>
  );
}

function Services() {
  const { data, reload } = useApi<Service[]>('/admin/services');
  return <div className="grid wide">{data?.map((s) => <ServiceForm key={s.id} item={s} onSaved={reload} />)}<ServiceForm onSaved={reload} /></div>;
}

function WorkingHours() {
  const clinic = useApi<Clinic>('/clinic');
  const [hours, setHours] = useState<Hours[] | null>(null);
  const [saved, setSaved] = useState(false);
  const { error, run } = useSubmit();
  const list = hours ?? clinic.data?.hours ?? [];
  const change = (day: string, patch: Partial<Hours>) => {
    setSaved(false);
    setHours(list.map((h) => (h.day === day ? { ...h, ...patch } : h)));
  };
  return (
    <div className="card stack">
      {list.map((h) => (
        <fieldset className="hour-row" key={h.day}>
          <legend>{dayLabel[h.day]}</legend>
          <label className="check"><input type="checkbox" checked={!h.isClosed} onChange={(e) =>
            change(h.day, e.target.checked ? { isClosed: false, open: '09:00', close: '18:00' } : { isClosed: true })} /> Açık</label>
          {!h.isClosed && (['open', 'close', 'breakStart', 'breakEnd'] as const).map((key) => (
            <label key={key}>{{ open: 'Açılış', close: 'Kapanış', breakStart: 'Mola başı', breakEnd: 'Mola sonu' }[key]}
              <input type="time" step={1800} value={h[key] ?? ''} onChange={(e) => change(h.day, { [key]: e.target.value || null })} />
            </label>
          ))}
        </fieldset>
      ))}
      {error && <p className="error" role="alert">{error}</p>}
      {saved && <p className="ok" role="status">Kaydedildi.</p>}
      <button className="btn dark" onClick={async () => {
        if (await run(() => api('/admin/hours', 'PUT', list))) { setSaved(true); setHours(null); clinic.reload(); }
      }}>Saatleri kaydet</button>
    </div>
  );
}

function TimeOffs() {
  const offs = useApi<TimeOff[]>('/admin/time-off');
  const doctors = useApi<Doctor[]>('/admin/doctors');
  const [message, setMessage] = useState('');
  const { error, run } = useSubmit();
  return (
    <div className="grid wide">
      <form className="card stack" onSubmit={async (e) => {
        const data = formData(e);
        const body = { ...data, doctorId: data.doctorId ? Number(data.doctorId) : null };
        setMessage('');
        await run(async () => {
          const res = await api<{ affected: number }>('/admin/time-off', 'POST', body);
          setMessage(res.affected ? `Kaydedildi. Bu aralıkta ${res.affected} randevu var; hastaları arayın.` : 'Kaydedildi.');
          offs.reload();
        });
      }}>
        <h3>İzin / kapalı saat ekle</h3>
        <label>Kim<select name="doctorId"><option value="">Tüm klinik</option>{doctors.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
        <label>Gün<input name="date" type="date" min={todayIso()} required /></label>
        <label>Başlangıç<input name="start" type="time" defaultValue="09:00" required /></label>
        <label>Bitiş<input name="end" type="time" defaultValue="18:00" required /></label>
        <label>Neden<input name="reason" /></label>
        {error && <p className="error" role="alert">{error}</p>}
        {message && <p className="ok" role="status">{message}</p>}
        <button className="btn dark">Ekle</button>
      </form>
      <div className="stack">
        {offs.data?.length === 0 && <p className="muted">Planlanmış izin yok.</p>}
        {offs.data?.map((o) => (
          <div className="card compact" key={o.id}>
            <strong>{formatDate(o.date)} · {o.start}–{o.end}</strong>
            <span className="muted">{o.doctorName}{o.reason && ` · ${o.reason}`}</span>
            <button className="link" onClick={() => run(() => api(`/admin/time-off/${o.id}`, 'DELETE')).then(offs.reload)}>Sil</button>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Hangi güne alınmış olursa olsun, onay bekleyen tüm istekler. */
function Pending({ list, error, reload }: { list?: Appointment[]; error?: string; reload: () => void }) {
  const [rejecting, setRejecting] = useState<number | null>(null);
  const action = useSubmit();

  const setStatus = async (id: number, status: Status) => {
    await action.run(() => api(`/admin/appointments/${id}/status`, 'PATCH', { status }));
    setRejecting(null);
    reload();
  };

  return (
    <div className="requests">
      {(error || action.error) && <p className="error" role="alert">{error || action.error}</p>}
      {!list && !error && <p className="muted">Yükleniyor…</p>}
      {list?.length === 0 && <p className="card">Onay bekleyen istek yok.</p>}
      {list?.map((a) => (
        <article className="request" key={a.id}>
          <div className="when"><strong>{a.start}</strong><span>{formatDate(a.date)}</span></div>
          <div className="who">
            <strong>{a.patientName}</strong>
            <span>{a.serviceName} · {a.doctorName}</span>
            <a href={`tel:+90${a.patientPhone}`}>0{a.patientPhone}</a>
            {a.note && <em>{a.note}</em>}
            {a.movedFrom && <small className="muted">{movedLabel(a.movedFrom)}</small>}
          </div>
          <div className="row">
            {rejecting === a.id ? (
              <>
                <button className="btn danger" onClick={() => setStatus(a.id, 'Cancelled')}>Evet, reddet</button>
                <button className="btn line" onClick={() => setRejecting(null)}>Vazgeç</button>
              </>
            ) : (
              <>
                <button className="btn dark" onClick={() => setStatus(a.id, 'Confirmed')}>Onayla</button>
                <button className="btn line" onClick={() => setRejecting(a.id)}>Reddet</button>
              </>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}

function ClinicInfo() {
  const { data, error } = useApi<Record<'name' | 'phone' | 'address' | 'mapUrl', string>>('/admin/clinic');
  const [saved, setSaved] = useState(false);
  const action = useSubmit();
  if (!data) return <p className="muted">{error ?? 'Yükleniyor…'}</p>;
  return (
    <form className="card stack" onChange={() => setSaved(false)} onSubmit={async (e) => {
      const body = formData(e);
      if (await action.run(() => api('/admin/clinic', 'PUT', body))) setSaved(true);
    }}>
      <label>Klinik adı<input name="name" defaultValue={data.name} required /></label>
      <label>Telefon<input name="phone" type="tel" defaultValue={data.phone} required /></label>
      <label>Adres<input name="address" defaultValue={data.address} required /></label>
      <label>Harita bağlantısı (boşsa adresten aranır)<input name="mapUrl" type="url" defaultValue={data.mapUrl} placeholder="https://maps.app.goo.gl/…" /></label>
      {action.error && <p className="error" role="alert">{action.error}</p>}
      {saved && <p className="ok" role="status">Kaydedildi. Site ve uygulama güncellendi.</p>}
      <button className="btn dark">Kaydet</button>
    </form>
  );
}

const tabs = { 'Onay bekleyenler': Pending, Takvim: Calendar, Hastalar: Patients, 'Bekleme listesi': Waitlist, 'Kontrol zamanı': Recall, 'Haftalık özet': Summary, Hekimler: Doctors, Tedaviler: Services, 'Çalışma saatleri': WorkingHours, İzinler: TimeOffs, 'Klinik bilgileri': ClinicInfo };

/** Hekim hesabının görebildiği sekmeler. */
const doctorTabs = ['Onay bekleyenler', 'Takvim'];

export default function Panel() {
  const session = useSession();
  const [tab, setTab] = useState<keyof typeof tabs>('Takvim');
  const role = session?.user.role;
  const allowed = role === 'Staff' || role === 'Doctor';
  // Sayı her sekmede görünsün diye liste burada tutulur; yeni istek gelince kendiliğinden tazelenir.
  const pending = useApi<Appointment[]>(allowed ? '/admin/appointments/pending' : null);
  if (!allowed)
    return (
      <main className="page narrow rise">
        <h1>Klinik paneli</h1>
        <p className="muted">Yalnızca klinik ve hekim hesapları girebilir.</p>
        <AuthForm />
      </main>
    );
  const names = Object.keys(tabs).filter((t) => role === 'Staff' || doctorTabs.includes(t)) as (keyof typeof tabs)[];
  const active = names.includes(tab) ? tab : 'Takvim';
  const Current = active === 'Onay bekleyenler' ? null : tabs[active];
  const count = pending.data?.length ?? 0;
  return (
    <main className="page panel rise">
      <h1>{role === 'Doctor' ? session!.user.fullName : 'Klinik paneli'}</h1>
      <div className="tabs">
        {names.map((t) => (
          <button key={t} className={t === active ? 'on' : ''} onClick={() => setTab(t)}>
            {t}{t === 'Onay bekleyenler' && count > 0 && <span className="count">{count}</span>}
          </button>
        ))}
      </div>
      {Current ? <Current /> : <Pending list={pending.data} error={pending.error} reload={pending.reload} />}
    </main>
  );
}
