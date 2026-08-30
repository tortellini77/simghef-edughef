let activeToastNode: HTMLDivElement | null = null;
let activeToastTimeoutId: number | null = null;

function clearActiveToast() {
  if (activeToastTimeoutId !== null) {
    window.clearTimeout(activeToastTimeoutId);
    activeToastTimeoutId = null;
  }

  if (activeToastNode) {
    activeToastNode.remove();
    activeToastNode = null;
  }
}

export function showFloatingToast({
  tone = 'success',
  title = 'Action validée',
  message,
}: {
  tone?: 'success' | 'error';
  title?: string;
  message: string;
}) {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return;
  }

  clearActiveToast();

  const wrapper = document.createElement('div');
  wrapper.setAttribute('role', 'status');
  wrapper.setAttribute('aria-live', 'polite');
  wrapper.style.position = 'fixed';
  wrapper.style.top = '112px';
  wrapper.style.left = '50%';
  wrapper.style.transform = 'translate(-50%, -8px)';
  wrapper.style.zIndex = '9999';
  wrapper.style.maxWidth = '420px';
  wrapper.style.width = 'min(420px, calc(100vw - 32px))';
  wrapper.style.borderRadius = '18px';
  wrapper.style.padding = '14px 16px';
  wrapper.style.boxShadow = '0 18px 45px rgba(15, 23, 42, 0.22)';
  wrapper.style.border = tone === 'error' ? '1px solid #fecaca' : '1px solid #bbf7d0';
  wrapper.style.background = '#ffffff';
  wrapper.style.color = tone === 'error' ? '#7f1d1d' : '#14532d';
  wrapper.style.opacity = '0';
  wrapper.style.transition = 'opacity 180ms ease, transform 180ms ease';

  const titleNode = document.createElement('div');
  titleNode.textContent = title;
  titleNode.style.fontWeight = '700';
  titleNode.style.fontSize = '14px';

  const messageNode = document.createElement('div');
  messageNode.textContent = message;
  messageNode.style.marginTop = '4px';
  messageNode.style.fontSize = '14px';
  messageNode.style.lineHeight = '1.45';

  wrapper.appendChild(titleNode);
  wrapper.appendChild(messageNode);
  document.body.appendChild(wrapper);

  requestAnimationFrame(() => {
    wrapper.style.opacity = '1';
    wrapper.style.transform = 'translate(-50%, 0)';
  });

  activeToastNode = wrapper;
  activeToastTimeoutId = window.setTimeout(() => {
    if (!activeToastNode) {
      return;
    }

    activeToastNode.style.opacity = '0';
    activeToastNode.style.transform = 'translate(-50%, -8px)';

    window.setTimeout(() => {
      clearActiveToast();
    }, 180);
  }, 3000);
}
