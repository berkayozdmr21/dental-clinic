import { FormEvent, useState } from 'react';
import { api, Clinic, setSession, telHref, useApi, User } from '../api';
import PrivacyText from './PrivacyText';

export default function AuthForm({ onDone }: { onDone?: (user: User) => void }) {
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const clinic = useApi<Clinic>(mode === 'reset' ? '/clinic' : null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = Object.fromEntries(new FormData(e.currentTarget));
    const data = { ...form, consent: form.consent === 'on' };
    setBusy(true);
    setError('');
    try {
      const session = await api<{ token: string; user: User }>(`/auth/${mode}`, 'POST', data);
      setSession(session);
      onDone?.(session.user);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card stack auth" onSubmit={submit}>
      <div className="tabs">
        <button type="button" className={mode === 'login' ? 'on' : ''} onClick={() => setMode('login')}>Giriş yap</button>
        <button type="button" className={mode === 'register' ? 'on' : ''} onClick={() => setMode('register')}>Kayıt ol</button>
      </div>
      {mode === 'reset' && (
        <p className="muted">
          Kliniği ara{clinic.data?.phone && <> (<a href={telHref(clinic.data.phone)}>{clinic.data.phone}</a>)</>}; sana 6 haneli bir kod verecekler.
        </p>
      )}
      {mode === 'register' && <label>Ad soyad<input name="fullName" autoComplete="name" required minLength={3} /></label>}
      <label>Cep telefonu<input name="phone" type="tel" autoComplete="tel" placeholder="05XX XXX XX XX" required /></label>
      {mode === 'reset' && <label>Klinikten aldığın kod<input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required /></label>}
      <label>{mode === 'reset' ? 'Yeni şifre' : 'Şifre'}<input key={mode} name="password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={mode === 'login' ? 1 : 8} /></label>
      {mode === 'register' && (
        <>
          {/* Metin formun içinde açılır: sayfadan ayrılınca seçilen saat kaybolmasın. */}
          <details className="privacy"><summary>KVKK aydınlatma metnini oku</summary><PrivacyText heading={false} /></details>
          <label className="check consent"><input name="consent" type="checkbox" required /> Metni okudum; sağlık bilgim dahil verilerimin randevu için işlenmesini onaylıyorum.</label>
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn dark lg" disabled={busy}>{{ login: 'Giriş yap', register: 'Hesap oluştur', reset: 'Şifreyi yenile' }[mode]}</button>
      {mode !== 'register' && (
        <button type="button" className="link" onClick={() => { setMode(mode === 'reset' ? 'login' : 'reset'); setError(''); }}>
          {mode === 'reset' ? 'Girişe dön' : 'Şifremi unuttum'}
        </button>
      )}
    </form>
  );
}
