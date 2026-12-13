import { useState } from 'react';
import { Link } from 'react-router-dom';
import { addDays, api, Appointment, Clinic, formatDate, statusLabel, todayIso, useApi, useSession } from '../api';
import { addToCalendar } from '../calendar';
import AuthForm from '../components/AuthForm';
import Reschedule from '../components/Reschedule';
import FamilyList from '../components/FamilyList';
import WaitingList from '../components/Waiting';
import MyPlans from '../components/MyPlans';

export default function Mine() {
  const session = useSession();
  const { data, error, reload } = useApi<Appointment[]>(session ? '/appointments/mine' : null);
  const [asking, setAsking] = useState<number | null>(null);
  const clinic = useApi<Clinic>('/clinic');
  const [moving, setMoving] = useState<number | null>(null);
  const [failure, setFailure] = useState('');

  if (!session)
    return (
      <main className="page narrow rise">
        <h1>Randevularım</h1>
        <AuthForm />
      </main>
    );

  const today = todayIso();
  const soon = (date: string) => (date === today ? 'Bugün' : date === addDays(today, 1) ? 'Yarın' : null);
  const open = (a: Appointment) => a.date >= today && (a.status === 'Pending' || a.status === 'Confirmed');
  const upcoming = (data ?? []).filter(open).reverse();
  const past = (data ?? []).filter((a) => !open(a));

  async function attend(id: number) {
    setFailure('');
    try {
      await api(`/appointments/${id}/attend`, 'POST');
      reload();
    } catch (e) {
      setFailure((e as Error).message);
    }
  }

  async function cancel(id: number) {
    setFailure('');
    try {
      await api(`/appointments/${id}/cancel`, 'POST');
      reload();
    } catch (e) {
      setFailure((e as Error).message);
    }
    setAsking(null);
  }

  return (
    <main className="page narrow rise">
      <h1>Randevularım</h1>
      {(error || failure) && <p className="error" role="alert">{error || failure}</p>}
      <WaitingList />
      <MyPlans />
      {!data && !error && <p className="muted">Yükleniyor…</p>}
      {data && upcoming.length === 0 && (
        <div className="card stack"><p>Yaklaşan randevun yok.</p><Link className="btn dark" to="/randevu">Randevu al</Link></div>
      )}
      {upcoming.map((a) => (
        <div key={a.id}>
          <article className="ticket">
            <span className={`badge ${a.status}`}>{statusLabel[a.status]}</span>
            {soon(a.date) && <b className="soon">{soon(a.date)} randevun var</b>}
            <strong className="big">{a.start}</strong>
            <div>{formatDate(a.date)} · {a.serviceName}</div>
            <div className="soft">{a.doctorName}{a.forName && ` · ${a.forName} için`}</div>
            <button className="btn ghost" onClick={() => addToCalendar(a, clinic.data)}>Takvime ekle</button>
            {a.canAttend && <button className="btn lime" onClick={() => attend(a.id)}>Geliyorum</button>}
            {a.attending && <b className="soon">✓ Geleceğini bildirdin</b>}
            {a.canCancel && (asking === a.id
              ? <div className="row">
                  <button className="btn lime" onClick={() => cancel(a.id)}>Evet, iptal et</button>
                  <button className="btn ghost" onClick={() => setAsking(null)}>Vazgeç</button>
                </div>
              : <div className="row">
                  <button className="btn lime" onClick={() => setMoving(a.id)}>Saati değiştir</button>
                  <button className="btn ghost" onClick={() => { setAsking(a.id); setMoving(null); }}>Randevuyu iptal et</button>
                </div>)}
          </article>
          {moving === a.id && a.canCancel && <Reschedule appointment={a} onClose={() => setMoving(null)} onSaved={() => { setMoving(null); reload(); }} />}
        </div>
      ))}
      {past.length > 0 && <h2 className="small">Geçmiş</h2>}
      {past.map((a) => (
        <div className="card compact" key={a.id}>
          <strong>{formatDate(a.date, { day: 'numeric', month: 'long' })} · {a.serviceName}</strong>
          <span className="muted">{a.doctorName} · {statusLabel[a.status]}{a.forName && ` · ${a.forName}`}</span>
          {a.careTips && (
            <details className="care" open={a.date >= addDays(today, -3)}>
              <summary>Bakım önerileri</summary>
              <ul>{a.careTips.split('\n').map((tip) => <li key={tip}>{tip}</li>)}</ul>
              <small className="muted">Genel bilgilendirmedir; hekiminin söyledikleri önceliklidir.</small>
            </details>
          )}
        </div>
      ))}
      <FamilyList />
    </main>
  );
}
