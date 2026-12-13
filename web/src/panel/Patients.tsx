import { useEffect, useState } from 'react';
import { api, Appointment, formatDate, movedLabel, statusLabel, useApi } from '../api';
import Plans from './Plans';

type Summary = { phone: string; name: string; visits: number; noShows: number; lastDate: string | null; hasAccount: boolean };
type Detail = { phone: string; name: string; hasAccount: boolean; note: string; appointments: Appointment[] };

const day = (iso: string) => formatDate(iso, { day: 'numeric', month: 'long', year: 'numeric' });

function Card({ phone, onBack }: { phone: string; onBack: () => void }) {
  const { data, error } = useApi<Detail>(`/admin/patients/${phone}`);
  const [note, setNote] = useState<string | null>(null); // null: henüz düzenlenmedi
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const [code, setCode] = useState<{ code: string; minutes: number } | null>(null);

  async function save() {
    setFailure('');
    try {
      await api(`/admin/patients/${phone}/note`, 'PUT', { note });
      setMessage('Not kaydedildi.');
    } catch (e) {
      setFailure((e as Error).message);
    }
  }

  async function createCode() {
    setFailure('');
    try {
      setCode(await api(`/admin/patients/${phone}/reset-code`, 'POST'));
    } catch (e) {
      setFailure((e as Error).message);
    }
  }

  const missed = data?.appointments.filter((a) => a.status === 'NoShow').length ?? 0;

  return (
    <div className="stack">
      <button className="link back" onClick={onBack}>← Hasta listesi</button>
      {(error || failure) && <p className="error" role="alert">{error || failure}</p>}
      {data && (
        <>
          <div className="card stack">
            <h2>{data.name}</h2>
            <p className="muted">
              <a href={`tel:+90${data.phone}`}>0{data.phone}</a> · {data.appointments.length} randevu
              {missed > 0 && <b className="warn"> · {missed} kez gelmedi</b>}
              {!data.hasAccount && ' · hesabı yok'}
            </p>
            <label>Klinik notu (yalnızca klinik görür)
              <textarea rows={3} maxLength={1000} value={note ?? data.note} onChange={(e) => { setNote(e.target.value); setMessage(''); }} />
            </label>
            {message && <p className="ok" role="status">{message}</p>}
            <div className="row">
              <button className="btn dark" disabled={note === null} onClick={save}>Notu kaydet</button>
              {data.hasAccount && <button className="btn line" onClick={createCode}>Şifre sıfırlama kodu üret</button>}
            </div>
            {code && (
              <p className="ok" role="status">
                Kod: <strong className="code">{code.code}</strong> · {code.minutes} dakika geçerli. Arayanın hasta olduğundan emin olmadan kodu söyleme.
              </p>
            )}
          </div>
          {[...new Set(data.appointments.map((a) => a.patientName))].map((person) => <Plans key={person} phone={data.phone} name={person} />)}
          {data.appointments.map((a) => (
            <div className="card compact" key={a.id}>
              <strong>{day(a.date)} · {a.start} · {a.serviceName}</strong>
              {a.patientName !== data.name && <span>{a.patientName} (aile üyesi)</span>}
              <span className="muted">{a.doctorName} · <b className={a.status === 'NoShow' ? 'warn' : ''}>{statusLabel[a.status]}</b></span>
              {a.note && <span>{a.note}</span>}
              {a.movedFrom && <small className="muted">{movedLabel(a.movedFrom)}</small>}
            </div>
          ))}
        </>
      )}
    </div>
  );
}

export default function Patients() {
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [phone, setPhone] = useState<string | null>(null);
  // Her tuşta istek atmamak için kısa bekleme.
  useEffect(() => { const t = setTimeout(() => setQuery(text), 250); return () => clearTimeout(t); }, [text]);
  const { data, error } = useApi<Summary[]>(`/admin/patients?q=${encodeURIComponent(query)}`);

  if (phone) return <Card phone={phone} onBack={() => setPhone(null)} />;

  return (
    <div className="stack">
      <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="İsim ya da telefon ara" aria-label="Hasta ara" />
      {error && <p className="error" role="alert">{error}</p>}
      {data?.length === 0 && <p className="muted">Eşleşen hasta yok.</p>}
      <div>
        {data?.map((p) => (
          <button className="patient" key={p.phone} onClick={() => setPhone(p.phone)}>
            <span><strong>{p.name}</strong><small>0{p.phone}</small></span>
            <span className="muted">
              {p.visits} randevu{p.lastDate && ` · son: ${day(p.lastDate)}`}
              {p.noShows > 0 && <b className="warn"> · {p.noShows} kez gelmedi</b>}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
