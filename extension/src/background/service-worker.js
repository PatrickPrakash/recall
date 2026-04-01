// Track which tabs have scroll-complete pending notification
const pendingTabs = new Map(); // tabId -> { url, title, sessionId? }

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const tabId = sender.tab?.id;

  if (msg.type === 'SCROLL_PROGRESS') {
    // Forward progress to the overlay iframe running in the same tab
    chrome.tabs.sendMessage(tabId, msg).catch(() => {});
  }

  if (msg.type === 'SCROLL_COMPLETE') {
    handleScrollComplete(tabId, msg.url, msg.title);
    chrome.tabs.sendMessage(tabId, { type: 'SHOW_RECALL_BADGE' }).catch(() => {});
  }

  if (msg.type === 'START_QUIZ') {
    handleStartQuiz(tabId, sendResponse);
    return true; // async
  }

  if (msg.type === 'SUBMIT_QUIZ') {
    handleSubmitQuiz(msg.sessionId, msg.score, msg.total, msg.answers, tabId, sendResponse);
    return true; // async
  }

  if (msg.type === 'GET_PENDING_TABS') {
    sendResponse({
      tabs: [...pendingTabs.entries()].map(([id, data]) => ({ tabId: id, ...data })),
    });
  }

  if (msg.type === 'SYNC_SCROLL') {
    chrome.tabs.sendMessage(tabId, { type: 'SYNC_SCROLL' }).catch(() => {});
  }

  if (msg.type === 'HIGHLIGHT_TEXT') {
    chrome.tabs.sendMessage(tabId, { type: 'HIGHLIGHT_TEXT', text: msg.text }).catch(() => {});
  }

  if (msg.type === 'CLEAR_HIGHLIGHTS') {
    chrome.tabs.sendMessage(tabId, { type: 'CLEAR_HIGHLIGHTS' }).catch(() => {});
  }

  if (msg.type === 'DONE_QUIZ') {
    if (tabId) {
      chrome.tabs.sendMessage(tabId, { type: 'CLEAR_CONTENT' }).catch(() => {});
      chrome.tabs.sendMessage(tabId, { type: 'CLEAR_HIGHLIGHTS' }).catch(() => {});
      pendingTabs.delete(tabId);
    }
  }
});

function handleScrollComplete(tabId, url, title) {
  pendingTabs.set(tabId, { url, title });
  // Notify overlay on that tab
  chrome.tabs.sendMessage(tabId, { type: 'SHOW_RECALL_BADGE' }).catch(() => {});
}

async function handleStartQuiz(tabId, sendResponse) {
  try {
    const contentResp = await chrome.tabs.sendMessage(tabId, { type: 'GET_CONTENT' });
    const { content, url, title } = contentResp;

    if (!content || content.trim().length < 100) {
      sendResponse({ error: 'Not enough content captured. Keep reading and scroll to the bottom.' });
      return;
    }

    const [apiBase, token] = await getConfig();

    const res = await fetch(`${apiBase}/quiz`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ content, url, title }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      sendResponse({ error: err.detail || `Server error ${res.status}` });
      return;
    }

    const { questions, session_id } = await res.json();
    pendingTabs.set(tabId, { ...(pendingTabs.get(tabId) || {}), url, title, sessionId: session_id });

    sendResponse({ questions, session_id });
  } catch (err) {
    sendResponse({ error: err.message });
  }
}

async function handleSubmitQuiz(sessionId, score, total, answers, tabId, sendResponse) {
  try {
    const [apiBase, token] = await getConfig();

    const res = await fetch(`${apiBase}/sessions/${sessionId}/score`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ score, total, answers }),
    });

    if (!res.ok) {
      sendResponse({ error: 'Failed to save session.' });
      return;
    }

    const session = await res.json();

    // Persist completed session to IndexedDB via content script context
    // (service worker has no IndexedDB access in MV3 in some cases, use storage API)
    await chrome.storage.local.set({
      [`session_${sessionId}`]: session,
    });

    // Append to session index
    const { sessionIndex = [] } = await chrome.storage.local.get('sessionIndex');
    sessionIndex.unshift(sessionId);
    await chrome.storage.local.set({ sessionIndex });

    sendResponse({ ok: true, session });
  } catch (err) {
    sendResponse({ error: err.message });
  }
}

async function getConfig() {
  const data = await chrome.storage.local.get(['apiBase', 'authToken']);
  return [data.apiBase || 'http://localhost:8089', data.authToken || ''];
}
