import { Dispatch, FormEvent, ReactNode, SetStateAction, useEffect, useState } from 'react';
import { Calendar, Image, Layout, Save, Sparkles, Star, Type } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { getSiteVariantConfig } from '../../../lib/siteVariant';
import {
  AdminTemplates,
  SiteEventHistoryItem,
  SiteMediaImage,
  SiteResultTestimonial,
  SiteTextHighlight,
} from '../../../types';
import { AdminSectionTabs, Field, HighlightEditorField, ImageAssetField, SelectField, TextareaField } from '../AdminShared';

type SiteMediaAssetField = 'headerLogoUrl' | 'headerBackgroundImageUrl' | 'checkInWelcomeLogoUrl';

interface AdminContentSectionProps {
  templatesDraft: AdminTemplates;
  setTemplatesDraft: Dispatch<SetStateAction<AdminTemplates>>;
  persistTemplates: (templates: AdminTemplates, successMessage: string) => Promise<unknown>;
  updateSiteMediaAsset: (field: SiteMediaAssetField, successMessage: string, file: File | null) => Promise<void>;
  clearSiteMediaAsset: (field: SiteMediaAssetField) => void;
  updateSiteMediaCarouselImage: (index: number, file: File | null) => Promise<void>;
  clearSiteMediaCarouselImage: (index: number) => void;
  updateSiteMediaExperienceImage: (
    field: 'experiencePrimaryImage' | 'experienceSecondaryImage',
    successMessage: string,
    file: File | null
  ) => Promise<void>;
  clearSiteMediaExperienceImage: (
    field: 'experiencePrimaryImage' | 'experienceSecondaryImage'
  ) => void;
  updateSiteEventHeroImage: (file: File | null) => Promise<void>;
  clearSiteEventHeroImage: () => void;
  updateSiteEventSupportingImage: (index: number, file: File | null) => Promise<void>;
  clearSiteEventSupportingImage: (index: number) => void;
  updateSiteEventHistoryImage: (index: number, file: File | null) => Promise<void>;
  clearSiteEventHistoryImage: (index: number) => void;
}

type ContentTab = 'logo' | 'carousel' | 'hero' | 'why' | 'testimonials' | 'events' | 'contact';
type SiteHomeTextField = Exclude<
  keyof AdminTemplates['siteHome'],
  'heroTitleHighlights' | 'heroTitleLine1Highlights' | 'heroTitleLine2Highlights' | 'contactTitleHighlights'
>;

function AdminCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="zone-panel zone-panel-slate p-5 space-y-4">
      <h2 className="text-sm font-semibold text-[var(--tx-1)]">{title}</h2>
      {children}
    </div>
  );
}

function resolveContentTabFromHash(hash: string): ContentTab | null {
  const normalizedHash = hash.replace(/^#/, '').trim().toLowerCase();
  if (!normalizedHash) {
    return null;
  }

  if (normalizedHash === 'results' || normalizedHash === 'testimonials') {
    return 'testimonials';
  }

  if (
    normalizedHash === 'logo' ||
    normalizedHash === 'carousel' ||
    normalizedHash === 'hero' ||
    normalizedHash === 'why' ||
    normalizedHash === 'events' ||
    normalizedHash === 'contact'
  ) {
    return normalizedHash;
  }

  return null;
}

export default function AdminContentSection({
  templatesDraft,
  setTemplatesDraft,
  persistTemplates,
  updateSiteMediaAsset,
  clearSiteMediaAsset,
  updateSiteMediaCarouselImage,
  clearSiteMediaCarouselImage,
  updateSiteMediaExperienceImage,
  clearSiteMediaExperienceImage,
  updateSiteEventHeroImage,
  clearSiteEventHeroImage,
  updateSiteEventSupportingImage,
  clearSiteEventSupportingImage,
  updateSiteEventHistoryImage,
  clearSiteEventHistoryImage,
}: AdminContentSectionProps) {
  const siteConfig = getSiteVariantConfig();
  const isSoireesSite = siteConfig.variant === 'conferences';
  const location = useLocation();
  const [activeTab, setActiveTab] = useState<ContentTab>(() => resolveContentTabFromHash(location.hash) ?? 'carousel');

  useEffect(() => {
    const nextTab = resolveContentTabFromHash(location.hash);
    if (nextTab) {
      setActiveTab(nextTab);
    }
  }, [location.hash]);

  const updateSiteHome = (field: SiteHomeTextField, value: string) => {
    setTemplatesDraft((current) => ({
      ...current,
      siteHome: {
        ...current.siteHome,
        [field]: value,
      },
    }));
  };

  const updateSiteHomeHighlights = (
    field:
      | 'heroTitleHighlights'
      | 'heroTitleLine1Highlights'
      | 'heroTitleLine2Highlights'
      | 'contactTitleHighlights',
    value: SiteTextHighlight[]
  ) => {
    setTemplatesDraft((current) => ({
      ...current,
      siteHome: {
        ...current.siteHome,
        [field]: value,
      },
    }));
  };

  const updateCarouselEntry = (index: number, patch: Partial<SiteMediaImage>) => {
    setTemplatesDraft((current) => ({
      ...current,
      siteMedia: {
        ...current.siteMedia,
        landingCarouselImages: current.siteMedia.landingCarouselImages.map((image, currentIndex) =>
          currentIndex === index ? { ...image, ...patch } : image
        ),
      },
    }));
  };

  const updateSupportingImage = (index: number, patch: Partial<SiteMediaImage>) => {
    setTemplatesDraft((current) => ({
      ...current,
      siteEvent: {
        ...current.siteEvent,
        supportingImages: current.siteEvent.supportingImages.map((image, currentIndex) =>
          currentIndex === index ? { ...image, ...patch } : image
        ),
      },
    }));
  };

  const updateHistoryItem = (index: number, patch: Partial<SiteEventHistoryItem>) => {
    setTemplatesDraft((current) => ({
      ...current,
      siteEvent: {
        ...current.siteEvent,
        historyItems: current.siteEvent.historyItems.map((item, currentIndex) =>
          currentIndex === index ? { ...item, ...patch } : item
        ),
      },
    }));
  };

  const updateHistoryImage = (index: number, patch: Partial<SiteMediaImage>) => {
    setTemplatesDraft((current) => ({
      ...current,
      siteEvent: {
        ...current.siteEvent,
        historyItems: current.siteEvent.historyItems.map((item, currentIndex) =>
          currentIndex === index
            ? {
                ...item,
                image: {
                  ...item.image,
                  ...patch,
                },
              }
            : item
        ),
      },
    }));
  };

  const updateTestimonial = (index: number, patch: Partial<SiteResultTestimonial>) => {
    setTemplatesDraft((current) => ({
      ...current,
      siteResults: {
        ...current.siteResults,
        testimonials: current.siteResults.testimonials.map((item, currentIndex) =>
          currentIndex === index ? { ...item, ...patch } : item
        ),
      },
    }));
  };

  const updateSiteResults = (patch: Partial<AdminTemplates['siteResults']>) => {
    setTemplatesDraft((current) => ({
      ...current,
      siteResults: {
        ...current.siteResults,
        ...patch,
      },
    }));
  };

  const updateSiteResultMetric = (
    metric: 'satisfactionMetric' | 'trainedPeopleMetric',
    patch: Partial<AdminTemplates['siteResults']['satisfactionMetric']>
  ) => {
    setTemplatesDraft((current) => ({
      ...current,
      siteResults: {
        ...current.siteResults,
        [metric]: {
          ...current.siteResults[metric],
          ...patch,
        },
      },
    }));
  };

  return (
    <section className="mt-6 max-w-5xl bg-[var(--bg-root)] pb-16">
      <form
        className="space-y-6"
        onSubmit={async (event: FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          await persistTemplates(templatesDraft, 'Contenu du site enregistré.');
        }}
      >
        <div className="zone-panel zone-panel-cyan p-6">
          <div className="mb-6 flex items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold" style={{ color:"var(--tx-1)" }}>Contenu du site</h1>
            </div>
            <button type="submit" className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition hover:opacity-90" style={{ background:"var(--accent)", color:"var(--accent-text)" }}>
              <Save className="h-4 w-4" />
              Sauvegarder
            </button>
          </div>

          <AdminSectionTabs
            items={[
              { value: 'logo', label: 'Logo & marque', icon: Layout },
              { value: 'carousel', label: 'Carrousel', icon: Image },
              { value: 'hero', label: 'Page d accueil', icon: Type },
              { value: 'why', label: 'Section "Pourquoi"', icon: Sparkles },
              { value: 'testimonials', label: 'Résultats & témoignages', icon: Star },
              { value: 'events', label: 'Évènements', icon: Calendar },
              { value: 'contact', label: 'Contact & footer', icon: Type },
            ]}
            activeValue={activeTab}
            onChange={setActiveTab}
          />
        </div>

        {activeTab === 'logo' ? (
          <div className="grid gap-4 xl:grid-cols-2">
            <AdminCard title="Logo du site">
              <ImageAssetField
                label="Image du logo"
                value={templatesDraft.siteMedia.headerLogoUrl}
                onSelect={(file) => {
                  void updateSiteMediaAsset('headerLogoUrl', 'Logo du site importé.', file);
                }}
                onClear={() => clearSiteMediaAsset('headerLogoUrl')}
              />
              <Field
                label="Texte alternatif"
                value={templatesDraft.siteMedia.headerLogoAlt}
                onChange={(value) => {
                  setTemplatesDraft((current) => ({
                    ...current,
                    siteMedia: { ...current.siteMedia, headerLogoAlt: value },
                  }));
                }}
              />
            </AdminCard>

            <AdminCard title={isSoireesSite ? 'Parcours participant' : 'Parcours formation'}>
              <ImageAssetField
                label="Logo du parcours"
                value={templatesDraft.siteMedia.checkInWelcomeLogoUrl}
                onSelect={(file) => {
                  void updateSiteMediaAsset(
                    'checkInWelcomeLogoUrl',
                    isSoireesSite ? 'Logo du parcours participant importé.' : 'Logo du parcours formation importé.',
                    file
                  );
                }}
                onClear={() => clearSiteMediaAsset('checkInWelcomeLogoUrl')}
              />
              <Field
                label="Texte alternatif"
                value={templatesDraft.siteMedia.checkInWelcomeLogoAlt}
                onChange={(value) => {
                  setTemplatesDraft((current) => ({
                    ...current,
                    siteMedia: { ...current.siteMedia, checkInWelcomeLogoAlt: value },
                  }));
                }}
              />
            </AdminCard>
          </div>
        ) : null}

        {activeTab === 'carousel' ? (
          <div className="space-y-4">
            {templatesDraft.siteMedia.landingCarouselImages.map((image, index) => (
              <div key={`carousel-${index}`} className="zone-panel zone-panel-slate p-5 space-y-4">
                <p className="text-xs font-medium uppercase tracking-[0.18em] text-[var(--tx-4)]">Photo {index + 1}</p>
                <ImageAssetField
                  label="Image"
                  value={image.url}
                  onSelect={(file) => {
                    void updateSiteMediaCarouselImage(index, file);
                  }}
                  onClear={() => clearSiteMediaCarouselImage(index)}
                />
                <div className="grid gap-4 md:grid-cols-2">
                  <Field
                    label="Titre"
                    value={image.eyebrow ?? ''}
                    onChange={(value) => updateCarouselEntry(index, { eyebrow: value })}
                  />
                  <Field
                    label="Sous-titre"
                    value={image.caption ?? ''}
                    onChange={(value) => updateCarouselEntry(index, { caption: value })}
                  />
                </div>
                <Field
                  label="Texte alternatif"
                  value={image.alt}
                  onChange={(value) => updateCarouselEntry(index, { alt: value })}
                />
              </div>
            ))}
          </div>
        ) : null}

        {activeTab === 'hero' ? (
          <div className="space-y-4">
            <AdminCard title="Page d accueil">
              <Field label="Badge" value={templatesDraft.siteHome.heroBadge} onChange={(value) => updateSiteHome('heroBadge', value)} />
              <HighlightEditorField
                label="Titre principal"
                value={templatesDraft.siteHome.heroTitle}
                onValueChange={(value) => updateSiteHome('heroTitle', value)}
                highlights={templatesDraft.siteHome.heroTitleHighlights}
                onHighlightsChange={(value) => updateSiteHomeHighlights('heroTitleHighlights', value)}
                rows={3}
              />
              <TextareaField
                label="Sous-titre"
                value={templatesDraft.siteHome.heroSubtitle}
                onChange={(value) => updateSiteHome('heroSubtitle', value)}
                rows={4}
              />
              <div className="grid gap-4 md:grid-cols-2">
                <Field
                  label="Surtitre du bloc catégories"
                  value={templatesDraft.siteHome.domainsEyebrow}
                  onChange={(value) => updateSiteHome('domainsEyebrow', value)}
                />
                <Field
                  label="Titre du bloc catégories"
                  value={templatesDraft.siteHome.domainsTitle}
                  onChange={(value) => updateSiteHome('domainsTitle', value)}
                />
              </div>
            </AdminCard>
          </div>
        ) : null}

        {activeTab === 'why' ? (
          <div className="space-y-4">
            <AdminCard title='Section "Pourquoi"'>
              <Field label="Surtitre" value={templatesDraft.siteHome.whyEyebrow} onChange={(value) => updateSiteHome('whyEyebrow', value)} />
              <Field label="Titre" value={templatesDraft.siteHome.whyTitle} onChange={(value) => updateSiteHome('whyTitle', value)} />
              <TextareaField
                label="Texte"
                value={templatesDraft.siteHome.whyDescription}
                onChange={(value) => updateSiteHome('whyDescription', value)}
                rows={5}
              />
            </AdminCard>

            <AdminCard title="Visuel de la section">
                <ImageAssetField
                  label="Image"
                  value={templatesDraft.siteMedia.experiencePrimaryImage.url}
                  onSelect={(file) => {
                    void updateSiteMediaExperienceImage('experiencePrimaryImage', 'Image expérience principale importée.', file);
                  }}
                  onClear={() => clearSiteMediaExperienceImage('experiencePrimaryImage')}
                />
                <Field
                  label="Texte alternatif"
                  value={templatesDraft.siteMedia.experiencePrimaryImage.alt}
                  onChange={(value) => {
                    setTemplatesDraft((current) => ({
                      ...current,
                      siteMedia: {
                        ...current.siteMedia,
                        experiencePrimaryImage: {
                          ...current.siteMedia.experiencePrimaryImage,
                          alt: value,
                        },
                      },
                    }));
                  }}
                />
            </AdminCard>
          </div>
        ) : null}

        {activeTab === 'testimonials' ? (
          <div className="space-y-4">
            <AdminCard title="Indicateurs qualité">
              <div className="grid gap-4 md:grid-cols-2">
                <Field
                  label="Libellé de carte"
                  value={templatesDraft.siteResults.eyebrow}
                  onChange={(value) => updateSiteResults({ eyebrow: value })}
                />
                <Field
                  label="Mention de mise à jour"
                  value={templatesDraft.siteResults.updateLabel}
                  onChange={(value) => updateSiteResults({ updateLabel: value })}
                />
              </div>
              <HighlightEditorField
                label="Titre"
                value={templatesDraft.siteResults.title}
                onValueChange={(value) => updateSiteResults({ title: value })}
                highlights={templatesDraft.siteResults.titleHighlights}
                onHighlightsChange={(value) => updateSiteResults({ titleHighlights: value })}
                rows={3}
              />
              <TextareaField
                label="Sous-titre"
                value={templatesDraft.siteResults.description}
                onChange={(value) => updateSiteResults({ description: value })}
                rows={4}
              />
            </AdminCard>

            <div className="grid gap-4 xl:grid-cols-2">
              <AdminCard title="Satisfaction globale">
                <HighlightEditorField
                  label="Valeur"
                  value={templatesDraft.siteResults.satisfactionMetric.value}
                  onValueChange={(value) => updateSiteResultMetric('satisfactionMetric', { value })}
                  highlights={templatesDraft.siteResults.satisfactionMetric.valueHighlights}
                  onHighlightsChange={(value) =>
                    updateSiteResultMetric('satisfactionMetric', { valueHighlights: value })
                  }
                  rows={2}
                />
                <Field
                  label="Libellé"
                  value={templatesDraft.siteResults.satisfactionMetric.label}
                  onChange={(value) => updateSiteResultMetric('satisfactionMetric', { label: value })}
                />
                <TextareaField
                  label="Précision"
                  value={templatesDraft.siteResults.satisfactionMetric.helper}
                  onChange={(value) => updateSiteResultMetric('satisfactionMetric', { helper: value })}
                  rows={3}
                />
              </AdminCard>

              <AdminCard title="Personnes formées">
                <HighlightEditorField
                  label="Valeur"
                  value={templatesDraft.siteResults.trainedPeopleMetric.value}
                  onValueChange={(value) => updateSiteResultMetric('trainedPeopleMetric', { value })}
                  highlights={templatesDraft.siteResults.trainedPeopleMetric.valueHighlights}
                  onHighlightsChange={(value) =>
                    updateSiteResultMetric('trainedPeopleMetric', { valueHighlights: value })
                  }
                  rows={2}
                />
                <Field
                  label="Libellé"
                  value={templatesDraft.siteResults.trainedPeopleMetric.label}
                  onChange={(value) => updateSiteResultMetric('trainedPeopleMetric', { label: value })}
                />
                <TextareaField
                  label="Précision"
                  value={templatesDraft.siteResults.trainedPeopleMetric.helper}
                  onChange={(value) => updateSiteResultMetric('trainedPeopleMetric', { helper: value })}
                  rows={3}
                />
              </AdminCard>
            </div>

            {templatesDraft.siteResults.testimonials.map((testimonial, index) => (
              <div key={`testimonial-${index}`} className="zone-panel zone-panel-slate p-5 space-y-4">
                <p className="text-xs font-medium uppercase tracking-[0.18em] text-[var(--tx-4)]">Témoignage {index + 1}</p>
                <TextareaField
                  label="Citation"
                  value={testimonial.quote}
                  onChange={(value) => updateTestimonial(index, { quote: value })}
                  rows={4}
                />
                <div className="grid gap-4 md:grid-cols-2">
                  <Field
                    label="Auteur"
                    value={testimonial.author}
                    onChange={(value) => updateTestimonial(index, { author: value })}
                  />
                  <Field
                    label="Fonction"
                    value={testimonial.role}
                    onChange={(value) => updateTestimonial(index, { role: value })}
                  />
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {activeTab === 'events' ? (
          <div className="space-y-4">
            <AdminCard title="Évènement principal">
              <SelectField
                label="Afficher la page Évènements"
                value={templatesDraft.siteEvent.isVisible === false ? 'hidden' : 'visible'}
                onChange={(value) =>
                  setTemplatesDraft((current) => ({
                    ...current,
                    siteEvent: {
                      ...current.siteEvent,
                      isVisible: value !== 'hidden',
                    },
                  }))
                }
                options={[
                  { value: 'visible', label: 'Oui, la page est visible' },
                  { value: 'hidden', label: 'Non, masquer la page et son lien' },
                ]}
              />
              <div className="grid gap-4 md:grid-cols-2">
                <Field
                  label="Surtitre"
                  value={templatesDraft.siteEvent.eyebrow}
                  onChange={(value) =>
                    setTemplatesDraft((current) => ({
                      ...current,
                      siteEvent: { ...current.siteEvent, eyebrow: value },
                    }))
                  }
                />
              </div>
              <HighlightEditorField
                label="Titre"
                value={templatesDraft.siteEvent.title}
                onValueChange={(value) =>
                  setTemplatesDraft((current) => ({
                    ...current,
                    siteEvent: { ...current.siteEvent, title: value },
                  }))
                }
                highlights={templatesDraft.siteEvent.titleHighlights}
                onHighlightsChange={(value) =>
                  setTemplatesDraft((current) => ({
                    ...current,
                    siteEvent: { ...current.siteEvent, titleHighlights: value },
                  }))
                }
              />
              <div className="grid gap-4 md:grid-cols-2">
                <Field
                  label="Date"
                  value={templatesDraft.siteEvent.dateLabel}
                  onChange={(value) =>
                    setTemplatesDraft((current) => ({
                      ...current,
                      siteEvent: { ...current.siteEvent, dateLabel: value },
                    }))
                  }
                />
                <Field
                  label="Contexte"
                  value={templatesDraft.siteEvent.contextLabel}
                  onChange={(value) =>
                    setTemplatesDraft((current) => ({
                      ...current,
                      siteEvent: { ...current.siteEvent, contextLabel: value },
                    }))
                  }
                />
              </div>
              <TextareaField
                label="Texte d introduction"
                value={templatesDraft.siteEvent.description}
                onChange={(value) =>
                  setTemplatesDraft((current) => ({
                    ...current,
                    siteEvent: { ...current.siteEvent, description: value },
                  }))
                }
                rows={5}
              />
              <TextareaField
                label="Texte principal"
                value={templatesDraft.siteEvent.featuredText}
                onChange={(value) =>
                  setTemplatesDraft((current) => ({
                    ...current,
                    siteEvent: { ...current.siteEvent, featuredText: value },
                  }))
                }
                rows={5}
              />
              <div className="grid gap-4 md:grid-cols-2">
                <Field
                  label="Libellé du lien"
                  value={templatesDraft.siteEvent.linkLabel}
                  onChange={(value) =>
                    setTemplatesDraft((current) => ({
                      ...current,
                      siteEvent: { ...current.siteEvent, linkLabel: value },
                    }))
                  }
                />
                <Field
                  label="URL"
                  value={templatesDraft.siteEvent.linkUrl}
                  onChange={(value) =>
                    setTemplatesDraft((current) => ({
                      ...current,
                      siteEvent: { ...current.siteEvent, linkUrl: value },
                    }))
                  }
                />
              </div>
            </AdminCard>

            <AdminCard title="Image principale">
              <ImageAssetField
                label="Image"
                value={templatesDraft.siteEvent.heroImage.url}
                onSelect={(file) => {
                  void updateSiteEventHeroImage(file);
                }}
                onClear={clearSiteEventHeroImage}
              />
              <Field
                label="Texte alternatif"
                value={templatesDraft.siteEvent.heroImage.alt}
                onChange={(value) =>
                  setTemplatesDraft((current) => ({
                    ...current,
                    siteEvent: {
                      ...current.siteEvent,
                      heroImage: { ...current.siteEvent.heroImage, alt: value },
                    },
                  }))
                }
              />
            </AdminCard>

            <div className="grid gap-4 xl:grid-cols-2">
              {templatesDraft.siteEvent.supportingImages.map((image, index) => (
                <AdminCard key={`supporting-${index}`} title={`Vue complémentaire ${index + 1}`}>
                  <ImageAssetField
                    label="Image"
                    value={image.url}
                    onSelect={(file) => {
                      void updateSiteEventSupportingImage(index, file);
                    }}
                    onClear={() => clearSiteEventSupportingImage(index)}
                  />
                  <Field
                    label="Texte alternatif"
                    value={image.alt}
                    onChange={(value) => updateSupportingImage(index, { alt: value })}
                  />
                  <Field
                    label="Surtitre"
                    value={image.eyebrow ?? ''}
                    onChange={(value) => updateSupportingImage(index, { eyebrow: value })}
                  />
                  <TextareaField
                    label="Texte"
                    value={image.caption ?? ''}
                    onChange={(value) => updateSupportingImage(index, { caption: value })}
                    rows={4}
                  />
                </AdminCard>
              ))}
            </div>

            <div className="space-y-4">
              {templatesDraft.siteEvent.historyItems.map((item, index) => (
                <div key={`history-${index}`} className="zone-panel zone-panel-slate p-5 space-y-4">
                  <p className="text-xs font-medium uppercase tracking-[0.18em] text-[var(--tx-4)]">Évènement passé {index + 1}</p>
                  <div className="grid gap-4 md:grid-cols-2">
                    <Field label="Titre" value={item.title} onChange={(value) => updateHistoryItem(index, { title: value })} />
                    <Field
                      label="Date"
                      value={item.dateLabel}
                      onChange={(value) => updateHistoryItem(index, { dateLabel: value })}
                    />
                  </div>
                  <Field
                    label="Contexte"
                    value={item.contextLabel}
                    onChange={(value) => updateHistoryItem(index, { contextLabel: value })}
                  />
                  <TextareaField
                    label="Texte"
                    value={item.description}
                    onChange={(value) => updateHistoryItem(index, { description: value })}
                    rows={4}
                  />
                  <div className="grid gap-4 md:grid-cols-2">
                    <Field
                      label="Libellé du lien"
                      value={item.linkLabel}
                      onChange={(value) => updateHistoryItem(index, { linkLabel: value })}
                    />
                    <Field label="URL" value={item.linkUrl} onChange={(value) => updateHistoryItem(index, { linkUrl: value })} />
                  </div>
                  <ImageAssetField
                    label="Image"
                    value={item.image.url}
                    onSelect={(file) => {
                      void updateSiteEventHistoryImage(index, file);
                    }}
                    onClear={() => clearSiteEventHistoryImage(index)}
                  />
                  <Field
                    label="Texte alternatif"
                    value={item.image.alt}
                    onChange={(value) => updateHistoryImage(index, { alt: value })}
                  />
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {activeTab === 'contact' ? (
          <div className="space-y-4">
            <AdminCard title="Bloc bas de page">
              <Field
                label="Surtitre"
                value={templatesDraft.siteHome.contactEyebrow}
                onChange={(value) => updateSiteHome('contactEyebrow', value)}
              />
              <HighlightEditorField
                label="Titre"
                value={templatesDraft.siteHome.contactTitle}
                onValueChange={(value) => updateSiteHome('contactTitle', value)}
                highlights={templatesDraft.siteHome.contactTitleHighlights}
                onHighlightsChange={(value) => updateSiteHomeHighlights('contactTitleHighlights', value)}
                rows={3}
              />
              <TextareaField
                label="Texte"
                value={templatesDraft.siteHome.contactDescription}
                onChange={(value) => updateSiteHome('contactDescription', value)}
                rows={4}
              />
            </AdminCard>

            <AdminCard title="Coordonnées de footer">
              <div className="grid gap-4 md:grid-cols-2">
                <Field
                  label="Adresse e-mail"
                  value={templatesDraft.siteHome.contactEmail}
                  onChange={(value) => updateSiteHome('contactEmail', value)}
                />
                <Field
                  label="Téléphone"
                  value={templatesDraft.siteHome.contactPhone}
                  onChange={(value) => updateSiteHome('contactPhone', value)}
                />
              </div>
            </AdminCard>

            <AdminCard title="Mentions légales et RGPD">
              <div className="grid gap-4 md:grid-cols-2">
                <Field
                  label="Nom de la structure éditrice"
                  value={templatesDraft.siteHome.legalEntityName}
                  onChange={(value) => updateSiteHome('legalEntityName', value)}
                />
                <Field
                  label="Adresse postale"
                  value={templatesDraft.siteHome.legalEntityAddress}
                  onChange={(value) => updateSiteHome('legalEntityAddress', value)}
                />
                <Field
                  label="Directeur de la publication"
                  value={templatesDraft.siteHome.legalPublicationDirector}
                  onChange={(value) => updateSiteHome('legalPublicationDirector', value)}
                />
                <Field
                  label="Contact RGPD"
                  value={templatesDraft.siteHome.legalPrivacyEmail}
                  onChange={(value) => updateSiteHome('legalPrivacyEmail', value)}
                />
                <Field
                  label="Hébergeur"
                  value={templatesDraft.siteHome.legalHostingProvider}
                  onChange={(value) => updateSiteHome('legalHostingProvider', value)}
                />
                <Field
                  label="Téléphone de l'hébergeur"
                  value={templatesDraft.siteHome.legalHostingPhone}
                  onChange={(value) => updateSiteHome('legalHostingPhone', value)}
                />
              </div>
              <TextareaField
                label="Adresse de l'hébergeur"
                value={templatesDraft.siteHome.legalHostingAddress}
                onChange={(value) => updateSiteHome('legalHostingAddress', value)}
                rows={3}
              />
            </AdminCard>
          </div>
        ) : null}
      </form>
    </section>
  );
}
