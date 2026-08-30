import { Dispatch, SetStateAction } from 'react';
import { AdminTemplates, DocumentFamily, DocumentLifecycleStage, DocumentOutputAction, DocumentSourceKind, DocumentSubcategory } from '../../types';
import { DocumentFormState, FeedbackState, ProgramFormState } from './adminTypes';
import {
  DOCUMENT_UPLOAD_MAX_SIZE,
  getDefaultDocumentSubcategory,
  PROGRAM_IMAGE_UPLOAD_MAX_SIZE,
  getDefaultQuestionnaireStage,
  getDefaultUsageStagesForSubcategory,
  isQuestionnaireDocumentSubcategory,
  orderOutputActions,
  orderUsageStages,
  readFileAsDataUrl,
} from './adminPageUtils';

interface UseAdminTemplateActionsInput {
  onTemplatesSave: (
    templates: AdminTemplates
  ) => Promise<{ ok: true; message: string; templates: AdminTemplates } | { ok: false; message: string }>;
  setTemplatesDraft: Dispatch<SetStateAction<AdminTemplates>>;
  setDocumentForm: Dispatch<SetStateAction<DocumentFormState>>;
  setProgramForm: Dispatch<SetStateAction<ProgramFormState>>;
  setFeedback: (feedback: FeedbackState | null) => void;
}

export function useAdminTemplateActions({
  onTemplatesSave,
  setTemplatesDraft,
  setDocumentForm,
  setProgramForm,
  setFeedback,
}: UseAdminTemplateActionsInput) {
  const persistTemplates = async (
    nextTemplates: AdminTemplates,
    message: string,
    tone: FeedbackState['tone'] = 'success'
  ) => {
    setTemplatesDraft(nextTemplates);
    const result = await onTemplatesSave(nextTemplates);

    if (!result.ok) {
      setFeedback({ tone: 'error', message: result.message });
      return false;
    }

    setTemplatesDraft(result.templates);
    setFeedback({ tone, message });
    return true;
  };

  const updateDocumentFamily = (family: DocumentFamily) => {
    const subcategory = getDefaultDocumentSubcategory(family);

    setDocumentForm((current) => ({
      ...current,
      family,
      subcategory,
      externalUrl: isQuestionnaireDocumentSubcategory(subcategory) ? current.externalUrl : '',
      questionnaireStage: getDefaultQuestionnaireStage(subcategory),
      usageStages: getDefaultUsageStagesForSubcategory(subcategory),
    }));
  };

  const updateDocumentSubcategory = (subcategory: DocumentSubcategory) => {
    setDocumentForm((current) => ({
      ...current,
      subcategory,
      externalUrl: isQuestionnaireDocumentSubcategory(subcategory) ? current.externalUrl : '',
      questionnaireStage: getDefaultQuestionnaireStage(subcategory),
      sourceFileKind:
        subcategory === 'day_of_candidate_forms' && !current.sourceFileKind
          ? 'tablet_candidate_pdf'
          : current.sourceFileKind,
      usageStages: getDefaultUsageStagesForSubcategory(subcategory),
    }));
  };

  const updateDocumentSourceKind = (sourceFileKind: DocumentSourceKind | '') => {
    setDocumentForm((current) => {
      const outputActions =
        sourceFileKind === 'fillable_pdf'
          ? orderOutputActions(Array.from(new Set([...current.outputActions, 'generate_pdf' as const])))
          : current.outputActions;
      const usageStages =
        sourceFileKind === 'tablet_candidate_pdf'
          ? orderUsageStages(Array.from(new Set([...current.usageStages, 'day_of_training' as const])))
          : current.usageStages;

      return {
        ...current,
        sourceFileKind,
        outputActions,
        usageStages,
      };
    });
  };

  const toggleDocumentUsageStage = (stage: DocumentLifecycleStage) => {
    setDocumentForm((current) => {
      const usageStages = current.usageStages.includes(stage)
        ? current.usageStages.filter((item) => item !== stage)
        : [...current.usageStages, stage];

      return {
        ...current,
        usageStages: orderUsageStages(usageStages),
      };
    });
  };

  const toggleDocumentOutputAction = (action: DocumentOutputAction) => {
    setDocumentForm((current) => {
      const outputActions = current.outputActions.includes(action)
        ? current.outputActions.filter((item) => item !== action)
        : [...current.outputActions, action];

      return {
        ...current,
        outputActions: orderOutputActions(outputActions),
      };
    });
  };

  const updateDocumentSourceFile = async (file: File | null) => {
    if (!file) {
      return;
    }

    if (file.size > DOCUMENT_UPLOAD_MAX_SIZE) {
      setFeedback({
        tone: 'error',
        message:
          'Le fichier est trop lourd pour le stockage local de demonstration. Limite actuelle : 8 Mo par document.',
      });
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      const defaultTitle = file.name.replace(/\.[^.]+$/, '');
      setDocumentForm((current) => ({
        ...current,
        title: current.title || defaultTitle,
        sourceFileUrl: dataUrl,
        sourceFileName: file.name,
        sourceFileMimeType: file.type || 'application/octet-stream',
        sourceFileSize: file.size,
        sourceFileKind:
          current.sourceFileKind ||
          (current.subcategory === 'day_of_candidate_forms' ? 'tablet_candidate_pdf' : 'static_pdf'),
        usageStages:
          current.subcategory === 'day_of_candidate_forms'
            ? orderUsageStages(Array.from(new Set([...current.usageStages, 'day_of_training' as const])))
            : current.usageStages,
        content: current.content || 'Document source importe dans la base documentaire.',
      }));
      setFeedback({
        tone: 'success',
        message:
          'Document chargé. Enregistrez-le pour l’ajouter à la base documentaire.',
      });
    } catch {
      setFeedback({ tone: 'error', message: 'Impossible de lire le document selectionne.' });
    }
  };

  const clearDocumentSourceFile = () => {
    setDocumentForm((current) => ({
      ...current,
      sourceFileKind: '',
      sourceFileUrl: '',
      sourceFileName: '',
      sourceFileMimeType: '',
      sourceFileSize: 0,
      sourceMergeFields: '',
      sourceCandidateInputFields: '',
      sourceCandidateInputNote: '',
    }));
  };

  const updateProgramHeroImage = async (file: File | null) => {
    if (!file) {
      return;
    }

    if (!['image/png', 'image/jpeg'].includes(file.type)) {
      setFeedback({
        tone: 'error',
        message: 'Utilisez une photo au format PNG ou JPG pour l image de la fiche.',
      });
      return;
    }

    if (file.size > PROGRAM_IMAGE_UPLOAD_MAX_SIZE) {
      setFeedback({
        tone: 'error',
        message: "L'image est trop lourde pour un enregistrement fiable. Visez un PNG ou JPG inferieur a 1,5 Mo.",
      });
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      setProgramForm((current) => ({ ...current, heroImageUrl: dataUrl }));
      setFeedback({
        tone: 'success',
        message: "Photo importee dans la fiche. Enregistrez la fiche pour l envoyer sur le serveur.",
      });
    } catch {
      setFeedback({ tone: 'error', message: "Impossible de lire l'image selectionnee." });
    }
  };

  const updateTemplateAsset = async (
    key: 'centerSignatureDataUrl' | 'signatorySignatureDataUrl' | 'centerStampDataUrl',
    file: File | null
  ) => {
    if (!file) {
      return;
    }

    if (!['image/png', 'image/jpeg'].includes(file.type)) {
      setFeedback({
        tone: 'error',
        message: 'Utilisez une signature ou un tampon au format PNG ou JPG pour permettre l injection dans les PDF.',
      });
      return;
    }

    if (file.size > 1_500_000) {
      setFeedback({
        tone: 'error',
        message: "L'image est trop lourde pour un enregistrement fiable. Visez un PNG ou JPG inferieur a 1,5 Mo.",
      });
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      setTemplatesDraft((current) => ({ ...current, [key]: dataUrl }));
      setFeedback({
        tone: 'success',
        message:
          key === 'centerSignatureDataUrl'
            ? 'En-tête du centre importé. Pensez à enregistrer les canevas.'
            : key === 'signatorySignatureDataUrl'
              ? 'Signature du signataire importee. Pensez a enregistrer les parametres.'
            : 'Tampon du centre importe. Pensez a enregistrer les canevas.',
      });
    } catch {
      setFeedback({ tone: 'error', message: "Impossible de lire l'image selectionnee." });
    }
  };

  const clearTemplateAsset = (key: 'centerSignatureDataUrl' | 'signatorySignatureDataUrl' | 'centerStampDataUrl') => {
    setTemplatesDraft((current) => ({ ...current, [key]: '' }));
  };

  const updateSiteMediaUpload = async (
    applyUpdate: (dataUrl: string) => void,
    successMessage: string,
    file: File | null
  ) => {
    if (!file) {
      return;
    }

    if (!['image/png', 'image/jpeg'].includes(file.type)) {
      setFeedback({
        tone: 'error',
        message: 'Utilisez une image au format PNG ou JPG pour les médias du site.',
      });
      return;
    }

    if (file.size > PROGRAM_IMAGE_UPLOAD_MAX_SIZE) {
      setFeedback({
        tone: 'error',
        message: "L'image est trop lourde pour un enregistrement fiable. Visez un PNG ou JPG inferieur a 1,5 Mo.",
      });
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      applyUpdate(dataUrl);
      setFeedback({
        tone: 'success',
        message: successMessage,
      });
    } catch {
      setFeedback({ tone: 'error', message: "Impossible de lire l'image selectionnee." });
    }
  };

  const updateSiteMediaCarouselImage = async (index: number, file: File | null) => {
    await updateSiteMediaUpload(
      (dataUrl) =>
        setTemplatesDraft((current) => ({
          ...current,
          siteMedia: {
            ...current.siteMedia,
            landingCarouselImages: current.siteMedia.landingCarouselImages.map((image, imageIndex) =>
              imageIndex === index ? { ...image, url: dataUrl } : image
            ),
          },
        })),
      `Visuel ${index + 1} du carrousel importé. Pensez à enregistrer les médias du site.`,
      file
    );
  };

  const clearSiteMediaCarouselImage = (index: number) => {
    setTemplatesDraft((current) => ({
      ...current,
      siteMedia: {
        ...current.siteMedia,
        landingCarouselImages: current.siteMedia.landingCarouselImages.map((image, imageIndex) =>
          imageIndex === index ? { ...image, url: '' } : image
        ),
      },
    }));
  };

  const updateSiteMediaAsset = async (
    key: 'headerLogoUrl' | 'headerBackgroundImageUrl' | 'checkInWelcomeLogoUrl',
    successMessage: string,
    file: File | null
  ) => {
    await updateSiteMediaUpload(
      (dataUrl) =>
        setTemplatesDraft((current) => ({
          ...current,
          siteMedia: {
            ...current.siteMedia,
            [key]: dataUrl,
          },
        })),
      successMessage,
      file
    );
  };

  const clearSiteMediaAsset = (key: 'headerLogoUrl' | 'headerBackgroundImageUrl' | 'checkInWelcomeLogoUrl') => {
    setTemplatesDraft((current) => ({
      ...current,
      siteMedia: {
        ...current.siteMedia,
        [key]: '',
      },
    }));
  };

  const updateSiteMediaExperienceImage = async (
    key: 'experiencePrimaryImage' | 'experienceSecondaryImage',
    successMessage: string,
    file: File | null
  ) => {
    await updateSiteMediaUpload(
      (dataUrl) =>
        setTemplatesDraft((current) => ({
          ...current,
          siteMedia: {
            ...current.siteMedia,
            [key]: {
              ...current.siteMedia[key],
              url: dataUrl,
            },
          },
        })),
      successMessage,
      file
    );
  };

  const clearSiteMediaExperienceImage = (key: 'experiencePrimaryImage' | 'experienceSecondaryImage') => {
    setTemplatesDraft((current) => ({
      ...current,
      siteMedia: {
        ...current.siteMedia,
        [key]: {
          ...current.siteMedia[key],
          url: '',
        },
      },
    }));
  };

  const updateSiteEventHeroImage = async (file: File | null) => {
    await updateSiteMediaUpload(
      (dataUrl) =>
        setTemplatesDraft((current) => ({
          ...current,
          siteEvent: {
            ...current.siteEvent,
            heroImage: {
              ...current.siteEvent.heroImage,
              url: dataUrl,
            },
          },
        })),
      'Image principale de la page Evènements importée. Pensez à enregistrer les médias du site.',
      file
    );
  };

  const clearSiteEventHeroImage = () => {
    setTemplatesDraft((current) => ({
      ...current,
      siteEvent: {
        ...current.siteEvent,
        heroImage: {
          ...current.siteEvent.heroImage,
          url: '',
        },
      },
    }));
  };

  const updateSiteEventSupportingImage = async (index: number, file: File | null) => {
    await updateSiteMediaUpload(
      (dataUrl) =>
        setTemplatesDraft((current) => ({
          ...current,
          siteEvent: {
            ...current.siteEvent,
            supportingImages: current.siteEvent.supportingImages.map((image, imageIndex) =>
              imageIndex === index ? { ...image, url: dataUrl } : image
            ),
          },
        })),
      `Visuel complémentaire ${index + 1} de la page Evènements importé. Pensez à enregistrer les médias du site.`,
      file
    );
  };

  const clearSiteEventSupportingImage = (index: number) => {
    setTemplatesDraft((current) => ({
      ...current,
      siteEvent: {
        ...current.siteEvent,
        supportingImages: current.siteEvent.supportingImages.map((image, imageIndex) =>
          imageIndex === index ? { ...image, url: '' } : image
        ),
      },
    }));
  };

  const updateSiteEventHistoryImage = async (index: number, file: File | null) => {
    await updateSiteMediaUpload(
      (dataUrl) =>
        setTemplatesDraft((current) => ({
          ...current,
          siteEvent: {
            ...current.siteEvent,
            historyItems: current.siteEvent.historyItems.map((item, itemIndex) =>
              itemIndex === index
                ? {
                    ...item,
                    image: {
                      ...item.image,
                      url: dataUrl,
                    },
                  }
                : item
            ),
          },
        })),
      `Visuel de l'historique ${index + 1} importé. Pensez à enregistrer les médias du site.`,
      file
    );
  };

  const clearSiteEventHistoryImage = (index: number) => {
    setTemplatesDraft((current) => ({
      ...current,
      siteEvent: {
        ...current.siteEvent,
        historyItems: current.siteEvent.historyItems.map((item, itemIndex) =>
          itemIndex === index
            ? {
                ...item,
                image: {
                  ...item.image,
                  url: '',
                },
              }
            : item
        ),
      },
    }));
  };

  return {
    persistTemplates,
    updateDocumentFamily,
    updateDocumentSubcategory,
    updateDocumentSourceKind,
    toggleDocumentUsageStage,
    toggleDocumentOutputAction,
    updateDocumentSourceFile,
    clearDocumentSourceFile,
    updateProgramHeroImage,
    updateTemplateAsset,
    clearTemplateAsset,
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
  };
}
