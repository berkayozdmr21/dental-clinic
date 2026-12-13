import { DaySummary, formatDate, parseDate, Slot } from '../api';

/** Gün şeridi ve seçili günün boş saatleri. */
export default function TimePicker({ days, date, onDate, slots, time, onTime, allowFull = false }: {
  days?: DaySummary[]; date: string; onDate: (date: string) => void;
  slots?: Slot[]; time: string; onTime: (time: string) => void;
  /** Dolu günler de seçilebilsin (bekleme listesi için). */
  allowFull?: boolean;
}) {
  const groups: [string, Slot[]][] = [
    ['Öğleden önce', slots?.filter((s) => s.time < '12:00') ?? []],
    ['Öğleden sonra', slots?.filter((s) => s.time >= '12:00') ?? []],
  ];
  return (
    <>
      <div className="days">
        {days?.map((d) => (
          <button key={d.date} type="button" disabled={d.isClosed || (!allowFull && d.freeCount === 0)} className={`${date === d.date ? 'on' : ''} ${d.freeCount === 0 ? 'full' : ''}`} onClick={() => onDate(d.date)}>
            <span>{formatDate(d.date, { weekday: 'short' })}</span>
            <strong>{parseDate(d.date).getDate()}</strong>
            <small>{d.isClosed ? 'Kapalı' : d.freeCount === 0 ? 'Dolu' : formatDate(d.date, { month: 'short' })}</small>
          </button>
        ))}
      </div>
      {groups.map(([title, list]) => list.length > 0 && (
        <div key={title}>
          <h2 className="small">{title}</h2>
          <div className="slots">
            {list.map((s, i) => (
              <button key={s.time} type="button" style={{ animationDelay: `${i * 25}ms` }} className={time === s.time ? 'on' : ''} onClick={() => onTime(s.time)}>{s.time}</button>
            ))}
          </div>
        </div>
      ))}
      {slots && slots.length === 0 && !allowFull && <p className="muted">Bu günde uygun saat kalmadı.</p>}
    </>
  );
}
