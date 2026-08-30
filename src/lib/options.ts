import { VisitorDiscipline } from '../types';

export const SITE_OPTIONS = ['Coulommiers', 'Meaux', 'Marne-la-Vallee', 'Jouarre', 'Autre'];

export const MEDICAL_ROLE_OPTIONS = [
  'PH',
  'Assistant',
  'Praticien associe',
  'Interne / stagiaire associe',
  'Externe',
  'Autre',
];

export const PARAMEDICAL_ROLE_OPTIONS = [
  'IADE',
  'Sage-femme',
  'Puericultrice',
  'IBODE',
  'IDE',
  'IDEC',
  'AS',
  'AP',
  'Autre',
];

export function getRoleOptions(discipline: VisitorDiscipline) {
  return discipline === 'medical' ? MEDICAL_ROLE_OPTIONS : PARAMEDICAL_ROLE_OPTIONS;
}
