import { Appointment, Clinic } from './api';

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const escape = (text: string) => text.replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n');

/** Randevuyu telefonun ya da bilgisayarın takvimine eklenecek .ics dosyası olarak indirir. */
export function addToCalendar(a: Appointment, clinic?: Clinic) {
  // Klinik saati UTC+3'tür.
  const at = (time: string) => new Date(`${a.date}T${time}:00+03:00`);
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mine//Randevu//TR', 'BEGIN:VEVENT',
    `UID:randevu-${a.id}@mine`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(at(a.start))}`, `DTEND:${stamp(at(a.end))}`,
    `SUMMARY:${escape(a.forName ? `Diş randevusu (${a.forName})` : 'Diş randevusu')}`,
    `DESCRIPTION:${escape(a.doctorName)}`,
    ...(clinic?.address ? [`LOCATION:${escape(`${clinic.name}, ${clinic.address}`)}`] : []),
    'BEGIN:VALARM', 'TRIGGER:-PT2H', 'ACTION:DISPLAY', 'DESCRIPTION:Diş randevusu', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ];
  const url = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: `randevu-${a.date}.ics` });
  link.click();
  URL.revokeObjectURL(url);
}
