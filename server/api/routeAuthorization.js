const PUBLIC_ADMIN_AUTH_PATHS = new Set([
  '/auth/login',
  '/auth/password-reset-request',
  '/auth/password-reset',
]);

/**
 * Protects the administrative route namespace while keeping only the explicit
 * authentication entry points public. Route modules still retain their local
 * checks where their contracts need a narrower permission.
 */
export function createAdminNamespaceGuard({ requireAdminSessionContext }) {
  return async function adminNamespaceGuard(req, res, next) {
    if (PUBLIC_ADMIN_AUTH_PATHS.has(req.path)) {
      next();
      return;
    }

    try {
      const context = await requireAdminSessionContext(req, res);
      if (context) next();
    } catch (error) {
      next(error);
    }
  };
}

export function createTrainerOrAdminGuard({ requireTrainerOrAdminSessionContext }) {
  return async function trainerOrAdminGuard(req, res, next) {
    try {
      const context = await requireTrainerOrAdminSessionContext(req, res);
      if (context) next();
    } catch (error) {
      next(error);
    }
  };
}
