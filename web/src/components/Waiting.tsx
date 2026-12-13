import { Link } from 'react-router-dom';
import { api, formatDate, useApi, Waiting } from '../api';

/** Bekleme kayıtları; yer açılınca randevu bağlantısı çıkar. */
export default function WaitingList() {
  const { data, reload } = useApi<Waiting[]>('/waitlist');
  if (!data?.length) return null;
  return (
    <section>
      <h2 className="small">Bekleme listesi</h2>
      {data.map((w) => (
        <div className={`card compact ${w.freeSlots > 0 ? 'opened' : ''}`} key={w.id}>
          <strong>{formatDate(w.date)} · {w.serviceName}</strong>
          <span className="muted">{w.doctorName}{w.familyMemberId && ` · ${w.patientName} için`}</span>
          {w.freeSlots > 0
            ? <Link className="btn dark" to={`/randevu?service=${w.serviceId}${w.doctorId ? `&doctor=${w.doctorId}` : ''}&date=${w.date}`}>Yer açıldı! Saat seç</Link>
            : <span>Henüz yer açılmadı.</span>}
          <button className="link" onClick={() => api(`/waitlist/${w.id}`, 'DELETE').then(reload)}>Listeden çık</button>
        </div>
      ))}
    </section>
  );
}
