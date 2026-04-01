const toggle = document.getElementById('recall-toggle');
const modeRow = document.getElementById('mode-row');
const modeDesc = document.getElementById('mode-desc');

function applyState(enabled) {
  toggle.checked = enabled;
  modeDesc.textContent = enabled ? 'On — overlay active' : 'Off — overlay hidden';
  modeRow.classList.toggle('active', enabled);
}

// Load saved state
chrome.storage.local.get('recallMode', ({ recallMode }) => {
  applyState(!!recallMode);
});

toggle.addEventListener('change', async () => {
  const enabled = toggle.checked;
  applyState(enabled);
  await chrome.storage.local.set({ recallMode: enabled });

  // Directly notify the active tab's content script
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id) {
    chrome.tabs.sendMessage(tab.id, { type: 'RECALL_MODE_CHANGED', enabled }).catch(() => {});
  }
});

document.getElementById('dash-btn').addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('src/dashboard/index.html') });
});

document.getElementById('settings-btn').addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('src/dashboard/index.html') + '#settings' });
});
