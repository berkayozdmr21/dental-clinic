import { Plan, useApi } from '../api';
import PlanCard from './PlanCard';

export default function MyPlans() {
  const { data } = useApi<Plan[]>('/plans');
  if (!data?.length) return null;
  return (
    <section>
      <h2 className="small">Tedavi planım</h2>
      {data.map((p) => <PlanCard key={p.id} plan={p} />)}
    </section>
  );
}
