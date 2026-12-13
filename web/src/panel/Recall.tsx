import { useState } from 'react';
import { api, formatDate, useApi } from '../api';

type Due = { phone: string; name: string; lastVisit: string; lastService: string; calledOn: string | null };

const day = (iso: string) => formatDate(iso, { day: 'numeric', month: 'long', year: 'numeric' });

export default function Recall() {
  const { data, error, reload } = useApi<Due[]>('/admin/recall');
  const [failure, setFailure] = useState('');

  async function called(phone: string) {
    try {
      await api(`/admin/recall/${phone}/called`, 'POST');
      reload();
    } catch (e) {
      setFailure((e as Error).message);
    }
  }

  return (
    <div className="requests">
      <p className="muted">6 aydır gelmeyen ve önünde randevusu olmayan hastalar. En uzun süredir gelmeyen üstte.</p>
      {(error || failure) && <p className="error" role="alert">{error || failure}</p>}
      {data?.length === 0 && <p className="card">Şu an kontrol zamanı gelen hasta yok.</p>}
      {data?.map((p) => (
        <article className="request" key={p.phone + p.name}>
          <div className="who">
            <strong>{p.name}</strong>
            <span>Son ziyaret: {day(p.lastVisit)} · {p.lastService}</span>
            <a href={`tel:+90${p.phone}`}>0{p.phone}</a>
            {p.calledOn && <small className="muted">{day(p.calledOn)} günü arandı</small>}
          </div>
          <button className="btn line" onClick={() => called(p.phone)}>Arandı olarak işaretle</button>
        </article>
      ))}
    </div>
  );
}
