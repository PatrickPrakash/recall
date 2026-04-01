export async function isBlacklisted(hostname) {
  const { blacklist = [] } = await chrome.storage.local.get('blacklist');
  return blacklist.includes(hostname);
}

export async function addToBlacklist(hostname) {
  const { blacklist = [] } = await chrome.storage.local.get('blacklist');
  if (!blacklist.includes(hostname)) {
    await chrome.storage.local.set({ blacklist: [...blacklist, hostname] });
  }
}

export async function removeFromBlacklist(hostname) {
  const { blacklist = [] } = await chrome.storage.local.get('blacklist');
  await chrome.storage.local.set({ blacklist: blacklist.filter(h => h !== hostname) });
}

export async function getBlacklist() {
  const { blacklist = [] } = await chrome.storage.local.get('blacklist');
  return blacklist;
}
