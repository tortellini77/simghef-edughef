import { Dispatch, FormEvent, SetStateAction } from 'react';
import { AdminSession } from '../../types';
import { AdminView, FeedbackState } from './adminTypes';

interface UseAdminAuthActionsInput {
  adminSession: AdminSession | null;
  username: string;
  password: string;
  currentAdminPassword: string;
  nextOwnPassword: string;
  confirmOwnPassword: string;
  secretaryAdminPassword: string;
  nextSecretaryPassword: string;
  confirmSecretaryPassword: string;
  setAdminView: Dispatch<SetStateAction<AdminView>>;
  setLoginError: Dispatch<SetStateAction<string>>;
  setPassword: Dispatch<SetStateAction<string>>;
  setOwnPasswordPending: Dispatch<SetStateAction<boolean>>;
  setSecretaryPasswordPending: Dispatch<SetStateAction<boolean>>;
  setCurrentAdminPassword: Dispatch<SetStateAction<string>>;
  setNextOwnPassword: Dispatch<SetStateAction<string>>;
  setConfirmOwnPassword: Dispatch<SetStateAction<string>>;
  setIsOwnPasswordEditorOpen: Dispatch<SetStateAction<boolean>>;
  setSecretaryAdminPassword: Dispatch<SetStateAction<string>>;
  setNextSecretaryPassword: Dispatch<SetStateAction<string>>;
  setConfirmSecretaryPassword: Dispatch<SetStateAction<string>>;
  setIsSecretaryPasswordEditorOpen: Dispatch<SetStateAction<boolean>>;
  setFeedback: (feedback: FeedbackState | null) => void;
  onAdminLogin: (login: string, password: string) => Promise<{ ok: true } | { ok: false; message: string }>;
  onAdminPasswordChange: (input: {
    targetUsername: string;
    actorUsername: string;
    currentPassword: string;
    newPassword: string;
    actor?: { role: 'admin' | 'secretary' | 'user' | 'system'; label?: string };
  }) => Promise<{ ok: true; message: string } | { ok: false; message: string; error?: string }>;
}

export function useAdminAuthActions({
  adminSession,
  username,
  password,
  currentAdminPassword,
  nextOwnPassword,
  confirmOwnPassword,
  secretaryAdminPassword,
  nextSecretaryPassword,
  confirmSecretaryPassword,
  setAdminView,
  setLoginError,
  setPassword,
  setOwnPasswordPending,
  setSecretaryPasswordPending,
  setCurrentAdminPassword,
  setNextOwnPassword,
  setConfirmOwnPassword,
  setIsOwnPasswordEditorOpen,
  setSecretaryAdminPassword,
  setNextSecretaryPassword,
  setConfirmSecretaryPassword,
  setIsSecretaryPasswordEditorOpen,
  setFeedback,
  onAdminLogin,
  onAdminPasswordChange,
}: UseAdminAuthActionsInput) {
  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = await onAdminLogin(username, password);

    if (result.ok) {
      setAdminView('registrations');
      setLoginError('');
      setPassword('');
      return;
    }

    setLoginError(result.message);
  };

  const handleOwnPasswordChange = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!adminSession) {
      return;
    }

    if (nextOwnPassword !== confirmOwnPassword) {
      setFeedback({ tone: 'error', message: 'La confirmation du nouveau mot de passe ne correspond pas.' });
      return;
    }

    setOwnPasswordPending(true);
    const result = await onAdminPasswordChange({
      targetUsername: adminSession.username,
      actorUsername: adminSession.username,
      currentPassword: currentAdminPassword,
      newPassword: nextOwnPassword,
      actor: {
        role: adminSession.role,
        label: adminSession.username,
      },
    });
    setOwnPasswordPending(false);

    if (!result.ok) {
      setFeedback({ tone: 'error', message: result.message });
      return;
    }

    setCurrentAdminPassword('');
    setNextOwnPassword('');
    setConfirmOwnPassword('');
    setIsOwnPasswordEditorOpen(false);
    setFeedback({ tone: 'success', message: result.message });
  };

  const handleSecretaryPasswordChange = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!adminSession || adminSession.role !== 'admin') {
      return;
    }

    if (nextSecretaryPassword !== confirmSecretaryPassword) {
      setFeedback({ tone: 'error', message: 'La confirmation du nouveau mot de passe secrétaire ne correspond pas.' });
      return;
    }

    setSecretaryPasswordPending(true);
    const result = await onAdminPasswordChange({
      targetUsername: 'secretaire',
      actorUsername: adminSession.username,
      currentPassword: secretaryAdminPassword,
      newPassword: nextSecretaryPassword,
      actor: {
        role: adminSession.role,
        label: adminSession.username,
      },
    });
    setSecretaryPasswordPending(false);

    if (!result.ok) {
      setFeedback({ tone: 'error', message: result.message });
      return;
    }

    setSecretaryAdminPassword('');
    setNextSecretaryPassword('');
    setConfirmSecretaryPassword('');
    setIsSecretaryPasswordEditorOpen(false);
    setFeedback({ tone: 'success', message: result.message });
  };

  return {
    handleLogin,
    handleOwnPasswordChange,
    handleSecretaryPasswordChange,
  };
}
