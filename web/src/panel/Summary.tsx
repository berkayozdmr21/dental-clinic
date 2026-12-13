import { useState } from 'react';
import { addDays, formatDate, parseDate, todayIso, useApi } from '../api';

type Week = {
  from: string; to: string; total: number; pending: number; noShows: number; cancelled: number;
  doctors: { doctorId: number; name: string; bookedMinutes: number; openMinutes: number }[];
  services: { name: string; count: number }[];
};

const hours = (minutes: number) => (minutes / 60).toLocaleString('tr-TR', { maximumFractionDigits: 1 });
const short = (iso: string) => formatDate(iso, { day: 'numeric', month: 'long' });

export default function Summary() {
  // Pazar günü biten haftaya değil, başlayacak haftaya bakılır.
  const thisWeek = () => (parseDate(todayIso()).getDay() === 0 ? addDays(todayIso(), 1) : todayIso());
  const [date, setDate] = useState(thisWeek);
  const { data, error } = useApi<Week>(`/admin/summary?date=${date}`);
  const most = Math.max(1, ...(data?.services.map((s) => s.count) ?? []));

  return (
    <div className="stack">
      <div className="toolbar">
        <h2>{data ? `${short(data.from)} – ${short(data.to)}` : 'Hafta'}</h2>
        <div className="row">
          <button className="btn line" onClick={() => setDate(addDays(date, -7))} aria-label="Önceki hafta">←</button>
          <button className="btn line" onClick={() => setDate(thisWeek())}>Bu hafta</button>
          <button className="btn line" onClick={() => setDate(addDays(date, 7))} aria-label="Sonraki hafta">→</button>
        </div>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {data && (
        <>
          <dl className="tiles">
            {([['Randevu', data.total], ['Onay bekliyor', data.pending], ['Gelmedi', data.noShows], ['İptal', data.cancelled]] as const).map(([label, value]) => (
              <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
            ))}
          </dl>
          <section className="card stack">
            <h3>Hekim doluluğu</h3>
            {data.doctors.map((d) => {
              const share = d.openMinutes ? Math.min(100, Math.round((d.bookedMinutes / d.openMinutes) * 100)) : 0;
              const detail = `${hours(d.bookedMinutes)} / ${hours(d.openMinutes)} saat`;
              return (
                <div className="meter" key={d.doctorId}>
                  <span>{d.name}</span>
                  <div role="meter" aria-valuenow={share} aria-valuemin={0} aria-valuemax={100} aria-label={`${d.name} doluluk`} title={detail}>
                    <i style={{ width: `${share}%` }} />
                  </div>
                  <b>%{share}</b>
                  <small>{detail}</small>
                </div>
              );
            })}
          </section>
          <section className="card stack">
            <h3>En çok istenen tedaviler</h3>
            {data.services.length === 0 && <p className="muted">Bu hafta randevu yok.</p>}
            {data.services.map((s) => (
              <div className="meter count-bar" key={s.name}>
                <span>{s.name}</span>
                <div title={`${s.count} randevu`}><i style={{ width: `${(s.count / most) * 100}%` }} /></div>
                <b>{s.count}</b>
              </div>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
