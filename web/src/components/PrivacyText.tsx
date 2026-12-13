import { useApi } from '../api';

export default function PrivacyText({ heading = true }: { heading?: boolean }) {
  const { data, error } = useApi<{ title: string; sections: { heading: string; body: string }[] }>('/privacy');
  if (!data) return <p className="muted">{error ?? 'Yükleniyor…'}</p>;
  return (
    <>
      {heading && <h1>{data.title}</h1>}
      {data.sections.map((s) => (
        <section key={s.heading}>
          <h3>{s.heading}</h3>
          <p>{s.body}</p>
        </section>
      ))}
    </>
  );
}
