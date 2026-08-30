import { AlertCircle, CheckCircle } from 'lucide-react';
import { createPortal } from 'react-dom';

export default function FloatingToast({
  message,
  title = 'Action validée',
  tone = 'success',
}: {
  message: string;
  title?: string;
  tone?: 'success' | 'error';
}) {
  const isError = tone === 'error';

  const content = (
    <div className="pointer-events-none fixed inset-x-0 top-6 z-[300] flex justify-center px-4">
      <div
        role="status"
        aria-live="polite"
        className={`w-full max-w-xl rounded-2xl bg-[var(--card-bg)] px-5 py-4 text-sm shadow-2xl ring-1 ${
          isError
            ? 'border border-red-200 text-[var(--badge-err-tx)] ring-red-100'
            : 'border border-green-200 text-[var(--badge-ok-tx)] ring-green-100'
        }`}
      >
        <div className="flex items-start gap-3">
          {isError ? (
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
          ) : (
            <CheckCircle className="mt-0.5 h-5 w-5 shrink-0 text-green-700" />
          )}
          <div>
            <p className="font-bold">{title}</p>
            <p className="mt-1">{message}</p>
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') {
    return content;
  }

  return createPortal(content, document.body);
}
