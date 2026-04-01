// Sessions are stored in chrome.storage.local by the service worker after scoring.
// This module provides a clean API for reading them from the overlay and dashboard.

export async function getAllSessions() {
  const { sessionIndex = [] } = await chrome.storage.local.get('sessionIndex');
  if (sessionIndex.length === 0) return [];

  const keys = sessionIndex.map(id => `session_${id}`);
  const data = await chrome.storage.local.get(keys);

  return sessionIndex
    .map(id => data[`session_${id}`])
    .filter(Boolean)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}

export async function getRollingAverage() {
  const sessions = await getAllSessions();
  if (sessions.length === 0) return null;
  const total = sessions.reduce((sum, s) => sum + (s.score / s.total) * 100, 0);
  return Math.round(total / sessions.length);
}
