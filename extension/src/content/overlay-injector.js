export function injectOverlay() {
  if (document.getElementById('recall-overlay-frame')) return;

  const iframe = document.createElement('iframe');
  iframe.id = 'recall-overlay-frame';
  iframe.src = chrome.runtime.getURL('src/overlay/index.html');
  iframe.style.cssText = [
    'position: fixed',
    'bottom: 24px',
    'right: 24px',
    'width: 72px',
    'height: 72px',
    'border: none',
    'background: transparent',
    'z-index: 2147483647',
    'border-radius: 16px',
    'transition: width 0.3s ease, height 0.3s ease',
    'overflow: hidden',
    'display: block',
  ].join(';');

  document.documentElement.appendChild(iframe);

  window.addEventListener('message', (e) => {
    if (e.data?.type === 'RECALL_RESIZE') {
      iframe.style.width = e.data.width + 'px';
      iframe.style.height = e.data.height + 'px';
    }
  });
}
