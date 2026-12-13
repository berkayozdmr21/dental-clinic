import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Clinic, dayLabel, Doctor, initials, Service, telHref, useApi } from '../api';
import PainCard, { findExam } from '../components/PainCard';
import QuickBook from '../components/QuickBook';
import { TOOTH_PATH } from '../components/Tooth';
import Intro from '../intro/Intro';

/** Öğe ekrana girince "in" sınıfı alır. */
function Reveal({ children, className = '', delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current!;
    const observer = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { node.classList.add('in'); observer.disconnect(); }
    }, { threshold: 0.15 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return <div ref={ref} className={`reveal ${className}`} style={{ transitionDelay: `${delay}ms` }}>{children}</div>;
}

const journey = [
  ['Tedaviyi seç', 'Muayeneden kanal tedavisine; süresi baştan belli.'],
  ['Hekimini seç', 'İstersen "fark etmez" de, daha çok saat açılsın.'],
  ['Saatini kap', 'Yalnızca gerçekten boş olan saatleri görürsün.'],
  ['Gülümse', 'Klinik onaylar, telefonunda da aynı anda görünür.'],
];

/** Kaydırdıkça diş kavisi tek tek parlar. */
function Arch() {
  const ref = useRef<HTMLElement>(null);
  const [lit, setLit] = useState(0);
  useEffect(() => {
    const update = () => {
      const r = ref.current!.getBoundingClientRect();
      const p = (innerHeight * 0.85 - r.top) / (r.height * 0.85);
      setLit(Math.round(Math.min(1, Math.max(0, p)) * 12));
    };
    update();
    addEventListener('scroll', update, { passive: true });
    addEventListener('resize', update);
    return () => { removeEventListener('scroll', update); removeEventListener('resize', update); };
  }, []);
  const active = Math.ceil(lit / 3);
  return (
    <section ref={ref} className="arch-section">
      <h2>Dört adımda randevu.</h2>
      <div className="arch-layout">
        <svg viewBox="0 0 420 420" className="arch" aria-hidden="true">
          {Array.from({ length: 12 }, (_, i) => {
            const angle = Math.PI * (1.08 - (i / 11) * 1.16);
            const x = 210 + Math.cos(angle) * 165, y = 260 - Math.sin(angle) * 205;
            const turn = 90 - (angle * 180) / Math.PI;
            return (
              <g key={i} transform={`translate(${x} ${y}) rotate(${turn}) scale(.27) translate(-100 -120)`}>
                <path d={TOOTH_PATH} className={i < lit ? 'lit' : ''} />
              </g>
            );
          })}
          <text x="210" y="250" textAnchor="middle">{active || 1}</text>
        </svg>
        <ol>
          {journey.map(([title, body], i) => (
            <li key={title} className={i < active ? 'on' : ''}><strong>{title}</strong><span>{body}</span></li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function openState(clinic: Clinic) {
  const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Istanbul' }));
  const name = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][now.getDay()];
  const h = clinic.hours.find((d) => d.day === name);
  const hm = now.toTimeString().slice(0, 5);
  return !!h && !h.isClosed && hm >= h.open && hm < h.close;
}

export default function Home() {
  const clinic = useApi<Clinic>('/clinic');
  const services = useApi<Service[]>('/services');
  const doctors = useApi<Doctor[]>('/doctors');
  const navigate = useNavigate();
  const exam = findExam(services.data);

  return (
    <>
      <Intro />
      <main className="home">
        <QuickBook />
        {(services.error || clinic.error) && <p className="error" role="alert">{services.error || clinic.error}</p>}

        <section className="block">
          <Reveal><h2>Ne için geliyorsun?</h2></Reveal>
          {exam && <Reveal><PainCard onPick={(note) => navigate(`/randevu?service=${exam.id}`, { state: { note } })} /></Reveal>}
          <div className="grid">
            {services.data?.map((s, i) => (
              <Reveal key={s.id} delay={i * 70}>
                <Link className={`service tone${i % 4}`} to={`/randevu?service=${s.id}`}>
                  <strong>{s.name}</strong><span>{s.description}</span><em>{s.durationMinutes} dk →</em>
                </Link>
              </Reveal>
            ))}
          </div>
        </section>

        <Arch />

        <section className="block" id="hekimler">
          <Reveal><h2>{doctors.data?.length === 3 ? 'Üç hekim, tek takvim.' : 'Hekimlerimiz.'}</h2></Reveal>
          <div className="grid wide">
            {doctors.data?.map((d, i) => (
              <Reveal key={d.id} delay={i * 110}>
                <article className="doctor">
                  <div className="portrait" style={{ '--c': d.color } as React.CSSProperties}><span>{initials(d.name)}</span></div>
                  <div className="info">
                    <h3>{d.name}</h3>
                    <em>{d.specialty}</em>
                    <p>{d.bio}</p>
                    <Link className="btn dark" to={`/randevu?doctor=${d.id}`}>Randevu al</Link>
                  </div>
                </article>
              </Reveal>
            ))}
          </div>
        </section>

        {clinic.data && (
          <Reveal>
            <section className="hours">
              <div>
                <h2>Ne zaman açığız?</h2>
                <p className={openState(clinic.data) ? 'live on' : 'live'}>{openState(clinic.data) ? 'Şu an açığız' : 'Şu an kapalıyız'}</p>
              </div>
              <dl>
                {clinic.data.hours.map((h) => (
                  <div key={h.day} className={h.isClosed ? 'closed' : ''}>
                    <dt>{dayLabel[h.day]}</dt><dd>{h.isClosed ? 'Kapalı' : `${h.open} – ${h.close}`}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </Reveal>
        )}
        {clinic.data && (
          <Reveal>
            <section className="contact">
              <div>
                <h2>Bize ulaş.</h2>
                <p>{clinic.data.address}</p>
              </div>
              <div className="row">
                <a className="btn dark lg" href={telHref(clinic.data.phone)}>{clinic.data.phone}</a>
                {clinic.data.mapUrl && <a className="btn line lg" href={clinic.data.mapUrl} target="_blank" rel="noreferrer">Yol tarifi</a>}
              </div>
            </section>
          </Reveal>
        )}
        <footer>{clinic.data?.name} · {clinic.data?.phone} · {clinic.data?.address} · <Link to="/kvkk">KVKK</Link></footer>
      </main>
    </>
  );
}
