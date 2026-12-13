import { useNavigate } from 'react-router-dom';
import AuthForm from '../components/AuthForm';

export default function Login() {
  const navigate = useNavigate();
  return (
    <main className="page narrow rise">
      <h1>Hoş geldin.</h1>
      <AuthForm onDone={(u) => navigate(u.role === 'Patient' ? '/randevularim' : '/panel')} />
    </main>
  );
}
