<script>
  import { createEventDispatcher, onMount } from 'svelte';

  export let blacklist = [];

  const dispatch = createEventDispatcher();

  let apiBase = '';
  let authToken = '';
  let saved = false;

  onMount(async () => {
    const data = await chrome.storage.local.get(['apiBase', 'authToken']);
    apiBase = data.apiBase || '';
    authToken = data.authToken || '';
  });

  async function saveSettings() {
    await chrome.storage.local.set({ apiBase, authToken });
    saved = true;
    setTimeout(() => saved = false, 2000);
  }
</script>

<div class="settings">
  <section>
    <h2>Connection</h2>
    <label>
      <span>API Base URL</span>
      <input type="text" bind:value={apiBase} placeholder="https://your-recall-api.railway.app" />
    </label>
    <label>
      <span>Auth Token</span>
      <input type="password" bind:value={authToken} placeholder="your-secret-token" />
    </label>
    <button class="save-btn" on:click={saveSettings}>
      {saved ? 'Saved ✓' : 'Save'}
    </button>
  </section>

  <section>
    <h2>Blacklisted Sites</h2>
    {#if blacklist.length === 0}
      <p class="empty-bl">No sites blacklisted. Use the overlay button on any site to block it.</p>
    {:else}
      <ul>
        {#each blacklist as hostname}
          <li>
            <span>{hostname}</span>
            <button on:click={() => dispatch('unblacklist', hostname)}>Remove</button>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
</div>

<style>
  .settings {
    display: flex;
    flex-direction: column;
    gap: 32px;
  }

  section {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  h2 {
    font-size: 14px;
    font-weight: 700;
    color: #888;
    text-transform: uppercase;
    letter-spacing: 0.08em;
  }

  label {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  label span {
    font-size: 13px;
    font-weight: 600;
    color: #ccc;
  }

  input {
    background: #1a1a2e;
    border: 1.5px solid #2d2d4e;
    border-radius: 10px;
    padding: 10px 14px;
    color: #fff;
    font-family: 'Poppins', sans-serif;
    font-size: 13px;
    outline: none;
    transition: border-color 0.2s;
  }

  input:focus { border-color: #e94560; }

  .save-btn {
    align-self: flex-start;
    padding: 10px 24px;
    background: #e94560;
    border: none;
    border-radius: 10px;
    color: #fff;
    font-family: 'Poppins', sans-serif;
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
    transition: background 0.2s;
  }

  .save-btn:hover { background: #c73652; }

  .empty-bl {
    font-size: 13px;
    color: #555;
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: 8px;
    list-style: none;
  }

  li {
    display: flex;
    justify-content: space-between;
    align-items: center;
    background: #1a1a2e;
    border: 1.5px solid #2d2d4e;
    border-radius: 10px;
    padding: 10px 14px;
  }

  li span {
    font-size: 13px;
    color: #ccc;
  }

  li button {
    background: none;
    border: 1.5px solid #e94560;
    border-radius: 6px;
    color: #e94560;
    font-family: 'Poppins', sans-serif;
    font-size: 12px;
    font-weight: 600;
    padding: 4px 10px;
    cursor: pointer;
    transition: all 0.2s;
  }

  li button:hover {
    background: #e94560;
    color: #fff;
  }
</style>
