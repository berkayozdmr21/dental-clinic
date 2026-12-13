import { useState } from 'react';
import { api, FamilyMember, useApi } from '../api';

/** Randevu kimin için: hesap sahibi (null) ya da bir aile üyesi. */
export default function PersonPicker({ value, onChange }: { value: number | null; onChange: (id: number | null) => void }) {
  const family = useApi<FamilyMember[]>('/family');
  const [name, setName] = useState<string | null>(null); // null: ekleme kutusu kapalı
  const [error, setError] = useState('');

  async function add() {
    setError('');
    try {
      const member = await api<FamilyMember>('/family', 'POST', { fullName: name });
      setName(null);
      family.reload();
      onChange(member.id);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <fieldset className="people">
      <legend>Kimin için?</legend>
      <button type="button" aria-pressed={value === null} onClick={() => onChange(null)}>Kendim</button>
      {family.data?.map((m) => (
        <button type="button" key={m.id} aria-pressed={value === m.id} onClick={() => onChange(m.id)}>{m.fullName}</button>
      ))}
      {name === null
        ? <button type="button" className="add" onClick={() => setName('')}>+ Aile üyesi</button>
        : (
          <div className="row">
            <input autoFocus value={name} placeholder="Ad soyad" aria-label="Aile üyesinin adı soyadı" onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
            <button type="button" className="btn dark" onClick={add}>Ekle</button>
            <button type="button" className="link" onClick={() => { setName(null); setError(''); }}>Vazgeç</button>
          </div>
        )}
      {error && <p className="error" role="alert">{error}</p>}
    </fieldset>
  );
}
