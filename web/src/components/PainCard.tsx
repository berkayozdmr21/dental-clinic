import { Service } from '../api';

/** Ağrı randevuları ayrı bir tedavi değildir; muayene olarak açılır. */
export const findExam = (services?: Service[]) => services?.find((s) => s.name.toLocaleLowerCase('tr-TR').includes('muayene'));

const choices = [
  ['Diş ağrısı', 'Şikâyet: diş ağrısı'],
  ['Diş eti', 'Şikâyet: diş eti ağrısı / kanaması'],
  ['Bilmiyorum', 'Şikâyet: ağrı var, yeri belli değil'],
];

export default function PainCard({ onPick }: { onPick: (note: string) => void }) {
  return (
    <div className="pain">
      <h3>Ağrın mı var?</h3>
      <p>Nedenini bilmene gerek yok, muayene açalım.</p>
      <div className="row">
        {choices.map(([label, note]) => <button type="button" key={label} className="btn dark" onClick={() => onPick(note)}>{label}</button>)}
      </div>
      <small>Yüzde şişlik, ateş ya da durmayan kanama varsa beklemeden kliniği ara.</small>
    </div>
  );
}
