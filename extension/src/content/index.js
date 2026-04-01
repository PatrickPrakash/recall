import { Readability } from '@mozilla/readability';
import { isBlacklisted } from '../lib/blacklist.js';
import { injectOverlay } from './overlay-injector.js';

const SCROLL_IDLE_MS = 1500;
const MIN_SCROLL_TO_RECALL = 20; // % minimum scroll before recall is available

let scrollIdleTimer = null;
let readProgress = 0;      // max scroll % ever reached — never goes down
let articleParagraphs = [];
let articleTitle = document.title;
let lastReportedProgress = -1;

async function init() {
  const blacklisted = await isBlacklisted(window.location.hostname);
  if (blacklisted) return;

  parseArticleOnLoad();
  trackScroll();
  listenToMessages();

  // Only show overlay when recall mode is enabled
  const { recallMode } = await chrome.storage.local.get('recallMode');
  if (recallMode) injectOverlay();
}

// --- Extract full article on page load ---

function parseArticleOnLoad() {
  // Wait for DOM to settle (especially for SPAs)
  const tryParse = () => {
    const docClone = document.cloneNode(true);
    const reader = new Readability(docClone, { charThreshold: 100 });
    const article = reader.parse();

    if (article && article.textContent.trim().length > 200) {
      articleTitle = article.title || document.title;
      articleParagraphs = article.textContent
        .split(/\n+/)
        .map(p => p.replace(/[ \t]+/g, ' ').trim())
        .filter(p => p.length > 60);
    }

    // Fallback: if Readability found nothing, collect visible <p> text from the DOM
    if (articleParagraphs.length === 0) {
      articleParagraphs = Array.from(document.querySelectorAll('p'))
        .map(el => el.textContent.replace(/[ \t]+/g, ' ').trim())
        .filter(p => p.length > 60);
    }

    // Re-broadcast canRecall now that paragraphs may have just been populated,
    // in case reportProgress already fired before parsing finished (timing race)
    if (articleParagraphs.length > 0) {
      lastReportedProgress = -1; // force re-send
      reportProgress();
    }
  };

  if (document.readyState === 'complete') {
    tryParse();
  } else {
    window.addEventListener('load', tryParse, { once: true });
    // Also try after a short delay for SPAs
    setTimeout(tryParse, 2000);
  }
}

// --- Scroll tracking ---

function trackScroll() {
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  // Initial read
  setTimeout(onScroll, 500);
}

function onScroll() {
  updateProgress();
  clearTimeout(scrollIdleTimer);
  scrollIdleTimer = setTimeout(reportProgress, SCROLL_IDLE_MS);
}

function updateProgress() {
  const scrolled = window.scrollY + window.innerHeight;
  const total = document.documentElement.scrollHeight;
  const current = total <= window.innerHeight
    ? 100
    : Math.min(100, Math.round((scrolled / total) * 100));
  // Only ever increase — scrolling back up doesn't lose progress
  readProgress = Math.max(readProgress, current);
}

function reportProgress() {
  if (readProgress === lastReportedProgress) return;
  lastReportedProgress = readProgress;

  const canRecall = articleParagraphs.length > 0 && readProgress >= MIN_SCROLL_TO_RECALL;

  // Notify overlay of progress update
  chrome.runtime.sendMessage({
    type: 'SCROLL_PROGRESS',
    progress: readProgress,
    canRecall,
    url: window.location.href,
    title: articleTitle,
  }).catch(() => {});

  // Notify background for badge when near bottom
  if (readProgress >= 80) {
    chrome.runtime.sendMessage({
      type: 'SCROLL_COMPLETE',
      url: window.location.href,
      title: articleTitle,
    }).catch(() => {});
  }
}

// --- Content sliced to scroll position ---

function getContentUpToScroll() {
  if (articleParagraphs.length === 0) return '';

  // Return paragraphs proportional to how far the user has scrolled
  const count = Math.max(
    3,
    Math.ceil((readProgress / 100) * articleParagraphs.length)
  );

  return articleParagraphs.slice(0, count).join('\n\n');
}

// --- Highlight helpers ---

let _highlightMark = null;
let _highlightStyleInjected = false;

function _injectHighlightStyle() {
  if (_highlightStyleInjected) return;
  _highlightStyleInjected = true;
  const style = document.createElement('style');
  style.textContent = '.recall-highlight { background: #e94560 !important; color: #fff !important; border-radius: 3px; padding: 0 2px; outline: 3px solid #e94560; }';
  document.head.appendChild(style);
}

function clearHighlights() {
  if (_highlightMark) {
    const parent = _highlightMark.parentNode;
    if (parent) {
      parent.replaceChild(document.createTextNode(_highlightMark.textContent), _highlightMark);
      parent.normalize();
    }
    _highlightMark = null;
  }
}

function highlightText(text) {
  if (!text) return null;
  const searchText = text.toLowerCase();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const idx = node.textContent.toLowerCase().indexOf(searchText);
    if (idx !== -1) {
      const before = node.textContent.slice(0, idx);
      const match = node.textContent.slice(idx, idx + text.length);
      const after = node.textContent.slice(idx + text.length);

      const mark = document.createElement('mark');
      mark.className = 'recall-highlight';
      mark.textContent = match;

      const parent = node.parentNode;
      if (before) parent.insertBefore(document.createTextNode(before), node);
      parent.insertBefore(mark, node);
      if (after) parent.insertBefore(document.createTextNode(after), node);
      parent.removeChild(node);

      return mark;
    }
  }
  return null;
}

// --- Message listener ---

function listenToMessages() {
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg.type === 'GET_CONTENT') {
      const content = getContentUpToScroll();

      if (!content || content.length < 200) {
        sendResponse({
          content: '',
          url: window.location.href,
          title: articleTitle,
          error: 'Not enough readable content found on this page.',
        });
        return;
      }

      sendResponse({
        content,
        title: articleTitle,
        url: window.location.href,
        readProgress,
      });
    }

    if (msg.type === 'SYNC_SCROLL') {
      lastReportedProgress = -1; // force re-send even if progress hasn't changed
      reportProgress();
      sendResponse({ ok: true });
    }

    if (msg.type === 'CLEAR_CONTENT') {
      // Reset scroll tracking only — keep articleParagraphs so canRecall
      // can become true again when the user re-reads on the same page
      readProgress = 0;
      lastReportedProgress = -1;
      sendResponse({ ok: true });
    }

    if (msg.type === 'HIGHLIGHT_TEXT') {
      clearHighlights();
      _injectHighlightStyle();
      _highlightMark = highlightText(msg.text);
      if (_highlightMark) _highlightMark.scrollIntoView({ behavior: 'smooth', block: 'center' });
      sendResponse({ ok: true });
    }

    if (msg.type === 'CLEAR_HIGHLIGHTS') {
      clearHighlights();
      sendResponse({ ok: true });
    }

    if (msg.type === 'RECALL_MODE_CHANGED') {
      if (msg.enabled) {
        injectOverlay();
      } else {
        document.getElementById('recall-overlay-frame')?.remove();
      }
      sendResponse({ ok: true });
    }
  });
}

init();
