import { lazy } from 'react';
import type { ComponentType } from 'react';

const LAZY_RETRY_PREFIX = 'simghef-lazy-retry:';

function getErrorMessage(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }

  return String(error ?? '');
}

export function isDynamicImportFailure(error: unknown) {
  const message = getErrorMessage(error);
  return /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk [\d]+ failed|ChunkLoadError/i.test(
    message
  );
}

export function lazyWithRetry<T extends ComponentType<object>>(
  importer: () => Promise<{ default: T }>,
  key: string
) {
  return lazy(async () => {
    try {
      const module = await importer();

      if (typeof window !== 'undefined') {
        window.sessionStorage.removeItem(`${LAZY_RETRY_PREFIX}${key}`);
      }

      return module;
    } catch (error) {
      if (typeof window !== 'undefined' && isDynamicImportFailure(error)) {
        const retryKey = `${LAZY_RETRY_PREFIX}${key}`;
        const alreadyRetried = window.sessionStorage.getItem(retryKey) === '1';

        if (!alreadyRetried) {
          window.sessionStorage.setItem(retryKey, '1');
          window.location.reload();
          return new Promise<never>(() => undefined);
        }

        window.sessionStorage.removeItem(retryKey);
      }

      throw error;
    }
  });
}
