import { useState } from 'react';
import { api, useSession } from '../api';
import AuthForm from './AuthForm';
import PersonPicker from './PersonPicker';

export default function JoinWaitlist({ serviceId, doctorId, date }: { serviceId: number; doctorId: number; date: string }) {
  const session = useSession();
  const [memberId, setMember] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function join() {
    setError('');
    try {
      await api('/waitlist', 'POST', { serviceId, doctorId: doctorId || null, date, familyMemberId: memberId });
      setMessage('Listeye alındın. Yer açılırsa Randevularım sayfasında görürsün.');
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="card stack waitlist">
      <p><strong>Bu gün dolu.</strong> Yer açılırsa haber verelim mi?</p>
      {message ? <p className="ok" role="status">{message}</p> : !session ? <><p className="muted">Listeye girmek için giriş yap.</p><AuthForm /></> : session.user.role === 'Patient' && (
        <>
          <PersonPicker value={memberId} onChange={setMember} />
          <button className="btn dark" onClick={join}>Bekleme listesine ekle</button>
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}
