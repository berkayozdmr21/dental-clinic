import { useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { api, Appointment, DaySummary, Doctor, formatDate, initials, Service, Slot, useApi, useSession } from '../api';
import AuthForm from '../components/AuthForm';
import PainCard, { findExam } from '../components/PainCard';
import TimePicker from '../components/TimePicker';
import PersonPicker from '../components/PersonPicker';
import JoinWaitlist from '../components/JoinWaitlist';
import { ToothMark } from '../components/Tooth';

const steps = ['Tedavi', 'Hekim', 'Zaman', 'Onay'];

export default function Book() {
  const [params] = useSearchParams();
  const session = useSession();
  const [serviceId, setServiceId] = useState(Number(params.get('service')) || 0);
  const [doctorId, setDoctorId] = useState(Number(params.get('doctor')) || 0); // 0 = fark etmez
  const [date, setDate] = useState(params.get('date') ?? '');
  // Adres çubuğunda görünmesi gerekmeyen bilgiler (saat, şikâyet) gezinme durumunda taşınır.
  const passed = useLocation().state as { time?: string; note?: string } | null;
  const [time, setTime] = useState(passed?.time ?? '');
  // Saat ana sayfada seçildiyse doğrudan onay adımı açılır.
  const [step, setStep] = useState(params.get('service') ? (passed?.time && params.get('date') ? 3 : 2) : 0);
  const [note, setNote] = useState(passed?.note ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Appointment | null>(null);
  const [memberId, setMember] = useState<number | null>(null);

  const services = useApi<Service[]>('/services');
  const doctors = useApi<Doctor[]>('/doctors');
  const who = doctorId ? `&doctorId=${doctorId}` : '';
  const days = useApi<DaySummary[]>(serviceId ? `/availability/days?serviceId=${serviceId}&days=30${who}` : null);
  const day = useApi<{ slots: Slot[]; isClosed: boolean }>(serviceId && date ? `/availability?serviceId=${serviceId}&date=${date}${who}` : null);

  // Gün seçilmemişse ya da seçili gün dolduysa ilk boş güne geç.
  useEffect(() => {
    if (!days.data) return;
    const current = days.data.find((d) => d.date === date);
    // Kullanıcının seçtiği dolu gün korunur (bekleme listesi); kapalı ya da aralık dışı gün değişir.
    if (!current || current.isClosed) setDate(days.data.find((d) => d.freeCount > 0)?.date ?? '');
  }, [days.data]); // eslint-disable-line

  // Seçili saati başkası kaptıysa seçimi bırak.
  useEffect(() => {
    if (time && day.data && !day.data.slots.some((s) => s.time === time) && !done) {
      setTime('');
      if (step === 3) { setStep(2); setError('Seçtiğin saat az önce doldu. Başka bir saat seç.'); }
    }
  }, [day.data]); // eslint-disable-line

  const service = services.data?.find((s) => s.id === serviceId);
  const doctor = doctors.data?.find((d) => d.id === doctorId);
  const exam = findExam(services.data);

  async function confirm() {
    setBusy(true);
    setError('');
    try {
      setDone(await api<Appointment>('/appointments', 'POST', { serviceId, doctorId: doctorId || null, date, time, note, source: 'web', familyMemberId: memberId }));
    } catch (e) {
      setError((e as Error).message);
      day.reload();
    } finally {
      setBusy(false);
    }
  }

  if (done)
    return (
      <main className="page narrow rise success">
        <div className="pop"><ToothMark /></div>
        <h1>Randevun alındı.</h1>
        <p>{formatDate(done.date)}, saat <strong>{done.start}</strong> · {done.doctorName}</p>
        <p className="muted">Klinik onayladığında durum kendiliğinden güncellenir.</p>
        <Link className="btn dark lg" to="/randevularim">Randevularıma git</Link>
      </main>
    );

  const go = (n: number) => { setError(''); setStep(n); };

  return (
    <main className="page book">
      <ol className="progress" aria-label="Adımlar">
        {steps.map((s, i) => (
          <li key={s} className={i <= step ? 'on' : ''}>
            <button disabled={i >= step} onClick={() => go(i)}>{s}</button>
          </li>
        ))}
      </ol>
      {(error || services.error) && <p className="error" role="alert">{error || services.error}</p>}

      {step === 0 && (
        <section className="rise" key="s0">
          <h1>Ne için geliyorsun?</h1>
          {exam && <PainCard onPick={(picked) => { setServiceId(exam.id); setDoctorId(0); setTime(''); setNote(picked); go(2); }} />}
          <div className="grid">
            {services.data?.map((s) => (
              <button key={s.id} className={`pick ${serviceId === s.id ? 'on' : ''}`} onClick={() => { setServiceId(s.id); setTime(''); go(1); }}>
                <strong>{s.name}</strong><span>{s.description}</span><em>{s.durationMinutes} dk</em>
              </button>
            ))}
          </div>
        </section>
      )}

      {step === 1 && (
        <section className="rise" key="s1">
          <h1>Kimle görüşmek istersin?</h1>
          <div className="grid">
            <button className={`pick ${doctorId === 0 ? 'on' : ''}`} onClick={() => { setDoctorId(0); setTime(''); go(2); }}>
              <span className="avatar">✦</span><strong>Fark etmez</strong><span>En uygun hekim atanır, daha çok saat görürsün.</span>
            </button>
            {doctors.data?.map((d) => (
              <button key={d.id} className={`pick ${doctorId === d.id ? 'on' : ''}`} onClick={() => { setDoctorId(d.id); setTime(''); go(2); }}>
                <span className="avatar" style={{ background: d.color, color: '#fff' }}>{initials(d.name)}</span>
                <strong>{d.name}</strong><span>{d.specialty}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {step === 2 && (
        <section className="rise" key="s2">
          <h1>Ne zaman?</h1>
          <TimePicker days={days.data} date={date} onDate={(d) => { setDate(d); setTime(''); setError(''); }}
            slots={day.data?.slots} time={time} onTime={setTime} allowFull />
          {day.data && day.data.slots.length === 0 && !day.data.isClosed && date && (
            <JoinWaitlist key={`${date}-${serviceId}-${doctorId}`} serviceId={serviceId} doctorId={doctorId} date={date} />
          )}
          {days.data && !date && <p className="muted">Önümüzdeki 30 günde uygun saat yok. Kliniği arayın.</p>}
          <div className="sticky-action">
            <button className="btn dark lg" disabled={!time} onClick={() => go(3)}>{time ? `${time} ile devam et` : 'Bir saat seç'}</button>
          </div>
        </section>
      )}

      {step === 3 && (
        <section className="rise narrow" key="s3">
          <h1>Son bir bakış.</h1>
          <div className="ticket">
            <strong className="big">{time}</strong>
            <div>{date && formatDate(date)}</div>
            <div className="soft">{service?.name} · {service?.durationMinutes} dk · {doctor?.name ?? 'Uygun hekim'}</div>
          </div>
          {!session && <><p>Randevuyu kaydetmek için giriş yap ya da hesap oluştur.</p><AuthForm /></>}
          {session && session.user.role !== 'Patient' && <p className="card">Klinik hesabındasın. Hasta adına randevuyu <Link to="/panel">panelden</Link> ekle.</p>}
          {session?.user.role === 'Patient' && (
            <div className="card stack">
              <PersonPicker value={memberId} onChange={setMember} />
              <label>Hekime not (isteğe bağlı)<textarea value={note} maxLength={300} rows={3} onChange={(e) => setNote(e.target.value)} /></label>
              <button className="btn dark lg" disabled={busy} onClick={confirm}>{busy ? 'Kaydediliyor…' : 'Randevuyu onayla'}</button>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
