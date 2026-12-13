import { api, FamilyMember, useApi } from '../api';

export default function FamilyList() {
  const { data, reload } = useApi<FamilyMember[]>('/family');
  if (!data?.length) return null;
  return (
    <section>
      <h2 className="small">Aile üyeleri</h2>
      {data.map((m) => (
        <div className="card compact member" key={m.id}>
          <strong>{m.fullName}</strong>
          <button className="link" onClick={() => api(`/family/${m.id}`, 'DELETE').then(reload)}>Kaldır</button>
        </div>
      ))}
    </section>
  );
}
