import { Link } from 'react-router-dom';
import { defaultSiteHome as simghefDefaultSiteHome } from '../data/formations';
import { getPublicCatalogPath, getSiteVariantConfig, isEdughefPortalVariant } from '../lib/siteVariant';
import {
  getDefaultSiteHomeForVariant,
  getDefaultSiteMediaForVariant,
  resolveSiteHomeForCurrentVariant,
} from '../lib/siteVariantTemplates';
import { AdminTemplates } from '../types';

interface SiteFooterProps {
  templates?: AdminTemplates | null;
}

function formatPhoneHref(phone: string) {
  return `tel:${phone.replace(/\s+/g, '')}`;
}

export default function SiteFooter({ templates }: SiteFooterProps) {
  const siteConfig = getSiteVariantConfig();
  const isPortalVariant = isEdughefPortalVariant();
  const catalogPath = getPublicCatalogPath();
  const siteHome =
    siteConfig.variant === 'conferences'
      ? resolveSiteHomeForCurrentVariant(templates?.siteHome ?? getDefaultSiteHomeForVariant())
      : simghefDefaultSiteHome;
  const siteMedia = templates?.siteMedia ?? getDefaultSiteMediaForVariant();
  const organizationName = siteHome.legalEntityName?.trim() || `${siteConfig.brandName} - GHEF`;

  return (
    <footer className="border-t border-[var(--bd)] bg-[var(--bg-surface)] px-6 py-10 lg:px-8">
      <div className="mx-auto grid max-w-7xl gap-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)_minmax(0,0.8fr)]">
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            {siteMedia.headerLogoUrl ? (
              <img src={siteMedia.headerLogoUrl} alt={siteMedia.headerLogoAlt} className="h-8 w-auto opacity-80" />
            ) : (
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-400 to-blue-600">
                <span className="text-xs font-bold text-[var(--tx-1)]">{siteConfig.logoFallback}</span>
              </div>
            )}
            <div>
              <p className="text-sm font-semibold text-[var(--tx-1)]">{organizationName}</p>
              <p className="text-sm text-[var(--tx-3)]">
                {isPortalVariant
                  ? 'Portail de navigation entre le centre de simulation et les conférences.'
                  : `${siteConfig.catalogLabelPlural}, parcours Jour J, questionnaires et suivi qualite.`}
              </p>
            </div>
          </div>
          {!isPortalVariant ? (
            <p className="max-w-xl text-sm leading-6 text-[var(--tx-3)]">
              {siteConfig.variant === 'conferences'
                ? "Le site n'archive pas de captation des conférences scientifiques. Les cookies et stockages techniques utilises sont limites au bon fonctionnement de l'application."
                : "Le site n'archive pas de video des sessions de formation. Les cookies et stockages techniques utilises sont limites au bon fonctionnement de l'application."}
            </p>
          ) : (
            <p className="max-w-xl text-sm leading-6 text-[var(--tx-3)]">
              Ce portail redirige vers les espaces EduGHEF adaptés à chaque usage, sans dupliquer
              les contenus métier ni les parcours d&apos;inscription.
            </p>
          )}
        </div>

        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--tx-4)]">Navigation</p>
          <div className="flex flex-col gap-2 text-sm text-[var(--tx-2)]">
            {isPortalVariant ? (
              <>
                <a href={siteConfig.portalLinks.simghefUrl} className="transition-colors hover:text-[var(--tx-1)]">
                  SIMGHEF
                </a>
                <a href={siteConfig.portalLinks.conferencesUrl} className="transition-colors hover:text-[var(--tx-1)]">
                  Conférences scientifiques
                </a>
              </>
            ) : (
              <>
                <Link to={catalogPath} className="transition-colors hover:text-[var(--tx-1)]">
                  {siteConfig.catalogLabelPlural}
                </Link>
                <Link to="/agenda" className="transition-colors hover:text-[var(--tx-1)]">
                  Agenda
                </Link>
                <Link to="/resultats" className="transition-colors hover:text-[var(--tx-1)]">
                  Resultats
                </Link>
              </>
            )}
            <Link to="/mentions-legales" className="transition-colors hover:text-[var(--tx-1)]">
              Mentions legales et RGPD
            </Link>
          </div>
        </div>

        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--tx-4)]">Contact</p>
          <div className="flex flex-col gap-2 text-sm text-[var(--tx-2)]">
            {siteHome.contactEmail ? (
              <a href={`mailto:${siteHome.contactEmail}`} className="transition-colors hover:text-[var(--tx-1)]">
                {siteHome.contactEmail}
              </a>
            ) : null}
            {siteHome.contactPhone ? (
              <a href={formatPhoneHref(siteHome.contactPhone)} className="transition-colors hover:text-[var(--tx-1)]">
                {siteHome.contactPhone}
              </a>
            ) : null}
            {siteHome.legalPrivacyEmail && siteHome.legalPrivacyEmail !== siteHome.contactEmail ? (
              <a
                href={`mailto:${siteHome.legalPrivacyEmail}`}
                className="transition-colors hover:text-[var(--tx-1)]"
              >
                Contact RGPD: {siteHome.legalPrivacyEmail}
              </a>
            ) : null}
          </div>
        </div>
      </div>

      <div className="mx-auto mt-8 flex max-w-7xl flex-col gap-2 border-t border-[var(--bd)] pt-5 text-xs text-[var(--tx-4)] md:flex-row md:items-center md:justify-between">
        <p>{organizationName}</p>
        <p>© {new Date().getFullYear()} - Mentions legales et protection des donnees disponibles sur cette page.</p>
      </div>
    </footer>
  );
}
