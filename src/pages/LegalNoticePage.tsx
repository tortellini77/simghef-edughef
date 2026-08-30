import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { getSiteVariantConfig, isSoireesVariant } from '../lib/siteVariant';
import { getDefaultSiteHomeForVariant } from '../lib/siteVariantTemplates';
import { AdminTemplates } from '../types';

interface LegalNoticePageProps {
  templates?: AdminTemplates | null;
}

function readDisplayValue(value: string | undefined, fallback: string) {
  const normalized = value?.trim();
  return normalized ? normalized : fallback;
}

function formatPhoneHref(phone: string) {
  return `tel:${phone.replace(/\s+/g, '')}`;
}

function LegalBlock({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="zone-panel zone-panel-slate p-6">
      <h2 className="text-lg font-semibold text-[var(--tx-1)]">{title}</h2>
      <div className="mt-4 space-y-4 text-sm leading-6 text-[var(--tx-2)]">{children}</div>
    </section>
  );
}

export default function LegalNoticePage({ templates }: LegalNoticePageProps) {
  const siteConfig = getSiteVariantConfig();
  const siteHome = templates?.siteHome ?? getDefaultSiteHomeForVariant();
  const organizationName = readDisplayValue(
    siteHome.legalEntityName,
    `${siteConfig.brandName} - GHEF`
  );
  const organizationAddress = readDisplayValue(
    siteHome.legalEntityAddress,
    'SIMGHEF (IFSI), 77700 Magny-le-Hongre'
  );
  const publicationDirector = readDisplayValue(
    siteHome.legalPublicationDirector,
    'Direction du centre SIMGHEF - GHEF'
  );
  const hostingProvider = readDisplayValue(
    siteHome.legalHostingProvider,
    "Groupement Hospitalier de l'Est Francilien (GHEF)"
  );
  const hostingAddress = readDisplayValue(
    siteHome.legalHostingAddress,
    'SIMGHEF (IFSI), 77700 Magny-le-Hongre'
  );
  const hostingPhone = readDisplayValue(siteHome.legalHostingPhone, '01 64 18 49 80');
  const privacyEmail = siteHome.legalPrivacyEmail?.trim() || siteHome.contactEmail?.trim() || 'simghef@ghef.fr';
  const contactPhone = siteHome.contactPhone?.trim() || '';

  const retentionItems = [
    {
      title: 'Inscriptions, convocations et suivi administratif',
      duration: '5 ans',
      detail: "Demandes d'inscription, pièces liées à la session, émargement et documents justificatifs associés.",
    },
    {
      title: 'Compte utilisateur et historique documentaire',
      duration: "3 ans d'inactivité",
      detail:
        'Le compte reste disponible tant qu’il est utilisé pour récupérer des documents ou suivre des participations, puis fait l’objet d’une suppression ou d’une anonymisation.',
    },
    {
      title: 'Questionnaires pré/post, satisfaction et J+90',
      duration: '24 mois puis 36 mois max',
      detail:
        'Réponses individuelles conservées 24 mois en base active pour le suivi pédagogique et qualité, puis anonymisées, agrégées ou supprimées au plus tard à 36 mois si elles ne sont plus utiles.',
    },
    {
      title: 'Réclamations',
      duration: '3 ans après clôture',
      detail: 'Conservation du dossier de traitement et de la réponse apportée.',
    },
    {
      title: 'Brouillons techniques du parcours Jour J',
      duration: '30 jours maximum',
      detail: 'Brouillons temporaires destinés à reprendre un parcours interrompu sur smartphone ou tablette.',
    },
    {
      title: 'Jetons de réinitialisation de mot de passe',
      duration: '1 heure',
      detail: "Jetons de sécurité dédiés à la restauration d'accès au compte utilisateur.",
    },
    {
      title: 'Journaux de sécurité et d’accès',
      duration: '12 mois',
      detail:
        'Journaux techniques liés à la sécurité, aux tentatives d’accès et à la protection de l’application.',
    },
  ];

  return (
    <main className="mx-auto w-full max-w-6xl px-6 py-10 lg:px-8">
      <section className="zone-panel zone-panel-violet p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.32em] text-[var(--accent)]">
          Mentions légales et RGPD
        </p>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight text-[var(--tx-1)]">
          Informations légales et protection des données
        </h1>
        <p className="mt-4 max-w-3xl text-sm leading-7 text-[var(--tx-3)]">
          Cette page présente les informations légales du site {siteConfig.brandName} ainsi que les principaux
          traitements de données personnelles liés aux inscriptions, aux parcours Jour J, aux
          questionnaires et au suivi qualité. Le site n’archive pas de vidéo des sessions et les
          scénarios pédagogiques utilisés dans l’application sont fictifs, rédigés de toutes pièces
          avec des noms imaginaires.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            to="/"
            className="inline-flex items-center rounded-xl border border-[var(--bd-hi)] px-4 py-2 text-sm font-medium text-[var(--tx-1)] transition-colors hover:bg-[var(--card-bg)]"
          >
            Retour à l’accueil
          </Link>
          <Link
            to="/compte"
            className="inline-flex items-center rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--accent-text)] transition-colors hover:bg-[var(--accent-hover)]"
          >
            Accéder à mon espace
          </Link>
        </div>
      </section>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <LegalBlock title="Éditeur du site">
          <div className="space-y-2">
            <p>
              <span className="font-semibold text-[var(--tx-1)]">Structure :</span> {organizationName}
            </p>
            <p>
              <span className="font-semibold text-[var(--tx-1)]">Adresse :</span> {organizationAddress}
            </p>
            <p>
              <span className="font-semibold text-[var(--tx-1)]">Directeur de la publication :</span>{' '}
              {publicationDirector}
            </p>
            <p>
              <span className="font-semibold text-[var(--tx-1)]">E-mail :</span>{' '}
              <a href={`mailto:${siteHome.contactEmail || privacyEmail}`} className="text-[var(--accent)] hover:underline">
                {siteHome.contactEmail || privacyEmail}
              </a>
            </p>
            {contactPhone ? (
              <p>
                <span className="font-semibold text-[var(--tx-1)]">Téléphone :</span>{' '}
                <a href={formatPhoneHref(contactPhone)} className="text-[var(--accent)] hover:underline">
                  {contactPhone}
                </a>
              </p>
            ) : null}
          </div>
        </LegalBlock>

        <LegalBlock title="Hébergement">
          <div className="space-y-2">
            <p>
              <span className="font-semibold text-[var(--tx-1)]">Hébergeur :</span> {hostingProvider}
            </p>
            <p>
              <span className="font-semibold text-[var(--tx-1)]">Adresse :</span> {hostingAddress}
            </p>
            <p>
              <span className="font-semibold text-[var(--tx-1)]">Téléphone :</span>{' '}
              <a href={formatPhoneHref(hostingPhone)} className="text-[var(--accent)] hover:underline">
                {hostingPhone}
              </a>
            </p>
          </div>
        </LegalBlock>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <LegalBlock title="Données personnelles traitées">
          <ul className="list-disc space-y-2 pl-5">
            <li>identité et coordonnées des participants, intervenants et contacts d’inscription,</li>
            <li>données professionnelles utiles à la gestion des sessions et des profils,</li>
            <li>données de présence, d’émargement, de signature et de documents remis,</li>
            <li>réponses aux questionnaires pédagogiques, de satisfaction et de suivi à distance,</li>
            <li>données de compte, d’authentification et de réinitialisation de mot de passe,</li>
            <li>données nécessaires au traitement des réclamations et au suivi qualité.</li>
          </ul>
        </LegalBlock>

        <LegalBlock title="Finalités et bases de traitement">
          <ul className="list-disc space-y-2 pl-5">
            <li>gérer les inscriptions, convocations et parcours de formation demandés,</li>
            <li>mettre à disposition les documents avant, pendant et après la session,</li>
            <li>mesurer les acquis, la satisfaction et l’amélioration continue,</li>
            <li>respecter les exigences qualité et les obligations administratives applicables,</li>
            <li>sécuriser l’accès aux espaces utilisateur, formateur et administration.</li>
          </ul>
          <p>
            Les traitements reposent selon les cas sur l’exécution du service demandé, l’intérêt
            légitime de l’organisme à organiser et tracer les formations, et le respect de ses
            obligations administratives ou réglementaires.
          </p>
        </LegalBlock>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <LegalBlock title="Destinataires des données">
          <ul className="list-disc space-y-2 pl-5">
            <li>équipes {isSoireesVariant() ? 'EduGHEF' : 'SIMGHEF'} habilitées pour l’organisation, le suivi pédagogique et la qualité,</li>
            <li>encadrement ou responsables concernés lorsque la validation de l’inscription l’exige,</li>
            <li>administrateurs techniques habilités pour la sécurité et la maintenance de l’application.</li>
          </ul>
          <p>
            Les données ne sont utilisées que dans le périmètre nécessaire au fonctionnement de
            l’application et au suivi des formations.
          </p>
        </LegalBlock>

        <LegalBlock title="Droits des personnes">
          <p>
            Vous pouvez demander l’accès, la rectification, l’effacement, la limitation ou, selon
            les cas, l’opposition au traitement de vos données.
          </p>
          <p>
            Pour toute demande relative à vos données personnelles :{' '}
            <a href={`mailto:${privacyEmail}`} className="text-[var(--accent)] hover:underline">
              {privacyEmail}
            </a>
            .
          </p>
          <p>
            Si vous estimez, après nous avoir contactés, que vos droits ne sont pas respectés, vous
            pouvez adresser une réclamation à la{' '}
            <a href="https://www.cnil.fr/" target="_blank" rel="noreferrer" className="text-[var(--accent)] hover:underline">
              CNIL
            </a>
            .
          </p>
        </LegalBlock>
      </div>

      <section className="mt-6 rounded-[1.75rem] border border-[var(--bd)] bg-[var(--card-bg)] p-6">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--accent)]">
              Conservation
            </p>
            <h2 className="mt-2 text-lg font-semibold text-[var(--tx-1)]">
              Durées de référence de conservation
            </h2>
          </div>
          <p className="max-w-2xl text-sm leading-6 text-[var(--tx-3)]">
            Ces durées constituent le cadre opérationnel retenu pour l’application. Elles peuvent
            être prolongées si une obligation légale ou probatoire l’exige.
          </p>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {retentionItems.map((item) => (
            <article
              key={item.title}
              className="rounded-[1.2rem] border border-[var(--bd)] bg-[var(--bg-raised)] p-4"
            >
              <p className="text-sm font-semibold text-[var(--tx-1)]">{item.title}</p>
              <p className="mt-2 text-sm font-semibold text-[var(--accent)]">{item.duration}</p>
              <p className="mt-2 text-sm leading-6 text-[var(--tx-3)]">{item.detail}</p>
            </article>
          ))}
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <LegalBlock title="Cookies, traceurs et stockages techniques">
          <p>
            Le site utilise uniquement des cookies, stockages de session et stockages locaux
            strictement nécessaires à son fonctionnement.
          </p>
          <ul className="list-disc space-y-2 pl-5">
            <li>cookies de session pour les accès utilisateur, formateur, visiteur et administration,</li>
            <li>mémoire locale du navigateur pour le thème clair/sombre,</li>
            <li>stockage local ou de session pour reprendre certains brouillons du parcours Jour J.</li>
          </ul>
          <p>
            Aucun traceur publicitaire, statistique tiers ou archivage vidéo n’est utilisé par
            défaut dans cette application.
          </p>
        </LegalBlock>

        <LegalBlock title="Scénarios pédagogiques et zones de texte libre">
          <p>
            Les scénarios de simulation et les cas cliniques intégrés à l’application sont fictifs,
            écrits à des fins d’entraînement, avec des noms imaginaires.
          </p>
          <p>
            Dans les champs de texte libre des questionnaires ou réclamations, merci de ne pas
            saisir de données de santé nominatives, de noms de patients ou d’informations sensibles
            non nécessaires.
          </p>
        </LegalBlock>
      </div>

      <section className="mt-6 rounded-[1.75rem] border border-[var(--bd)] bg-[var(--card-bg)] p-6">
        <h2 className="text-lg font-semibold text-[var(--tx-1)]">Paramètres modifiables</h2>
        <p className="mt-3 text-sm leading-6 text-[var(--tx-3)]">
          Les informations d’éditeur, de publication, d’hébergement et de contact RGPD peuvent être
          ajustées depuis l’administration du site si l’établissement souhaite les préciser ou si
          l’infrastructure d’hébergement diffère de la configuration standard.
        </p>
      </section>
    </main>
  );
}
