import { Link } from 'react-router-dom';
import { defaultSiteHome } from '../data/formations';
import { isSoireesVariant } from '../lib/siteVariant';
import { AdminTemplates } from '../types';

type PrivacyNoticeVariant =
  | 'registration'
  | 'account_creation'
  | 'password_reset'
  | 'check_in'
  | 'questionnaire'
  | 'complaint';

interface PrivacyNoticePanelProps {
  variant: PrivacyNoticeVariant;
  templates?: AdminTemplates | null;
  className?: string;
}

const PRIVACY_NOTICE_CONTENT: Record<
  PrivacyNoticeVariant,
  {
    title: string;
    intro: string;
    bullets: string[];
  }
> = {
  registration: {
    title: 'Information RGPD',
    intro:
      "Les données saisies pour une demande d'inscription servent à organiser la session, instruire la demande et transmettre les documents utiles avant ou après la formation.",
    bullets: [
      "Accès réservé aux équipes SIMGHEF habilitées et, si nécessaire, au cadre ou responsable validant l'inscription.",
      "Durée de référence: dossier administratif et suivi de formation conservés jusqu'à 5 ans.",
      "L'adresse e-mail professionnelle permet de rattacher les documents et l'historique de participation utiles au suivi.",
    ],
  },
  account_creation: {
    title: 'Protection de votre compte',
    intro:
      "Les données du compte utilisateur servent à vous authentifier, retrouver vos participations et accéder à vos documents de formation.",
    bullets: [
      "Si vous créez un compte plus tard avec la même adresse e-mail que celle utilisée lors du Jour J, votre historique de participation peut être rapproché.",
      "Durée de référence: compte conservé tant qu'il est utilisé, puis suppression ou anonymisation après 3 ans d'inactivité.",
      'Les données strictement nécessaires à la sécurité du compte et à la remise des documents restent limitées aux besoins de service.',
    ],
  },
  password_reset: {
    title: 'Réinitialisation sécurisée',
    intro:
      "Votre adresse e-mail et le jeton de réinitialisation servent uniquement à restaurer l'accès à votre compte.",
    bullets: [
      "Le lien ou jeton de réinitialisation expire au plus tard après 1 heure et n'est pas destiné à un autre usage.",
      "Les journaux techniques associés servent à sécuriser l'accès et à détecter d'éventuels abus, avec une conservation de référence de 12 mois.",
    ],
  },
  check_in: {
    title: 'Parcours Jour J et présence',
    intro:
      "Les données d'identité, d'émargement, de signature, de droit à l'image et de parcours servent à tracer votre présence et à préparer les documents remis en session.",
    bullets: [
      "Le site n'archive pas de vidéo des sessions de simulation.",
      "Les brouillons techniques sont conservés temporairement afin de permettre une reprise simple du parcours sur smartphone, dans la limite de 30 jours.",
      "Seules les équipes habilitées accèdent aux informations pédagogiques et administratives nécessaires au suivi de session.",
    ],
  },
  questionnaire: {
    title: 'Questionnaires et retours qualité',
    intro:
      "Vos réponses servent à mesurer les acquis, la satisfaction et les pistes d'amélioration du dispositif de formation.",
    bullets: [
      'Merci de ne pas saisir de noms de patients, de données de santé nominatives ou d\'autres informations sensibles non nécessaires dans les zones de texte libre.',
      "Les scénarios pédagogiques de l'application sont fictifs, rédigés de toutes pièces et utilisent des noms imaginaires.",
      "Durée de référence: réponses individuelles conservées 24 mois en base active, puis anonymisées ou agrégées, avec suppression au plus tard à 36 mois si elles ne sont plus utiles.",
    ],
  },
  complaint: {
    title: 'Traitement de votre réclamation',
    intro:
      "Les informations transmises servent à analyser votre réclamation, vous répondre et conserver la traçabilité du traitement.",
    bullets: [
      "Accès limité aux personnes habilitées à instruire la réclamation et à mettre en place la réponse adaptée.",
      "Merci d'éviter tout nom de patient ou donnée médicale non indispensable à l'analyse du dossier.",
      "Durée de référence: conservation pendant 3 ans après clôture de la réclamation.",
    ],
  },
};

export default function PrivacyNoticePanel({
  variant,
  templates,
  className = '',
}: PrivacyNoticePanelProps) {
  const isConferencesSite = isSoireesVariant();
  const siteHome = templates?.siteHome ?? defaultSiteHome;
  const privacyEmail = siteHome.legalPrivacyEmail?.trim() || siteHome.contactEmail?.trim() || 'simghef@ghef.fr';
  const baseContent = PRIVACY_NOTICE_CONTENT[variant];
  const content = isConferencesSite
    ? {
        ...baseContent,
        intro: baseContent.intro
          .replace(/formation/gi, 'conference')
          .replace(/formations/gi, 'conferences')
          .replace(/session/gi, 'conference')
          .replace(/sessions/gi, 'conferences'),
        bullets: baseContent.bullets.map((bullet) =>
          bullet
            .replace(/formation/gi, 'conference')
            .replace(/formations/gi, 'conferences')
            .replace(/session/gi, 'conference')
            .replace(/sessions/gi, 'conferences')
        ),
      }
    : baseContent;

  return (
    <section
      className={`rounded-[1.2rem] border border-[var(--bd)] bg-[var(--bg-raised)] px-4 py-4 text-sm text-[var(--tx-2)] shadow-sm ${className}`.trim()}
    >
      <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--accent)]">RGPD</p>
      <h3 className="mt-2 text-base font-semibold text-[var(--tx-1)]">{content.title}</h3>
      <p className="mt-2 leading-6">{content.intro}</p>
      <ul className="mt-3 list-disc space-y-2 pl-5 leading-6 text-[var(--tx-3)]">
        {content.bullets.map((bullet) => (
          <li key={`${variant}-${bullet}`}>{bullet}</li>
        ))}
      </ul>
      <p className="mt-3 leading-6">
        Exercer vos droits ou poser une question sur vos données:{' '}
        <a href={`mailto:${privacyEmail}`} className="font-medium text-[var(--accent)] hover:underline">
          {privacyEmail}
        </a>
        . Le détail complet est disponible dans les{' '}
        <Link to="/mentions-legales" className="font-medium text-[var(--accent)] hover:underline">
          mentions légales et RGPD
        </Link>
        .
      </p>
    </section>
  );
}
