import { formatDate, Plan } from '../api';

/** Planın ilerlemesi; onToggle verilirse adımlar işaretlenebilir (klinik). */
export default function PlanCard({ plan, onToggle, children }: {
  plan: Plan; onToggle?: (index: number, done: boolean) => void; children?: React.ReactNode;
}) {
  const done = plan.steps.filter((s) => s.doneOn).length;
  return (
    <div className="card compact plan">
      <strong>{plan.title}</strong>
      <span className="muted">{plan.patientName} · {done}/{plan.steps.length} adım tamamlandı</span>
      <progress value={done} max={plan.steps.length} aria-label={`${plan.title} ilerlemesi`} />
      <ol>
        {plan.steps.map((s, i) => (
          <li key={i} className={s.doneOn ? 'done' : ''}>
            {onToggle
              ? <label className="check"><input type="checkbox" checked={!!s.doneOn} onChange={(e) => onToggle(i, e.target.checked)} /> {s.title}</label>
              : <span>{s.doneOn ? '✓ ' : ''}{s.title}</span>}
            {s.doneOn && <small className="muted"> {formatDate(s.doneOn, { day: 'numeric', month: 'long' })}</small>}
          </li>
        ))}
      </ol>
      {children}
    </div>
  );
}
