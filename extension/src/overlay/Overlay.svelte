<script>
  import { onMount } from 'svelte';
  import Quiz from './Quiz.svelte';
  import { getRollingAverage } from '../lib/db.js';
  import { addToBlacklist, isBlacklisted } from '../lib/blacklist.js';

  let expanded = false;
  let score = null;
  let view = 'idle'; // idle | quiz | result
  let questions = [];
  let sessionId = null;
  let error = null;
  let loading = false;
  let finalScore = 0;
  let finalTotal = 0;
  let finalQuestions = []; // questions enriched with userAnswer index
  let blacklisted = false;
  let currentHostname = '';

  // Scroll state from content script
  let readProgress = 0;
  let canRecall = false;

  const COLLAPSED = { w: 72, h: 72 };
  const EXPANDED = { w: 360, h: 220 };

  onMount(async () => {
    score = await getRollingAverage();

    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tabs[0]?.url) {
      try {
        currentHostname = new URL(tabs[0].url).hostname;
        blacklisted = await isBlacklisted(currentHostname);
      } catch {}
    }

    // Ask content script to re-broadcast current scroll state immediately
    chrome.runtime.sendMessage({ type: 'SYNC_SCROLL' }).catch(() => {});

    chrome.runtime.onMessage.addListener((msg) => {
      if (msg.type === 'SCROLL_PROGRESS') {
        readProgress = msg.progress;
        canRecall = msg.canRecall;
      }
      if (msg.type === 'SHOW_RECALL_BADGE') {
        canRecall = true;
        readProgress = Math.max(readProgress, 80);
      }
    });
  });

  function resize(w, h) {
    window.parent.postMessage({ type: 'RECALL_RESIZE', width: w, height: h }, '*');
  }

  function toggle() {
    expanded = !expanded;
    if (expanded) {
      resize(EXPANDED.w, EXPANDED.h);
    } else {
      resize(COLLAPSED.w, COLLAPSED.h);
      if (view === 'result') {
        chrome.runtime.sendMessage({ type: 'DONE_QUIZ' }).catch(() => {});
      }
      view = 'idle';
    }
  }

  async function startQuiz() {
    loading = true;
    error = null;
    try {
      const response = await chrome.runtime.sendMessage({ type: 'START_QUIZ' });
      if (response.error) {
        error = response.error;
      } else {
        questions = response.questions;
        sessionId = response.session_id;
        view = 'quiz';
        resize(EXPANDED.w, Math.min(600, 120 + questions.length * 160));
      }
    } catch (e) {
      error = e.message;
    } finally {
      loading = false;
    }
  }

  async function onQuizDone(event) {
    const { score: quizScore, total, answers } = event.detail;

    finalScore = quizScore;
    finalTotal = total;
    finalQuestions = questions.map((q, i) => ({ ...q, userAnswer: answers[i] }));

    const response = await chrome.runtime.sendMessage({
      type: 'SUBMIT_QUIZ',
      sessionId,
      score: quizScore,
      total,
      answers,
    });

    if (response?.error) {
      error = response.error;
      return;
    }

    score = await getRollingAverage();
    canRecall = false;
    readProgress = 0;
    view = 'result';
    resize(EXPANDED.w, 520);
  }

  async function closeResult() {
    await chrome.runtime.sendMessage({ type: 'DONE_QUIZ' }).catch(() => {});
    view = 'idle';
    expanded = false;
    resize(COLLAPSED.w, COLLAPSED.h);
  }

  async function reattempt() {
    chrome.runtime.sendMessage({ type: 'CLEAR_HIGHLIGHTS' }).catch(() => {});
    await startQuiz();
  }

  async function highlightInArticle(reference) {
    if (!reference) return;
    await chrome.runtime.sendMessage({ type: 'HIGHLIGHT_TEXT', text: reference }).catch(() => {});
    expanded = false;
    resize(COLLAPSED.w, COLLAPSED.h);
  }

  async function blacklistSite() {
    if (!currentHostname) return;
    await addToBlacklist(currentHostname);
    blacklisted = true;
    chrome.tabs.reload();
  }

  function openDashboard() {
    chrome.tabs.create({ url: chrome.runtime.getURL('src/dashboard/index.html') });
  }

</script>

<div class="recall-wrap">
  {#if !expanded}
    <!-- Collapsed pill -->
    <button
      class="recall-btn"
      on:click={toggle}
      class:active={canRecall}
      title={canRecall ? 'Ready to recall!' : 'Recall'}
    >
      <span class="logo">R</span>
      {#if canRecall}
        <span class="badge"></span>
      {/if}
    </button>
  {:else}
    <!-- Expanded panel -->
    <div class="recall-panel">
      <div class="panel-header">
        <span class="panel-title">Recall</span>
        <div class="header-actions">
          <button class="icon-btn" title="Open Dashboard" on:click={openDashboard}>⊞</button>
          <button class="icon-btn" on:click={toggle}>✕</button>
        </div>
      </div>

      {#if view === 'idle'}
        <div class="idle-view">
          {#if error}
            <p class="err">{error}</p>
          {/if}

          <p class="hint">
            {#if canRecall}
              Ready! Quiz covers what you've read so far.
            {:else if readProgress > 0}
              Keep reading… {readProgress}% read, need 20% to unlock.
            {:else}
              Scroll through an article to unlock recall.
            {/if}
          </p>

          <button class="action-btn" on:click={startQuiz} disabled={loading || !canRecall}>
            {loading ? 'Generating…' : 'Start Recall'}
          </button>

          {#if !blacklisted}
            <button class="ghost-btn danger" on:click={blacklistSite}>Hide on this site</button>
          {/if}
        </div>

      {:else if view === 'quiz'}
        <Quiz {questions} on:done={onQuizDone} />

      {:else if view === 'result'}
        <div class="result-view">
          <div class="result-score-display">
            <span class="result-fraction">{finalScore} / {finalTotal}</span>
            <span class="result-pct">{finalTotal > 0 ? Math.round(finalScore / finalTotal * 100) : 0}% correct</span>
          </div>
          <p class="result-avg">Rolling Average: <strong>{score}%</strong></p>

          <div class="question-review">
            {#each finalQuestions as q}
              <div class="review-item">
                <div class="review-header">
                  <span
                    class="review-status"
                    class:correct={q.userAnswer === q.answer_index}
                    class:wrong={q.userAnswer !== q.answer_index}
                  >{q.userAnswer === q.answer_index ? '✓' : '✗'}</span>
                  <span class="review-question">{q.question}</span>
                  <button
                    class="eye-btn"
                    class:eye-disabled={!q.reference}
                    title={q.reference ? 'Highlight in article' : 'No source quote available'}
                    on:click={() => q.reference && highlightInArticle(q.reference)}
                  >👁</button>
                </div>
                {#if q.userAnswer !== q.answer_index}
                  <p class="review-answer">Correct: {q.options[q.answer_index]}</p>
                {/if}
                {#if q.explanation}
                  <p class="review-explanation">{q.explanation}</p>
                {/if}
              </div>
            {/each}
          </div>

          <button class="action-btn" on:click={reattempt} disabled={loading}>
            {loading ? 'Generating…' : 'Try Different Questions'}
          </button>
          <button class="ghost-btn" on:click={openDashboard}>View History →</button>
          <button class="ghost-btn" on:click={closeResult}>Done</button>
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  @import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;600;700;900&display=swap');

  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  .recall-wrap {
    font-family: 'Poppins', sans-serif;
    width: 100%;
    height: 100%;
    display: flex;
    align-items: flex-end;
    justify-content: flex-end;
  }

  /* Collapsed button */
  .recall-btn {
    width: 72px;
    height: 72px;
    border-radius: 18px;
    background: #1a1a2e;
    border: 2px solid #2d2d4e;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-direction: column;
    color: #fff;
    position: relative;
    box-shadow: 0 4px 20px rgba(0,0,0,0.4);
    transition: transform 0.2s ease, border-color 0.3s ease, box-shadow 0.3s ease;
  }

  .recall-btn.active {
    border-color: #e94560;
    box-shadow: 0 4px 24px rgba(233, 69, 96, 0.5);
    animation: pulse 2s infinite;
  }

  .recall-btn:hover {
    transform: scale(1.06);
  }

  @keyframes pulse {
    0%, 100% { box-shadow: 0 4px 24px rgba(233, 69, 96, 0.4); }
    50% { box-shadow: 0 4px 32px rgba(233, 69, 96, 0.8); }
  }

  .score-val {
    font-size: 18px;
    font-weight: 900;
    color: #e94560;
    line-height: 1;
  }
  .score-val small { font-size: 10px; font-weight: 600; }

  .logo {
    font-size: 30px;
    font-weight: 900;
    color: #e94560;
  }

  .badge {
    position: absolute;
    top: 6px;
    right: 6px;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: #e94560;
    border: 2px solid #1a1a2e;
    z-index: 2;
  }

  /* Panel */
  .recall-panel {
    width: 360px;
    background: #1a1a2e;
    border-radius: 20px;
    border: 1.5px solid #2d2d4e;
    overflow: hidden;
    box-shadow: 0 8px 48px rgba(0,0,0,0.7);
    display: flex;
    flex-direction: column;
  }

  .panel-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 14px 18px 12px;
    border-bottom: 1px solid #2d2d4e;
    background: #0f0f1e;
  }

  .panel-title {
    font-size: 17px;
    font-weight: 900;
    color: #e94560;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .header-actions { display: flex; gap: 4px; }

  .icon-btn {
    background: none;
    border: none;
    color: #555;
    cursor: pointer;
    font-size: 14px;
    padding: 4px 8px;
    border-radius: 6px;
    transition: color 0.2s;
  }
  .icon-btn:hover { color: #fff; }

  /* Idle view */
  .idle-view {
    padding: 20px 20px 24px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 14px;
  }

  .hint {
    font-size: 12px;
    color: #888;
    text-align: center;
    line-height: 1.5;
  }

  .err {
    font-size: 12px;
    color: #e94560;
    text-align: center;
  }

  .action-btn {
    width: 100%;
    padding: 12px;
    background: #e94560;
    border: none;
    border-radius: 12px;
    color: #fff;
    font-family: 'Poppins', sans-serif;
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
    transition: background 0.2s, transform 0.1s;
  }
  .action-btn:hover:not(:disabled) { background: #c73652; }
  .action-btn:active:not(:disabled) { transform: scale(0.98); }
  .action-btn:disabled { background: #2d2d4e; color: #555; cursor: not-allowed; }

  .ghost-btn {
    background: none;
    border: none;
    color: #555;
    font-family: 'Poppins', sans-serif;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    transition: color 0.2s;
  }
  .ghost-btn:hover { color: #fff; }
  .ghost-btn.danger:hover { color: #e94560; }

  /* Result */
  .result-view {
    padding: 20px 20px 24px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    overflow-y: auto;
    max-height: 460px;
  }

  .result-score-display {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  }

  .result-fraction {
    font-size: 42px;
    font-weight: 900;
    color: #fff;
    line-height: 1;
  }

  .result-pct {
    font-size: 15px;
    font-weight: 700;
    color: #e94560;
  }

  .result-avg {
    font-size: 12px;
    color: #666;
  }
  .result-avg strong { color: #e94560; }

  .question-review {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .review-item {
    background: #0f0f1e;
    border: 1px solid #2d2d4e;
    border-radius: 10px;
    padding: 10px 12px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .review-header {
    display: flex;
    align-items: flex-start;
    gap: 8px;
  }

  .review-status {
    font-size: 13px;
    font-weight: 700;
    flex-shrink: 0;
    margin-top: 1px;
  }
  .review-status.correct { color: #22c55e; }
  .review-status.wrong { color: #e94560; }

  .review-question {
    font-size: 12px;
    font-weight: 600;
    color: #ccc;
    flex: 1;
    line-height: 1.4;
  }

  .eye-btn {
    background: none;
    border: none;
    cursor: pointer;
    font-size: 14px;
    padding: 0 2px;
    flex-shrink: 0;
    opacity: 0.7;
    transition: opacity 0.2s;
  }
  .eye-btn:hover:not(.eye-disabled) { opacity: 1; }
  .eye-disabled { opacity: 0.25; cursor: default; }

  .review-answer {
    font-size: 11px;
    color: #22c55e;
    padding-left: 21px;
  }

  .review-explanation {
    font-size: 11px;
    color: #777;
    padding-left: 21px;
    line-height: 1.4;
  }
</style>
