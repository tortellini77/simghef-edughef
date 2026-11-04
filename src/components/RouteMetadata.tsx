import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import type { TrainingProgram } from '../types';
import { getSiteVariantConfig, isConferencesVariant, isEdughefPortalVariant } from '../lib/siteVariant';

export default function RouteMetadata({ programs }: { programs: TrainingProgram[] }) {
  const { pathname } = useLocation();
  const brand = getSiteVariantConfig().brandName;
  const origin = isEdughefPortalVariant() ? 'https://edughef.tortellini.ovh' : isConferencesVariant() ? 'https://edughef.conferences.tortellini.ovh' : 'https://simghef.tortellini.ovh';
  const program = programs.find((item) => pathname === `/formation/${item.slug}` || pathname === `/conference/${item.slug}`);
  useEffect(() => {
    const privatePage = /^\/(admin|compte|formateur|jour-j|jour-j-formateur|questionnaire-distance)(\/|$)/.test(pathname);
    const title = program ? `${program.title} — ${brand}` : `${brand} — Formations et événements`;
    const description = program?.shortDescription || `Découvrez le catalogue et les événements ${brand}.`;
    document.title = title;
    const meta = (name: string, content: string, property = false) => {
      const attribute = property ? 'property' : 'name';
      let element = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${name}"]`);
      if (!element) { element = document.createElement('meta'); element.setAttribute(attribute, name); document.head.append(element); }
      element.content = content;
    };
    meta('description', description); meta('robots', privatePage ? 'noindex, nofollow' : 'index, follow');
    meta('og:title', title, true); meta('og:description', description, true); meta('og:url', `${origin}${pathname}`, true);
    meta('og:type', 'website', true); meta('twitter:card', 'summary');
    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) { canonical = document.createElement('link'); canonical.rel = 'canonical'; document.head.append(canonical); }
    canonical.href = `${origin}${pathname}`;
  }, [brand, origin, pathname, program]);
  return null;
}
