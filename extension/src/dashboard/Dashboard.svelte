<script>
  import { onMount } from 'svelte';
  import { getAllSessions, getRollingAverage } from '../lib/db.js';
  import { getBlacklist, removeFromBlacklist } from '../lib/blacklist.js';
  import Settings from './Settings.svelte';

  let sessions = [];
  let average = null;
  let blacklist = [];
  let activeTab = 'history'; // history | settings
  let expanded = null; // session id expanded to show questions

  onMount(async () => {
    [sessions, average, blacklist] = await Promise.all([
      getAllSessions(),
      getRollingAverage(),
      getBlacklist(),
    ]);
  });

  function pct(s) {
    return Math.round((s.score / s.total) * 100);
  }

  function formatDate(iso) {
    return new Date(iso).toLocaleDateString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });
  }

  async function unblacklist(hostname) {
    await removeFromBlacklist(hostname);
    blacklist = blacklist.filter(h => h !== hostname);
  }
</script>

<div class="dash">
  <!-- Header -->
  <header>
    <h1>Recall</h1>
    <nav>
      <button class:active={activeTab === 'history'} on:click={() => activeTab = 'history'}>History</button>
      <button class:active={activeTab === 'settings'} on:click={() => activeTab = 'settings'}>Settings</button>
    </nav>
  </header>

  <!-- Score summary -->
  <div class="summary">
    <div class="avg-card">
      <span class="avg-value">{average ?? '–'}{average !== null ? '%' : ''}</span>
      <span class="avg-label">Rolling Average</span>
    </div>
    <div class="stat-card">
      <span class="stat-value">{sessions.length}</span>
      <span class="stat-label">Sessions</span>
    </div>
    <div class="stat-card">
      <span class="stat-value">
        {sessions.length > 0 ? Math.max(...sessions.map(pct)) : '–'}{sessions.length > 0 ? '%' : ''}
      </span>
      <span class="stat-label">Best Score</span>
    </div>
  </div>

  {#if activeTab === 'history'}
    <div class="history">
      {#if sessions.length === 0}
        <div class="empty">No recall sessions yet. Start reading and test yourself!</div>
      {:else}
        {#each sessions as s}
          <div class="session-card" class:open={expanded === s.id}>
            <button class="session-header" on:click={() => expanded = expanded === s.id ? null : s.id}>
              <div class="session-meta">
                <span class="session-site">{new URL(s.url).hostname}</span>
                <span class="session-title">{s.title}</span>
                <span class="session-date">{formatDate(s.created_at)}</span>
              </div>
              <div class="session-score" class:good={pct(s) >= 70} class:mid={pct(s) >= 40 && pct(s) < 70} class:bad={pct(s) < 40}>
                {pct(s)}%
              </div>
            </button>

            {#if expanded === s.id}
              <div class="session-body">
                {#each s.questions as q, qi}
                  <div class="q-review">
                    <p class="q-text">{qi + 1}. {q.question}</p>
                    <div class="q-opts">
                      {#each q.options as opt, oi}
                        <span
                          class="q-opt"
                          class:correct={oi === q.answer_index}
                          class:chosen={oi === s.answers[qi] && oi !== q.answer_index}
                        >{opt}</span>
                      {/each}
                    </div>
                    {#if q.explanation}
                      <p class="q-exp">{q.explanation}</p>
                    {/if}
                  </div>
                {/each}
              </div>
            {/if}
          </div>
        {/each}
      {/if}
    </div>

  {:else if activeTab === 'settings'}
    <Settings {blacklist} on:unblacklist={(e) => unblacklist(e.detail)} />
  {/if}
</div>

<style>
  .dash {
    max-width: 800px;
    margin: 0 auto;
    padding: 32px 24px;
  }

  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 32px;
  }

  h1 {
    font-size: 32px;
    font-weight: 900;
    color: #e94560;
    letter-spacing: 0.04em;
  }

  nav {
    display: flex;
    gap: 4px;
    background: #1a1a2e;
    padding: 4px;
    border-radius: 10px;
  }

  nav button {
    padding: 8px 18px;
    background: none;
    border: none;
    border-radius: 7px;
    color: #888;
    font-family: 'Poppins', sans-serif;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s;
  }

  nav button.active {
    background: #e94560;
    color: #fff;
  }

  .summary {
    display: flex;
    gap: 16px;
    margin-bottom: 32px;
  }

  .avg-card {
    flex: 2;
    background: linear-gradient(135deg, #1a1a2e, #2d2d4e);
    border: 1.5px solid #e94560;
    border-radius: 16px;
    padding: 24px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
  }

  .avg-value {
    font-size: 48px;
    font-weight: 900;
    color: #e94560;
    line-height: 1;
  }

  .avg-label {
    font-size: 12px;
    font-weight: 600;
    color: #888;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    margin-top: 6px;
  }

  .stat-card {
    flex: 1;
    background: #1a1a2e;
    border: 1.5px solid #2d2d4e;
    border-radius: 16px;
    padding: 20px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
  }

  .stat-value {
    font-size: 32px;
    font-weight: 900;
    color: #fff;
    line-height: 1;
  }

  .stat-label {
    font-size: 11px;
    font-weight: 600;
    color: #888;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    margin-top: 6px;
  }

  .history {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .empty {
    text-align: center;
    color: #555;
    padding: 60px 0;
    font-size: 15px;
  }

  .session-card {
    background: #1a1a2e;
    border: 1.5px solid #2d2d4e;
    border-radius: 14px;
    overflow: hidden;
    transition: border-color 0.2s;
  }

  .session-card.open {
    border-color: #e94560;
  }

  .session-header {
    width: 100%;
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 16px 20px;
    background: none;
    border: none;
    cursor: pointer;
    text-align: left;
    gap: 16px;
  }

  .session-meta {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .session-site {
    font-size: 11px;
    font-weight: 700;
    color: #e94560;
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }

  .session-title {
    font-size: 14px;
    font-weight: 600;
    color: #fff;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 480px;
  }

  .session-date {
    font-size: 11px;
    color: #555;
  }

  .session-score {
    font-size: 22px;
    font-weight: 900;
    flex-shrink: 0;
  }

  .session-score.good { color: #22c55e; }
  .session-score.mid { color: #f59e0b; }
  .session-score.bad { color: #e94560; }

  .session-body {
    border-top: 1px solid #2d2d4e;
    padding: 16px 20px;
    display: flex;
    flex-direction: column;
    gap: 20px;
  }

  .q-review { display: flex; flex-direction: column; gap: 8px; }

  .q-text {
    font-size: 13px;
    font-weight: 600;
    color: #fff;
    line-height: 1.5;
  }

  .q-opts {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .q-opt {
    font-size: 12px;
    color: #666;
    padding: 6px 10px;
    border-radius: 6px;
    background: #0f0f1e;
  }

  .q-opt.correct {
    color: #22c55e;
    background: rgba(34, 197, 94, 0.08);
  }

  .q-opt.chosen {
    color: #e94560;
    background: rgba(233, 69, 96, 0.08);
    text-decoration: line-through;
  }

  .q-exp {
    font-size: 12px;
    color: #888;
    border-left: 3px solid #e94560;
    padding-left: 10px;
    line-height: 1.5;
  }
</style>
