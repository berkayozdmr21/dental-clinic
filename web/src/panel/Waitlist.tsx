import { formatDate, useApi, Waiting } from '../api';

export default function Waitlist() {
  const { data, error } = useApi<Waiting[]>('/admin/waitlist');
  return (
    <div className="requests">
      <p className="muted">Dolu bir gün için haber bekleyen hastalar. Yer açılan kayıtları arayabilirsin.</p>
      {error && <p className="error" role="alert">{error}</p>}
      {data?.length === 0 && <p className="card">Bekleme listesi boş.</p>}
      {data?.map((w) => (
        <article className={`request ${w.freeSlots > 0 ? 'opened' : ''}`} key={w.id}>
          <div className="who">
            <strong>{w.patientName}</strong>
            <span>{formatDate(w.date)} · {w.serviceName} · {w.doctorName}</span>
            <a href={`tel:+90${w.patientPhone}`}>0{w.patientPhone}</a>
          </div>
          <strong>{w.freeSlots > 0 ? `${w.freeSlots} saat açıldı` : 'Hâlâ dolu'}</strong>
        </article>
      ))}
    </div>
  );
}
