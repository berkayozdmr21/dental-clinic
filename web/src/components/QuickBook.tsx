import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DaySummary, Doctor, formatDate, initials, parseDate, Service, Slot, toIso, useApi } from '../api';

/* Tarayıcının kendi seçicileri yerine siteye özel tedavi → hekim → gün → saat çubuğu. */

type Key = 'service' | 'doctor' | 'date' | 'time';

function Field({ id, label, value, open, onToggle, children }: {
  id: Key; label: string; value: string; open: Key | null; onToggle: (k: Key | null) => void; children: React.ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const isOpen = open === id;

  // Açılınca seçili seçeneğe odaklan ve panel ekrana sığmıyorsa kaydır.
  useEffect(() => {
    if (!isOpen) return;
    const node = panel.current!;
    node.querySelector<HTMLButtonElement>('[aria-pressed="true"]:not(:disabled), .option:not(:disabled)')?.focus({ preventScroll: true });
    node.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [isOpen]);

  return (
    <div className={`field f-${id}`} onKeyDown={(e) => {
      if (e.key === 'Escape' && isOpen) { onToggle(null); trigger.current?.focus(); }
    }}>
      <button ref={trigger} type="button" className="trigger" aria-expanded={isOpen} aria-haspopup="dialog" onClick={() => onToggle(isOpen ? null : id)}>
        <small>{label}</small>
        <strong>{value}</strong>
        <svg viewBox="0 0 12 8" aria-hidden="true"><path d="M1 1.5 6 6.5 11 1.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
      </button>
      {isOpen && (
        <>
          <div className="shade" onClick={() => onToggle(null)} />
          <div className="popover" ref={panel} role="dialog" aria-label={label}>{children}</div>
        </>
      )}
    </div>
  );
}

function Calendar({ days, value, onPick }: { days: DaySummary[]; value: string; onPick: (date: string) => void }) {
  const [month, setMonth] = useState((value || days[0].date).slice(0, 7));
  const byDate = new Map(days.map((d) => [d.date, d]));
  const first = parseDate(`${month}-01`);
  const length = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const blanks = (first.getDay() + 6) % 7; // hafta pazartesi başlar
  const shift = (n: number) => setMonth(toIso(new Date(first.getFullYear(), first.getMonth() + n, 1, 12)).slice(0, 7));

  return (
    <div className="calendar-pick">
      <header>
        <button type="button" disabled={month <= days[0].date.slice(0, 7)} onClick={() => shift(-1)} aria-label="Önceki ay">←</button>
        <b>{formatDate(`${month}-01`, { month: 'long', year: 'numeric' })}</b>
        <button type="button" disabled={month >= days[days.length - 1].date.slice(0, 7)} onClick={() => shift(1)} aria-label="Sonraki ay">→</button>
      </header>
      <div className="month">
        {['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'].map((d) => <i key={d}>{d}</i>)}
        {Array.from({ length: blanks }, (_, i) => <span key={`b${i}`} />)}
        {Array.from({ length }, (_, i) => {
          const date = `${month}-${String(i + 1).padStart(2, '0')}`;
          const info = byDate.get(date);
          const free = info?.freeCount ?? 0;
          return (
            <button key={date} type="button" disabled={!free} aria-pressed={value === date}
              className={`option ${free > 0 && free <= 4 ? 'few' : ''}`}
              aria-label={`${formatDate(date)}${free ? `, ${free} boş saat` : info?.isClosed ? ', kapalı' : ', uygun saat yok'}`}
              onClick={() => onPick(date)}>
              {i + 1}
            </button>
          );
        })}
      </div>
      <p className="legend">Soluk günler kapalı ya da dolu. <em>●</em> az yer kaldı.</p>
    </div>
  );
}

export default function QuickBook() {
  const navigate = useNavigate();
  const [open, setOpen] = useState<Key | null>(null);
  const [pickedService, setService] = useState(0);
  const [doctorId, setDoctor] = useState(0); // 0 = fark etmez
  const [pickedDate, setDate] = useState('');
  const [pickedTime, setTime] = useState('');

  const services = useApi<Service[]>('/services');
  const doctors = useApi<Doctor[]>('/doctors');
  const service = services.data?.find((s) => s.id === pickedService) ?? services.data?.[0];
  const doctor = doctors.data?.find((d) => d.id === doctorId);
  const who = doctorId ? `&doctorId=${doctorId}` : '';
  const days = useApi<DaySummary[]>(service ? `/availability/days?serviceId=${service.id}&days=61${who}` : null);
  // Seçili gün yoksa ya da dolduysa en yakın boş gün gösterilir.
  const date = days.data?.find((d) => d.date === pickedDate && d.freeCount > 0)?.date
    ?? days.data?.find((d) => d.freeCount > 0)?.date ?? '';
  const slots = useApi<{ slots: Slot[] }>(service && date ? `/availability?serviceId=${service.id}&date=${date}${who}` : null);
  const time = slots.data?.slots.some((s) => s.time === pickedTime) ? pickedTime : '';

  const choose = (apply: () => void, next: Key | null) => {
    apply();
    setOpen(next);
    if (!next) requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('.quick .go')?.focus({ preventScroll: true }));
  };

  const go = () => {
    if (!service) return;
    if (!time) return setOpen(date ? 'time' : 'date');
    navigate(`/randevu?service=${service.id}${doctorId ? `&doctor=${doctorId}` : ''}&date=${date}`, { state: { time } });
  };

  const morning = slots.data?.slots.filter((s) => s.time < '12:00') ?? [];
  const afternoon = slots.data?.slots.filter((s) => s.time >= '12:00') ?? [];

  return (
    <div className="quick">
      <Field id="service" label="Tedavi" value={service?.name ?? '…'} open={open} onToggle={setOpen}>
        {services.data?.map((s) => (
          <button key={s.id} type="button" className="option row-option" aria-pressed={s.id === service?.id}
            onClick={() => choose(() => { setService(s.id); setTime(''); }, 'doctor')}>
            <span><b>{s.name}</b><small>{s.description}</small></span>
            <em>{s.durationMinutes} dk</em>
          </button>
        ))}
      </Field>

      <Field id="doctor" label="Hekim" value={doctor?.name ?? 'Fark etmez'} open={open} onToggle={setOpen}>
        <button type="button" className="option row-option" aria-pressed={!doctor}
          onClick={() => choose(() => { setDoctor(0); setTime(''); }, 'date')}>
          <i className="avatar">✦</i><span><b>Fark etmez</b><small>Daha çok boş saat görürsün</small></span>
        </button>
        {doctors.data?.map((d) => (
          <button key={d.id} type="button" className="option row-option" aria-pressed={d.id === doctorId}
            onClick={() => choose(() => { setDoctor(d.id); setTime(''); }, 'date')}>
            <i className="avatar" style={{ background: d.color, color: '#fff' }}>{initials(d.name)}</i>
            <span><b>{d.name}</b><small>{d.specialty}</small></span>
          </button>
        ))}
      </Field>

      <Field id="date" label="Gün" value={date ? formatDate(date, { day: 'numeric', month: 'long', weekday: 'short' }) : 'Uygun gün yok'} open={open} onToggle={setOpen}>
        {days.data ? <Calendar days={days.data} value={date} onPick={(d) => choose(() => { setDate(d); setTime(''); }, 'time')} /> : <p className="muted">Yükleniyor…</p>}
      </Field>

      <Field id="time" label="Saat" value={time || 'Saat seç'} open={open} onToggle={setOpen}>
        {!slots.data && <p className="muted">Yükleniyor…</p>}
        {[['Öğleden önce', morning], ['Öğleden sonra', afternoon]].map(([title, list]) =>
          (list as Slot[]).length > 0 && (
            <div key={title as string}>
              <p className="group">{title as string}</p>
              <div className="times">
                {(list as Slot[]).map((s) => (
                  <button key={s.time} type="button" className="option" aria-pressed={s.time === time} onClick={() => choose(() => setTime(s.time), null)}>{s.time}</button>
                ))}
              </div>
            </div>
          ))}
      </Field>

      <button type="button" className="btn dark go" onClick={go} disabled={!service}>{time ? 'Devam et →' : 'Saat bul'}</button>
      {(services.error || days.error) && <p className="error" role="alert">{services.error || days.error}</p>}
    </div>
  );
}
