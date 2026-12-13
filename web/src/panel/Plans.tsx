import { useState } from 'react';
import { api, Plan, useApi } from '../api';
import PlanCard from '../components/PlanCard';

/** Bir kişinin tedavi planları; hem hasta kartında hem takvimdeki randevuda kullanılır. */
export default function Plans({ phone, name }: { phone: string; name: string }) {
  const { data, error, reload } = useApi<Plan[]>(`/admin/plans?phone=${phone}&name=${encodeURIComponent(name)}`);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [steps, setSteps] = useState('');
  const [failure, setFailure] = useState('');

  async function run(action: Promise<unknown>) {
    setFailure('');
    try { await action; reload(); return true; }
    catch (e) { setFailure((e as Error).message); return false; }
  }

  return (
    <div className="stack">
      {(error || failure) && <p className="error" role="alert">{error || failure}</p>}
      {data?.map((p) => (
        <PlanCard key={p.id} plan={p} onToggle={(i, done) => run(api(`/admin/plans/${p.id}/steps/${i}`, 'PATCH', { done }))}>
          <button type="button" className="link" onClick={() => run(api(`/admin/plans/${p.id}`, 'DELETE'))}>Planı sil</button>
        </PlanCard>
      ))}
      {adding ? (
        <form className="card stack" onSubmit={async (e) => {
          e.preventDefault();
          if (await run(api('/admin/plans', 'POST', { phone, name, title, steps: steps.split('\n') }))) {
            setAdding(false); setTitle(''); setSteps('');
          }
        }}>
          <label>Plan adı<input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Kanal tedavisi – 46 numara" required /></label>
          <label>Adımlar (her satır bir seans)<textarea rows={4} value={steps} onChange={(e) => setSteps(e.target.value)} required /></label>
          <div className="row"><button className="btn dark">Planı kaydet</button><button type="button" className="link" onClick={() => setAdding(false)}>Vazgeç</button></div>
        </form>
      ) : <button type="button" className="btn line" onClick={() => setAdding(true)}>+ Tedavi planı ({name})</button>}
    </div>
  );
}
