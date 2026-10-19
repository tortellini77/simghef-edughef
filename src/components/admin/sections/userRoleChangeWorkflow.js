export async function changeUserAccountRole({ account, updateRole, refreshCatalog, setFeedback }) {
  let result;
  try {
    result = await updateRole(account.id, account.accountRole === 'trainer' ? 'participant' : 'trainer');
  } catch {
    setFeedback({
      tone: 'error',
      message: 'La modification du rôle a échoué. Vérifiez la connexion au serveur et le statut HTTP de la requête PATCH.',
    });
    return false;
  }

  if (!result.ok) {
    setFeedback({ tone: 'error', message: result.message });
    return false;
  }

  setFeedback({
    tone: 'success',
    message: `${account.fullName} est désormais ${result.account.accountRole === 'trainer' ? 'formateur' : 'participant'}.`,
  });

  try {
    const refreshed = await refreshCatalog();
    if (refreshed === false) {
      setFeedback({
        tone: 'error',
        message: 'Le rôle a bien été modifié, mais la liste des comptes n’a pas pu être actualisée. Vérifiez le statut HTTP de GET /api/users.',
      });
    }
  } catch {
    setFeedback({
      tone: 'error',
      message: 'Le rôle a bien été modifié, mais la liste des comptes n’a pas pu être actualisée. Vérifiez le statut HTTP de GET /api/users.',
    });
  }

  return true;
}