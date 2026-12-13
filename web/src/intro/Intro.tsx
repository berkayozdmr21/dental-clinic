import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ToothScene } from './ToothScene';
import { ToothMark } from '../components/Tooth';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Her sahnenin görünür olduğu kaydırma aralığı: [giriş, tam, çıkışa başla, çıkış] */
const windows: [number, number, number, number][] = [
  [-1, -0.5, 0.14, 0.21],
  [0.24, 0.3, 0.47, 0.53],
  [0.57, 0.63, 0.75, 0.81],
  [0.85, 0.93, 2, 3],
];

export default function Intro() {
  const section = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scenes = useRef<(HTMLDivElement | null)[]>([]);
  const bar = useRef<HTMLDivElement>(null);
  const [still] = useState(reduced);
  const [fallback, setFallback] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const el = section.current!;
    let scene: ToothScene | null = null;
    let frame = 0, visible = true, shown = -1;
    const start = performance.now();
    let last = start;

    const progress = () => {
      if (still) return 1;
      const rect = el.getBoundingClientRect();
      return Math.min(1, Math.max(0, -rect.top / Math.max(1, rect.height - innerHeight)));
    };

    const paintText = (p: number) => {
      windows.forEach(([a, b, c, d], i) => {
        const node = scenes.current[i];
        if (!node) return;
        const alpha = still ? (i === 3 ? 1 : 0) : Math.min(1, Math.max(0, (p - a) / (b - a))) * Math.min(1, Math.max(0, (d - p) / (d - c)));
        node.style.opacity = String(alpha);
        node.style.transform = `translateY(${(1 - alpha) * 32}px)`;
        node.style.visibility = alpha < 0.02 ? 'hidden' : 'visible';
      });
      if (bar.current) bar.current.style.transform = `scaleX(${p})`;
    };

    const size = () => {
      const box = canvas.current!.parentElement!;
      scene?.resize(box.clientWidth, box.clientHeight);
    };

    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      if (!visible) return;
      const target = progress();
      // kaydırmayı yumuşat (kare hızından bağımsız)
      const ease = 1 - Math.exp(-(now - last) / 120);
      last = now;
      shown = shown < 0 || still ? target : shown + (target - shown) * ease;
      paintText(shown);
      scene?.render(shown, still ? 0 : (now - start) / 1000);
    };

    // Ağ üretimi ilk boyamayı bekletmesin diye bir sonraki karede kurulur.
    const boot = setTimeout(() => {
      try {
        scene = new ToothScene(canvas.current!);
        size();
        setReady(true);
      } catch {
        setFallback(true);
      }
    }, 30);

    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
    observer.observe(el);
    addEventListener('resize', size);
    paintText(progress());
    frame = requestAnimationFrame(loop);

    return () => {
      clearTimeout(boot);
      cancelAnimationFrame(frame);
      observer.disconnect();
      removeEventListener('resize', size);
      scene?.dispose();
    };
  }, [still]);

  const skip = () => scrollTo({ top: section.current!.offsetHeight - innerHeight, behavior: 'smooth' });
  const setScene = (i: number) => (node: HTMLDivElement | null) => void (scenes.current[i] = node);

  return (
    <section ref={section} className={still ? 'intro still' : 'intro'} aria-label="Tanıtım">
      <div className="intro-stage">
        <canvas ref={canvas} className={ready ? 'ready' : ''} aria-hidden="true" />
        {fallback && <div className="intro-fallback"><ToothMark /></div>}

        <div className="scene" ref={setScene(0)}>
          <span className="kicker">Mine Diş Kliniği</span>
          <h2>Her dişin<br />bir hikâyesi var.</h2>
          <p>Kahve, çay, zaman… İzler birikir. Aşağı kaydır, birlikte temizleyelim.</p>
        </div>
        <div className="scene" ref={setScene(1)}>
          <span className="kicker">01 — Temizlik</span>
          <h2>Lekeler gider,<br />taşlar çözülür.</h2>
          <p>Diş taşı temizliği 30 dakika sürer. Öğle arasında bile sığar.</p>
        </div>
        <div className="scene" ref={setScene(2)}>
          <span className="kicker">02 — Sağlam mine</span>
          <h2>Altı hep<br />pırıl pırıl.</h2>
          <p>Üç hekim, pazar hariç her gün. Cumartesi de açığız.</p>
        </div>
        <div className="scene hero" ref={setScene(3)}>
          <h1>Gülüşün<br />saati belli.</h1>
          <p>Boş saati gör, seç, gel. Bekleme salonunda zaman kaybetme.</p>
          <div className="row">
            <Link className="btn lime lg" to="/randevu">Boş saatleri gör</Link>
            <a className="btn ghost lg" href="#hekimler">Hekimleri tanı</a>
          </div>
        </div>

        {!still && (
          <>
            <button className="skip" onClick={skip}>Animasyonu atla ↓</button>
            <div className="intro-bar"><div ref={bar} /></div>
          </>
        )}
      </div>
    </section>
  );
}
