import type { TrainerMission } from '../types';
function dayLabel(value:string,offset=0){
 const day=new Date(value+'T12:00:00Z');if(!Number.isFinite(day.getTime()))return 'Date à confirmer';
 day.setUTCDate(day.getUTCDate()+offset);
 return new Intl.DateTimeFormat('fr-FR',{day:'numeric',month:'long',timeZone:'UTC'}).format(day);
}
export default function TrainerMissionTimeline({mission}:{mission:TrainerMission}){
 return <section aria-label="Étapes de la mission" className="mt-6 border-y border-[var(--bd)] py-4"><ol className="grid gap-4 sm:grid-cols-3">
  <li><p className="text-sm font-semibold text-[var(--accent)]">1 · Préparer</p><p className="mt-1 text-xs leading-relaxed text-[var(--tx-3)]">Ordre de mission, supports et groupe. Rappels prévus les {dayLabel(mission.date,-30)} et {dayLabel(mission.date,-7)}, si la mission reste à confirmer.</p></li>
  <li><p className="text-sm font-semibold text-[var(--tx-1)]">2 · Intervenir</p><p className="mt-1 text-xs leading-relaxed text-[var(--tx-3)]">Le {dayLabel(mission.date)}{mission.endDate&&mission.endDate!==mission.date?` au ${dayLabel(mission.endDate)}`:''}. Retrouvez le parcours Jour J et l’émargement pendant votre intervention.</p></li>
  <li><p className="text-sm font-semibold text-[var(--tx-1)]">3 · Faire le bilan</p><p className="mt-1 text-xs leading-relaxed text-[var(--tx-3)]">Bilan disponible après la fin. Invitation le soir, puis relance le {dayLabel(mission.endDate||mission.date,7)} si vous n’avez pas répondu.</p></li>
 </ol></section>;
}
