import { AlertCircle, CheckCircle, Minus, Plus, Users, X } from 'lucide-react';
import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import { fetchServerCurrentUserAccount } from '../lib/api';
import { createClientId } from '../lib/id';
import { getRoleOptions, SITE_OPTIONS } from '../lib/options';
import { getSiteVariantConfig, isSoireesVariant } from '../lib/siteVariant';
import {
  getAccessibleSessionsForSite,
  getDisplaySeatAvailability,
  getNextSessionForSite,
} from '../lib/siteVariantTraining';
import PrivacyNoticePanel from './PrivacyNoticePanel';
import {
  RegistrationParticipant,
  RegistrationRecord,
  TrainingProgram,
  UserAccountDetails,
  UserSession,
  VisitorProfile,
  WorkflowStatus,
} from '../types';

interface Props {
  program: TrainingProgram;
  profile: VisitorProfile;
  userSession: UserSession | null;
  initialSessionId?: string;
  onClose: () => void;
  onSubmit: (
    record: RegistrationRecord
  ) => Promise<{ ok: true; message: string } | { ok: false; message: string }>;
  adminSession?: import('../types').AdminSession | null;
}

const emptyParticipant: RegistrationParticipant = {
  firstName: '',
  lastName: '',
  email: '',
  role: '',
  site: '',
  service: '',
};

function areProfilesEqual(left: VisitorProfile | null | undefined, right: VisitorProfile | null | undefined) {
  if (!left || !right) {
    return false;
  }

  return (
    left.organization === right.organization &&
    left.discipline === right.discipline &&
    left.isManager === right.isManager &&
    left.isIntern === right.isIntern
  );
}

export default function InscriptionModal({
  program,
  profile,
  userSession,
  initialSessionId,
  onClose,
  onSubmit,
  adminSession,
}: Props & { adminSession?: import('../types').AdminSession | null }) {
  const overlayRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overlay = overlayRef.current;
    if (!overlay) return;
    const siblings = Array.from(document.body.children).filter((element): element is HTMLElement => element instanceof HTMLElement && element !== overlay && !element.contains(overlay));
    const previousInert = siblings.map((element) => element.inert);
    siblings.forEach((element) => { element.inert = true; });
    const selector = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]';
    const getFocusable = () => Array.from(overlay.querySelectorAll<HTMLElement>(selector)).filter((element) => element.getClientRects().length > 0);
    getFocusable()[0]?.focus();
    const containFocus = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const items = getFocusable();
      const first = items[0]; const last = items[items.length - 1];
      if (!first) { event.preventDefault(); overlay.focus(); return; }
      if (event.shiftKey && (document.activeElement === first || !overlay.contains(document.activeElement))) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !overlay.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', containFocus);
    return () => {
      document.removeEventListener('keydown', containFocus);
      siblings.forEach((element, index) => { element.inert = previousInert[index]; });
      if (previous?.isConnected) previous.focus();
    };
  }, []);
  const location = useLocation();
  const siteConfig = getSiteVariantConfig();
  const isSoireesSite = isSoireesVariant();
  const isAdminMode = Boolean(adminSession?.role === 'admin' || adminSession?.role === 'secretary');
  const allowsGuestRegistration = isSoireesSite && !isAdminMode;
  const effectiveProfile = useMemo<VisitorProfile>(
    () =>
      isAdminMode && (!profile || !profile.organization)
        ? {
            organization: 'ghef' as const,
            discipline: 'paramedical' as const,
            isIntern: false,
            isManager: true,
          }
        : profile,
    [isAdminMode, profile]
  );

  const accessibleSessions = useMemo(() => {
    return getAccessibleSessionsForSite(program, effectiveProfile);
  }, [effectiveProfile, program]);
  const loginRouteTarget = useMemo(
    () => ({
      pathname: '/compte',
      search: `?returnTo=${encodeURIComponent(`${location.pathname}${location.search}${location.hash}`)}`,
    }),
    [location.hash, location.pathname, location.search]
  );

  const defaultSession =
    accessibleSessions.find((session) => session.id === initialSessionId) ??
    getNextSessionForSite(program, effectiveProfile) ??
    accessibleSessions[0] ??
    null;
  const [sessionId, setSessionId] = useState(defaultSession?.id ?? '');
  const [requesterName, setRequesterName] = useState(isAdminMode ? '' : (userSession?.fullName ?? ''));
  const [requesterEmail, setRequesterEmail] = useState(userSession?.email ?? '');
  const [requesterPhone, setRequesterPhone] = useState('');
  const [requesterService, setRequesterService] = useState('');
  const [requesterSite, setRequesterSite] = useState('');
  const [managerName, setManagerName] = useState('');
  const [managerEmail, setManagerEmail] = useState('');
  const [registrationMode, setRegistrationMode] = useState<'self' | 'team'>('self');
  const [serviceHeadEmail, setServiceHeadEmail] = useState('');
  const [poleHeadEmail, setPoleHeadEmail] = useState('');
  const [headValidationConfirmed, setHeadValidationConfirmed] = useState(false);
  const [selfParticipantRole, setSelfParticipantRole] = useState('');
  const [participants, setParticipants] = useState<RegistrationParticipant[]>([{ ...emptyParticipant }]);
  const [accountDetails, setAccountDetails] = useState<UserAccountDetails | null>(null);
  const [error, setError] = useState('');
  const [toastMessage, setToastMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isGhef = effectiveProfile.organization === 'ghef';
  const isExternal = effectiveProfile.organization === 'external';
  const isMedical = effectiveProfile.discipline === 'medical';
  const isParamedical = effectiveProfile.discipline === 'paramedical';
  const requiresGhefLocationFields = isGhef;

  const selectedSession = accessibleSessions.find((session) => session.id === sessionId) ?? defaultSession;
  const currentSeat = selectedSession ? getDisplaySeatAvailability(selectedSession, effectiveProfile) : null;

  const isGhefParamedical = isGhef && isParamedical;
  const needsManagerApproval = isGhefParamedical && !effectiveProfile.isManager;
  const canRegisterSeveral = isParamedical && effectiveProfile.isManager;
  const isSelfRegistration = !canRegisterSeveral || registrationMode === 'self';
  const requiresMedicalAcknowledgement = isGhef && isMedical;
  const requesterSiteRequired = isGhef || isMedical;
  const requesterServiceRequired = isGhef || isMedical;
  const requesterSiteLabel = isGhef ? "Site d'exercice GHEF" : "Lieu / site d'exercice";
  const requesterServiceLabel = isMedical ? 'Spécialité / fonction médicale' : isGhef ? 'Service GHEF' : 'Service / structure';
  const requesterSiteHint = isExternal ? 'Saisissez votre établissement ou lieu d exercice.' : '';
  const requesterServiceHint =
    isExternal && isParamedical
      ? 'Optionnel pour une inscription individuelle hors GHEF.'
      : isExternal && isMedical
        ? 'Requis pour identifier votre spécialité médicale.'
        : '';
  const participantSiteRequired = canRegisterSeveral;
  const participantServiceRequired = canRegisterSeveral;
  const participantSiteLabel = isGhef ? 'Site GHEF' : 'Lieu / site';
  const participantSiteHint = isExternal ? 'Ne pas utiliser les sites GHEF ; saisissez le site réel.' : '';
  const participantServiceLabel = isMedical ? 'Spécialité / fonction médicale' : isGhef ? 'Service GHEF' : 'Service / structure';
  const participantRoleLabel = isMedical ? 'Fonction / spécialité médicale' : 'Fonction';

  const registrationStatus: WorkflowStatus = needsManagerApproval
    ? 'pending_manager_approval'
    : 'confirmed';
  const roleOptions = getRoleOptions(effectiveProfile.discipline);
  const hasProfileMismatch = Boolean(
    accountDetails?.professionalProfile && !areProfilesEqual(accountDetails.professionalProfile, effectiveProfile)
  );

  const deriveParticipantFromRequester = () => {
    const trimmedName = requesterName.trim();
    const [firstNamePart = '', ...lastNameParts] = trimmedName.split(/\s+/).filter(Boolean);

    return {
      firstName: firstNamePart,
      lastName: lastNameParts.join(' '),
      email: requesterEmail.trim(),
      role: selfParticipantRole,
      site: requesterSite.trim(),
      service: requesterService.trim(),
    } satisfies RegistrationParticipant;
  };

  const updateParticipant = (
    index: number,
    field: keyof RegistrationParticipant,
    value: string
  ) => {
    setParticipants((current) =>
      current.map((participant, participantIndex) =>
        participantIndex === index ? { ...participant, [field]: value } : participant
      )
    );
  };

  const addParticipant = () => {
    if (currentSeat && participants.length >= currentSeat.available) {
      setError(`Seulement ${currentSeat.available} place(s) restent disponibles pour ce statut.`);
      return;
    }

    setParticipants((current) => [...current, { ...emptyParticipant, service: requesterService, site: requesterSite }]);
  };

  const removeParticipant = (index: number) => {
    setParticipants((current) => current.filter((_, participantIndex) => participantIndex !== index));
  };

  const workflowMessage = needsManagerApproval
    ? "La demande sera enregistrée en attente de validation du cadre. Elle n'actualisera les places restantes qu'une fois validée."
    : requiresMedicalAcknowledgement
      ? "L'inscription sera confirmée immédiatement dès lors que vous cochez la confirmation indiquant que le chef de service / pôle a bien été informé."
      : allowsGuestRegistration
        ? "L'inscription est enregistrée directement. Vous recevrez les informations utiles par e-mail sans création de compte préalable."
        : "L'inscription est enregistrée directement comme confirmée et actualise immédiatement les places restantes.";
  const preparationMessage = needsManagerApproval
    ? 'À préparer : les nom et e-mail de votre cadre référent.'
    : canRegisterSeveral
      ? 'Vous pouvez inscrire plusieurs professionnels dans la limite des places disponibles.'
      : requiresMedicalAcknowledgement
        ? 'À confirmer : votre chef de service ou pôle a été informé de votre inscription.'
        : isExternal
          ? 'À renseigner : votre établissement et votre fonction pour personnaliser le suivi.'
          : 'Vos coordonnées connues seront reprises automatiquement lorsque votre compte est complété.';
  const registrationTitle = isSoireesSite ? 'Inscription à la conférence' : 'Inscription à la formation';
  const unavailableTitle = isSoireesSite ? 'Inscription à la conférence indisponible' : 'Inscription indisponible';
  const itemLabel = siteConfig.catalogLabel.toLowerCase();

  useEffect(() => {
    setSessionId(defaultSession?.id ?? '');
  }, [defaultSession?.id]);

  useEffect(() => {
    if (!userSession) {
      return;
    }

    setRequesterName((current) => current || userSession.fullName);
    setRequesterEmail(userSession.email);
  }, [userSession]);

  useEffect(() => {
    if (!userSession) {
      setAccountDetails(null);
      return;
    }

    let isMounted = true;

    void fetchServerCurrentUserAccount()
      .then((account) => {
        if (!isMounted || !account) {
          return;
        }

        setAccountDetails(account);
        setRequesterName((current) => current || account.fullName || userSession.fullName);
        setRequesterEmail((current) => current || account.email || userSession.email);
        setRequesterPhone((current) => current || account.phone || '');
        setRequesterSite((current) => current || account.site || '');
        setRequesterService((current) => current || account.service || '');
      });

    return () => {
      isMounted = false;
    };
  }, [userSession]);

  useEffect(() => {
    if (!canRegisterSeveral) {
      return;
    }

    setParticipants((current) =>
      current.map((participant) => ({
        ...participant,
        site: participant.site || requesterSite,
        service: participant.service || requesterService,
      }))
    );
  }, [canRegisterSeveral, requesterService, requesterSite]);

  useEffect(() => {
    if (!toastMessage) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setToastMessage('');
      onClose();
    }, 3000);

    return () => window.clearTimeout(timeoutId);
  }, [onClose, toastMessage]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const previousPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;

    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }

    return () => {
      document.body.style.overflow = previousOverflow;
      document.body.style.paddingRight = previousPaddingRight;
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setToastMessage('');

    if (!selectedSession || !currentSeat) {
      setError('Aucune session accessible n’est disponible pour ce profil.');
      return;
    }

    if (!userSession && !allowsGuestRegistration) {
      setError('Merci de vous connecter ou de creer un compte avant de demander une inscription.');
      return;
    }

    if (!isSelfRegistration && participants.length > currentSeat.available) {
      setError(`Seulement ${currentSeat.available} place(s) restent disponibles pour ce statut.`);
      return;
    }

    if (needsManagerApproval && (!managerName.trim() || !managerEmail.trim())) {
      setError('Le nom et l’e-mail du cadre sont requis pour ce type de demande.');
      return;
    }

    if (requiresMedicalAcknowledgement && !headValidationConfirmed) {
      setError('Merci de confirmer que le chef de service / pôle a bien été informé.');
      return;
    }

    if (requiresMedicalAcknowledgement && (!serviceHeadEmail.trim() || !poleHeadEmail.trim())) {
      setError('Merci de renseigner les e-mails du chef de service et du chef de pôle.');
      return;
    }

    if (!requesterSite.trim() && requesterSiteRequired) {
      setError('Merci de renseigner votre lieu ou site d exercice.');
      return;
    }

    if (!requesterService.trim() && requesterServiceRequired) {
      setError(
        isMedical
          ? 'Merci de renseigner votre spécialité ou fonction médicale.'
          : 'Merci de renseigner votre service.'
      );
      return;
    }

    if (isSelfRegistration && !selfParticipantRole.trim()) {
      setError(
        isMedical
          ? 'Merci de renseigner votre spécialité ou fonction médicale pour finaliser la demande.'
          : 'Merci de renseigner votre fonction pour finaliser la demande.'
      );
      return;
    }

    if (!isSelfRegistration) {
      const invalidParticipant = participants.find(
        (participant) =>
          !participant.firstName.trim() ||
          !participant.lastName.trim() ||
          !participant.role.trim() ||
          (participantSiteRequired && !participant.site.trim()) ||
          (participantServiceRequired && !participant.service.trim())
      );

      if (invalidParticipant) {
        setError('Merci de renseigner tous les champs obligatoires pour chaque candidat.');
        return;
      }
    }

    setIsSubmitting(true);

    try {
      const effectiveParticipants = isSelfRegistration ? [deriveParticipantFromRequester()] : participants;

      const record: RegistrationRecord = {
        id: createClientId(),
        programId: program.id,
        sessionId: selectedSession.id,
        submittedAt: new Date().toISOString(),
        requesterUserId: userSession?.userId,
        profile: effectiveProfile,
        requesterName,
        requesterEmail,
        requesterPhone,
        requesterService,
        requesterSite,
        managerEmail: managerEmail || undefined,
        managerName: managerName || undefined,
        serviceHeadEmail: serviceHeadEmail || undefined,
        poleHeadEmail: poleHeadEmail || undefined,
        headValidationConfirmed,
        participants: effectiveParticipants,
        workflowStatus: registrationStatus,
      };

      const result = await onSubmit(record);

      if (!result.ok) {
        setError(result.message);
        return;
      }

      setToastMessage(result.message);
    } catch (caughtError) {
      const message =
        caughtError instanceof Error && caughtError.message
          ? caughtError.message
          : "Une erreur inattendue est survenue pendant l'enregistrement. Merci de réessayer.";
      console.error('Erreur inscription SIMGHEF', caughtError);
      setError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const canAddMoreParticipants = !isSelfRegistration && participants.length < (currentSeat?.available ?? 0);

  const content = (
    <div ref={overlayRef} tabIndex={-1}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[color:rgba(2,6,23,0.72)] p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      {toastMessage && (
        <div className="fixed right-4 top-24 z-[60] max-w-sm rounded-2xl border border-green-200 bg-[var(--card-bg)] px-5 py-4 text-sm text-[var(--badge-ok-tx)] shadow-2xl">
          <div className="flex items-start gap-3">
            <CheckCircle className="mt-0.5 h-5 w-5 shrink-0 text-green-700" />
            <div>
              <p className="font-bold">Action validée</p>
              <p className="mt-1">{toastMessage}</p>
            </div>
          </div>
        </div>
      )}
      {!selectedSession || !currentSeat ? (
        <div role="dialog" aria-modal="true" aria-labelledby="registration-unavailable-title" className="w-full max-w-xl rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)] shadow-2xl">
          <div className="flex items-start justify-between gap-4 border-b border-[var(--bd)] px-6 py-4">
            <div>
              <h3 id="registration-unavailable-title" className="text-xl font-bold text-[var(--tx-1)]">{unavailableTitle}</h3>
              <p className="mt-1 text-sm text-[var(--tx-3)]">{program.title}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-2 text-[var(--tx-3)] transition hover:bg-[var(--bg-raised)] hover:text-[var(--tx-2)]"
              aria-label="Fermer la fenêtre d’inscription"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="px-6 py-6">
            <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)] px-5 py-5 text-sm leading-7 text-[var(--tx-2)]">
              {allowsGuestRegistration
                ? `Aucune session exploitable n'a été trouvée pour cette ${itemLabel}. Merci de revenir au catalogue.`
                : `Aucune session exploitable n'a été trouvée pour ce profil sur cette ${itemLabel}. Merci de vérifier le profil sélectionné ou de revenir au catalogue.`}
            </div>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-hover)]"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      ) : (
      <div role="dialog" aria-modal="true" aria-labelledby="registration-title" className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)] shadow-2xl">
        <div className="flex items-start justify-between border-b border-[var(--bd)] bg-[var(--bg-surface)] px-6 py-4">
          <div>
            <h3 id="registration-title" className="text-2xl font-bold text-[var(--tx-1)]">{registrationTitle}</h3>
            <p className="mt-1 text-sm text-[var(--tx-3)]">{program.title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-[var(--tx-3)] transition hover:bg-[var(--bg-raised)] hover:text-[var(--tx-2)]"
            aria-label="Fermer la fenêtre d’inscription"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-6 py-6">
          {!userSession && !allowsGuestRegistration && (
            <div className="mb-6 rounded-lg border border-amber-200 bg-[var(--badge-warn-bg)] p-5 text-sm text-[var(--badge-warn-tx)]">
              <p className="font-semibold">Compte utilisateur requis</p>
              <p className="mt-2">
                Pour suivre vos inscriptions et demander une annulation si besoin, connectez-vous ou creez votre compte
                avant de poursuivre.
              </p>
              <Link
                to={loginRouteTarget}
                className="mt-4 inline-flex rounded-md bg-amber-600 px-4 py-2 font-semibold text-[var(--tx-1)] hover:bg-amber-700"
              >
                Aller a mon compte
              </Link>
            </div>
          )}

          {!userSession && allowsGuestRegistration && (
            <div className="mb-6 rounded-lg border border-sky-200 bg-[var(--badge-info-bg)] p-5 text-sm text-[var(--accent)]">
              <p className="font-semibold">Inscription sans compte</p>
              <p className="mt-2">
                Vous pouvez demander votre inscription à cette conférence directement depuis ce formulaire.
                Les informations pratiques vous seront envoyées par e-mail.
              </p>
            </div>
          )}

          <div className="mb-6 rounded-lg bg-[var(--badge-info-bg)] p-4 text-sm text-[var(--accent)]">
            <div className="flex items-center gap-2 font-semibold">
              <AlertCircle className="h-4 w-4" />
              Circuit d&apos;inscription
            </div>
            <p className="mt-2">{workflowMessage}</p>
            <p className="mt-3 border-t border-[var(--badge-info-bd)] pt-3 font-semibold">{preparationMessage}</p>
          </div>

          {hasProfileMismatch && (
            <div className="mb-6 rounded-lg border border-amber-200 bg-[var(--badge-warn-bg)] p-4 text-sm text-[var(--badge-warn-tx)]">
              Le profil choisi pour naviguer sur le site diffère de celui enregistré dans votre compte. Cette
              inscription suivra le profil actuellement choisi sur le site.
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            <section className="sticky top-0 z-10 rounded-xl border border-[var(--accent-border)] bg-[var(--bg-surface)] p-4 shadow-[0_12px_28px_rgba(2,6,23,0.18)]">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--accent)]">Votre parcours d’inscription</p>
                  <ol className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
                    <li className="rounded-full bg-[var(--badge-ok-bg)] px-3 py-1.5 text-[var(--badge-ok-tx)]">1. Session choisie</li>
                    <li className="rounded-full bg-[var(--badge-info-bg)] px-3 py-1.5 text-[var(--badge-info-tx)]">2. Coordonnées</li>
                    <li className="rounded-full bg-[var(--card-bg)] px-3 py-1.5 text-[var(--tx-2)]">3. Validation</li>
                  </ol>
                </div>
                <div className="rounded-lg bg-[var(--card-bg)] px-3 py-2 text-sm text-[var(--tx-2)]">
                  <p className="font-semibold text-[var(--tx-1)]">
                    {new Date(selectedSession.date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
                  </p>
                  <p className="mt-1">{selectedSession.site} · {currentSeat.available}/{currentSeat.total} places disponibles</p>
                </div>
              </div>
            </section>
            <section className="grid gap-4 md:grid-cols-2">
              <label className="text-sm font-medium text-[var(--tx-2)]">
                Session choisie
                <select
                  value={sessionId}
                  onChange={(event) => setSessionId(event.target.value)}
                  className="select dark-native-select mt-1 block w-full"
                >
                  {accessibleSessions.map((session) => {
                    const seat = getDisplaySeatAvailability(session, effectiveProfile);
                    return (
                      <option key={session.id} value={session.id}>
                        {new Date(session.date).toLocaleDateString('fr-FR')} · {session.site} · {seat?.available ?? 0}/
                        {seat?.total ?? 0} places
                      </option>
                    );
                  })}
                </select>
              </label>

              <div className="rounded-lg border border-[var(--bd)] bg-[var(--bg-raised)] p-4 text-sm text-[var(--tx-2)]">
                <p className="font-semibold text-[var(--tx-1)]">
                  {isSoireesSite ? 'Places disponibles pour cette conférence' : 'Places disponibles pour votre statut'}
                </p>
                <p className="mt-2">
                  {currentSeat.available} place(s) restantes sur {currentSeat.total}
                </p>
              </div>
            </section>

            {canRegisterSeveral && (
              <fieldset className="rounded-xl border border-[var(--accent-border)] bg-[var(--accent-subtle)] p-5">
                <legend className="px-1 text-lg font-semibold text-[var(--tx-1)]">Qui inscrivez-vous ?</legend>
                <p className="mt-1 text-sm leading-6 text-[var(--tx-2)]">Choisissez le mode d’inscription avant de renseigner les participants.</p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <label className={`cursor-pointer rounded-xl border p-4 transition ${registrationMode === 'self' ? 'border-[var(--accent)] bg-[var(--bg-surface)] ring-1 ring-[var(--accent)]' : 'border-[var(--bd)] bg-[var(--bg-surface)] hover:border-[var(--accent-border)]'}`}>
                    <input type="radio" name="registration-mode" value="self" checked={registrationMode === 'self'} onChange={() => setRegistrationMode('self')} className="sr-only" />
                    <span className="block font-semibold text-[var(--tx-1)]">Moi-même</span>
                    <span className="mt-1 block text-sm text-[var(--tx-3)]">Je participe à cette session.</span>
                  </label>
                  <label className={`cursor-pointer rounded-xl border p-4 transition ${registrationMode === 'team' ? 'border-[var(--accent)] bg-[var(--bg-surface)] ring-1 ring-[var(--accent)]' : 'border-[var(--bd)] bg-[var(--bg-surface)] hover:border-[var(--accent-border)]'}`}>
                    <input type="radio" name="registration-mode" value="team" checked={registrationMode === 'team'} onChange={() => setRegistrationMode('team')} className="sr-only" />
                    <span className="block font-semibold text-[var(--tx-1)]">Des agents</span>
                    <span className="mt-1 block text-sm text-[var(--tx-3)]">Je renseigne la liste des personnes à inscrire.</span>
                  </label>
                </div>
              </fieldset>
            )}

            <section className="rounded-lg border border-[var(--bd)] p-5">
              <h4 className="text-lg font-semibold text-[var(--tx-1)]">Demandeur</h4>
              {accountDetails && !allowsGuestRegistration && (
                <p className="mt-2 rounded-md bg-[var(--badge-ok-bg)] px-4 py-3 text-sm text-[var(--badge-ok-tx)]">
                  Les coordonnées connues dans votre compte ont été reprises automatiquement. Vous pouvez les ajuster
                  ici si nécessaire pour cette inscription.
                </p>
              )}
              {allowsGuestRegistration && (
                <p className="mt-2 rounded-md bg-[var(--badge-info-bg)] px-4 py-3 text-sm text-[var(--accent)]">
                  Renseignez ici les coordonnées de la personne qui demande l&apos;inscription et recevra les messages
                  liés à la conférence.
                </p>
              )}
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <Input label="Nom et prénom" value={requesterName} onChange={setRequesterName} required />
                <Input
                  label={allowsGuestRegistration ? 'E-mail de contact' : 'E-mail du compte'}
                  type="email"
                  value={requesterEmail}
                  onChange={setRequesterEmail}
                  readOnly={Boolean(userSession) && !allowsGuestRegistration}
                  required
                />
                <Input label="Téléphone" value={requesterPhone} onChange={setRequesterPhone} required />
                {requiresGhefLocationFields ? (
                  <SelectInput
                    label={requesterSiteLabel}
                    value={requesterSite}
                    onChange={setRequesterSite}
                    options={SITE_OPTIONS}
                    required
                  />
                ) : (
                  <Input
                    label={requesterSiteLabel}
                    value={requesterSite}
                    onChange={setRequesterSite}
                    hint={requesterSiteHint}
                    required={requesterSiteRequired}
                  />
                )}
                <Input
                  label={requesterServiceLabel}
                  value={requesterService}
                  onChange={setRequesterService}
                  required={requesterServiceRequired}
                  hint={requesterServiceHint}
                />
              </div>
            </section>

            {needsManagerApproval && (
              <section className="rounded-lg border border-[var(--bd)] p-5">
                <h4 className="text-lg font-semibold text-[var(--tx-1)]">Validation du cadre</h4>
                <p className="mt-2 text-sm text-[var(--tx-3)]">
                  Pour le personnel paramédical GHEF non cadre, la demande doit mentionner le cadre référent.
                </p>
                <p className="mt-2 text-sm text-[var(--accent)]">
                  Un e-mail de validation sera envoyé au cadre renseigné pour confirmer l&apos;inscription.
                </p>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <Input label="Nom du cadre" value={managerName} onChange={setManagerName} required />
                  <Input label="E-mail du cadre" type="email" value={managerEmail} onChange={setManagerEmail} required />
                </div>
              </section>
            )}

            {requiresMedicalAcknowledgement && (
              <section className="rounded-lg border border-[var(--bd)] p-5">
                <h4 className="text-lg font-semibold text-[var(--tx-1)]">Confirmation médicale</h4>
                <p className="mt-2 text-sm leading-6 text-[var(--tx-3)]">Après l’envoi de votre demande, un e-mail récapitulatif sera adressé au chef de service et au chef de pôle indiqués ci-dessous.</p>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <Input label="E-mail du chef de service" type="email" value={serviceHeadEmail} onChange={setServiceHeadEmail} required />
                  <Input label="E-mail du chef de pôle" type="email" value={poleHeadEmail} onChange={setPoleHeadEmail} required />
                </div>
                <label className="mt-4 flex items-start gap-3 text-sm text-[var(--tx-2)]">
                  <input
                    type="checkbox"
                    checked={headValidationConfirmed}
                    onChange={(event) => setHeadValidationConfirmed(event.target.checked)}
                    className="mt-1 h-4 w-4 rounded border-[var(--bd-hi)] text-[var(--accent)]"
                  />
                  <span>
                    Je confirme que le chef de service / pôle a bien été informé de cette inscription.
                  </span>
                </label>
              </section>
            )}

            <section className="rounded-lg border border-[var(--bd)] p-5">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-[var(--accent)]" />
                  <h4 className="text-lg font-semibold text-[var(--tx-1)]">
                    {!isSelfRegistration ? 'Participants à inscrire' : 'Participant à inscrire'}
                  </h4>
                </div>

                {!isSelfRegistration && (
                  <button
                    type="button"
                    onClick={addParticipant}
                    disabled={!canAddMoreParticipants}
                    className={`inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm ${
                      canAddMoreParticipants
                        ? 'border-[var(--bd-hi)] text-[var(--tx-2)] hover:border-blue-400 hover:text-[var(--accent)]'
                        : 'cursor-not-allowed border-[var(--bd)] bg-[var(--bg-raised)] text-[var(--tx-4)]'
                    }`}
                  >
                    <Plus className="h-4 w-4" />
                    Ajouter une personne
                  </button>
                )}
              </div>

              <div className="mt-4 space-y-4">
                {!isSelfRegistration ? (
                  <>
                    <p className="rounded-md bg-[var(--badge-info-bg)] px-4 py-3 text-sm text-[var(--accent)]">
                      {isSoireesSite
                        ? "Le demandeur peut inscrire une ou plusieurs personnes. Les informations utiles seront envoyées au demandeur, puis aussi aux participants dont l'adresse est connue."
                        : 'Le cadre peut s inscrire lui-même ou inscrire un ou plusieurs agents. Les documents seront envoyés au demandeur, puis aussi aux participants dont l adresse est connue.'}
                    </p>
                    {participants.map((participant, index) => (
                      <div key={`participant-${index}`} className="rounded-lg border border-[var(--bd)] bg-[var(--bg-raised)] p-4">
                        <div className="mb-4 flex items-center justify-between gap-3">
                          <p className="font-semibold text-[var(--tx-1)]">Participant {index + 1}</p>
                          {!isSelfRegistration && participants.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeParticipant(index)}
                              className="inline-flex items-center gap-2 rounded-md border border-red-200 px-3 py-1.5 text-sm text-red-600 hover:bg-[var(--badge-err-bg)]"
                            >
                              <Minus className="h-4 w-4" />
                              Retirer
                            </button>
                          )}
                        </div>

                        <div className="grid gap-4 md:grid-cols-2">
                          <Input
                            label="Prénom"
                            value={participant.firstName}
                            onChange={(value) => updateParticipant(index, 'firstName', value)}
                            required
                          />
                          <Input
                            label="Nom"
                            value={participant.lastName}
                            onChange={(value) => updateParticipant(index, 'lastName', value)}
                            required
                          />
                          <Input
                            label="E-mail"
                            type="email"
                            value={participant.email}
                            onChange={(value) => updateParticipant(index, 'email', value)}
                            required={false}
                          />
                          <SelectInput
                            label={participantRoleLabel}
                            value={participant.role}
                            onChange={(value) => updateParticipant(index, 'role', value)}
                            options={roleOptions}
                            required
                          />
                          {requiresGhefLocationFields ? (
                            <SelectInput
                              label={participantSiteLabel}
                              value={participant.site}
                              onChange={(value) => updateParticipant(index, 'site', value)}
                              options={SITE_OPTIONS}
                              required
                            />
                          ) : (
                            <Input
                              label={participantSiteLabel}
                              value={participant.site}
                              onChange={(value) => updateParticipant(index, 'site', value)}
                              hint={participantSiteHint}
                              required={participantSiteRequired}
                            />
                          )}
                          <Input
                            label={participantServiceLabel}
                            value={participant.service}
                            onChange={(value) => updateParticipant(index, 'service', value)}
                            required={participantServiceRequired}
                            hint={isExternal ? 'Renseigner le service ou la structure du candidat.' : ''}
                          />
                        </div>
                      </div>
                    ))}
                  </>
                ) : (
                  <p className="rounded-md bg-[var(--badge-info-bg)] px-4 py-3 text-sm text-[var(--accent)]">
                    {isSoireesSite
                      ? 'Vous effectuez une inscription individuelle. Les coordonnées du demandeur seront reprises pour le participant.'
                      : 'Vous effectuez une inscription pour vous-même. Les coordonnées du demandeur seront reprises pour le participant.'}
                  </p>
                )}
                {isSelfRegistration && (
                  <div className="rounded-lg border border-[var(--bd)] bg-[var(--bg-raised)] p-4">
                    <div className="grid gap-4 md:grid-cols-2">
                      <Input label="Nom et prénom repris" value={requesterName} onChange={setRequesterName} required />
                      <Input
                        label="E-mail repris"
                        type="email"
                        value={requesterEmail}
                        onChange={setRequesterEmail}
                        readOnly={Boolean(userSession)}
                        required
                      />
                      <SelectInput
                        label={participantRoleLabel}
                        value={selfParticipantRole}
                        onChange={setSelfParticipantRole}
                        options={roleOptions}
                        required
                      />
                    </div>
                  </div>
                )}
              </div>
            </section>

            <PrivacyNoticePanel variant="registration" />

            {error && <div role="alert" className="rounded-lg bg-[var(--badge-err-bg)] px-4 py-3 text-sm text-red-700">{error}</div>}

            <div className="flex flex-col-reverse gap-3 border-t border-[var(--bd)] pt-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={onClose}
                className="rounded-md border border-[var(--bd-hi)] px-4 py-2 font-medium text-[var(--tx-2)] hover:border-blue-400 hover:text-[var(--accent)]"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className={`rounded-md px-5 py-2 font-semibold text-[var(--tx-1)] ${
                  !isSubmitting ? 'bg-[var(--accent)] hover:bg-[var(--accent-hover)]' : 'cursor-not-allowed bg-gray-400'
                }`}
              >
                {isSubmitting ? 'Enregistrement...' : 'Enregistrer la demande'}
              </button>
            </div>
          </form>
        </div>
      </div>
      )}
    </div>
  );

  return createPortal(content, document.body);
}

function Input({
  label,
  value,
  onChange,
  type = 'text',
  required = false,
  readOnly = false,
  hint = '',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  required?: boolean;
  readOnly?: boolean;
  hint?: string;
}) {
  return (
    <label className="text-sm font-medium text-[var(--tx-2)]">
      {label}
      {hint && <span className="ml-2 text-xs font-normal text-[var(--tx-3)]">{hint}</span>}
      <input
        type={type}
        value={value}
        required={required}
        readOnly={readOnly}
        onChange={(event) => onChange(event.target.value)}
        className={`input mt-1 block w-full ${
          readOnly ? 'bg-[var(--bg-raised)] text-[var(--tx-3)]' : 'bg-[var(--bg-input)] text-[var(--tx-1)]'
        }`}
      />
    </label>
  );
}

function SelectInput({
  label,
  value,
  onChange,
  options,
  required = false,
  hint = '',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
  required?: boolean;
  hint?: string;
}) {
  return (
    <label className="text-sm font-medium text-[var(--tx-2)]">
      {label}
      {hint && <span className="ml-2 text-xs font-normal text-[var(--tx-3)]">{hint}</span>}
      <select
        value={value}
        required={required}
        onChange={(event) => onChange(event.target.value)}
        className="select dark-native-select mt-1 block w-full"
      >
        <option value="">Sélectionnez</option>
        {options.map((option) => (
          <option key={`${label}-${option}`} value={option}>
            {option}
          </option>
        ))}
      </select>
    </label>
  );
}
