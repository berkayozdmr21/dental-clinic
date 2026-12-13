import { useState } from 'react';
import { api, Appointment, DaySummary, formatDate, Slot, useApi } from '../api';
import TimePicker from './TimePicker';

export default function Reschedule({ appointment: a, onClose, onSaved }: {
  appointment: Appointment; onClose: () => void; onSaved: () => void;
}) {
  const [anyDoctor, setAnyDoctor] = useState(false);
  const [picked, setPicked] = useState('');
  const [chosen, setChosen] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const days = useApi<DaySummary[]>(`/appointments/${a.id}/days?anyDoctor=${anyDoctor}`);
  const date = days.data?.find((d) => d.date === picked && d.freeCount > 0)?.date
    ?? days.data?.find((d) => d.freeCount > 0)?.date ?? '';
  const day = useApi<{ slots: Slot[] }>(date ? `/appointments/${a.id}/slots?date=${date}&anyDoctor=${anyDoctor}` : null);
  const time = day.data?.slots.some((s) => s.time === chosen) ? chosen : '';

  async function save() {
    setBusy(true);
    setError('');
    try {
      await api(`/appointments/${a.id}/reschedule`, 'POST', { date, time, anyDoctor });
      onSaved();
    } catch (e) {
      setError((e as Error).message);
      day.reload();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card reschedule rise" aria-label="Saati değiştir">
      <h3>Yeni saat seç</h3>
      <label className="check">
        <input type="checkbox" checked={anyDoctor} onChange={(e) => { setAnyDoctor(e.target.checked); setChosen(''); }} />
        Diğer hekimlerin saatlerini de göster
      </label>
      <TimePicker days={days.data} date={date} onDate={(d) => { setPicked(d); setChosen(''); }} slots={day.data?.slots} time={time} onTime={setChosen} />
      {(error || days.error) && <p className="error" role="alert">{error || days.error}</p>}
      <p className="muted">Yeni saat kliniğin onayına düşer.</p>
      <div className="row">
        <button className="btn dark" disabled={!time || busy} onClick={save}>
          {time ? `${formatDate(date, { day: 'numeric', month: 'long' })} ${time} olsun` : 'Bir saat seç'}
        </button>
        <button className="btn line" onClick={onClose}>Vazgeç</button>
      </div>
    </section>
  );
}
