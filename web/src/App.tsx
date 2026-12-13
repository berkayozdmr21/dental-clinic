import { lazy, Suspense, useEffect } from 'react';
import { Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { setSession, useSession } from './api';
import PrivacyText from './components/PrivacyText';
import Book from './pages/Book';
import Login from './pages/Login';
import Mine from './pages/Mine';

// Three.js ve panel yalnızca gerektiğinde indirilir.
const Home = lazy(() => import('./pages/Home'));
const Panel = lazy(() => import('./panel/Panel'));

function Nav() {
  const session = useSession();
  const navigate = useNavigate();
  const staff = !!session && session.user.role !== 'Patient';
  return (
    <header className="nav">
      <Link to="/" className="logo">mine<span>.</span></Link>
      <nav>
        {staff ? <NavLink to="/panel">Klinik paneli</NavLink> : <NavLink to="/randevularim">Randevularım</NavLink>}
        {session
          ? <button className="link" onClick={() => { setSession(null); navigate('/'); }}>Çıkış</button>
          : <NavLink to="/giris">Giriş</NavLink>}
        {!staff && <Link to="/randevu" className="btn lime">Randevu al</Link>}
      </nav>
    </header>
  );
}

export default function App() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) scrollTo(0, 0);
  }, [pathname, hash]);

  return (
    <>
      <Nav />
      <Suspense fallback={<main className="page"><p className="muted">Yükleniyor…</p></main>}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/randevu" element={<Book />} />
          <Route path="/giris" element={<Login />} />
          <Route path="/randevularim" element={<Mine />} />
          <Route path="/panel" element={<Panel />} />
          <Route path="/kvkk" element={<main className="page narrow rise"><PrivacyText /></main>} />
          <Route path="*" element={<main className="page"><h1>Sayfa bulunamadı</h1><Link to="/">Ana sayfaya dön</Link></main>} />
        </Routes>
      </Suspense>
    </>
  );
}
