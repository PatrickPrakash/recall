<script>
  import { createEventDispatcher } from 'svelte';

  export let questions = [];

  const dispatch = createEventDispatcher();

  let current = 0;
  let selected = null;
  let revealed = false;
  let results = []; // { correct: bool }
  let selectedHistory = []; // answer index per question

  $: question = questions[current];
  $: isLast = current === questions.length - 1;

  function choose(idx) {
    if (revealed) return;
    selected = idx;
    revealed = true;
    results = [...results, { correct: idx === question.answer_index }];
    selectedHistory = [...selectedHistory, idx];
  }

  function next() {
    if (isLast) {
      const score = results.filter(r => r.correct).length;
      const answers = results.map((_, i) => selectedHistory[i]);
      dispatch('done', { score, total: questions.length, answers });
    } else {
      current++;
      selected = null;
      revealed = false;
    }
  }

  function optionClass(idx) {
    if (!revealed) return '';
    if (idx === question.answer_index) return 'correct';
    if (idx === selected && idx !== question.answer_index) return 'wrong';
    return 'dim';
  }
</script>

<div class="quiz">
  <div class="progress">
    <div class="progress-bar" style="width: {((current) / questions.length) * 100}%"></div>
  </div>

  <div class="q-count">{current + 1} / {questions.length}</div>

  <p class="q-text">{question.question}</p>

  <div class="options">
    {#each question.options as opt, idx}
      <button
        class="option {optionClass(idx)}"
        on:click={() => choose(idx)}
        disabled={revealed}
      >
        <span class="opt-letter">{String.fromCharCode(65 + idx)}</span>
        <span class="opt-text">{opt}</span>
        {#if revealed && idx === question.answer_index}
          <span class="tick">✓</span>
        {/if}
        {#if revealed && idx === selected && idx !== question.answer_index}
          <span class="cross">✗</span>
        {/if}
      </button>
    {/each}
  </div>

  {#if revealed}
    {#if question.explanation}
      <p class="explanation">{question.explanation}</p>
    {/if}
    <button class="next-btn" on:click={next}>
      {isLast ? 'Finish' : 'Next →'}
    </button>
  {/if}
</div>

<style>
  .quiz {
    padding: 16px 20px 20px;
    display: flex;
    flex-direction: column;
    gap: 14px;
    overflow-y: auto;
    max-height: 540px;
  }

  .progress {
    height: 3px;
    background: #2d2d4e;
    border-radius: 2px;
    overflow: hidden;
  }

  .progress-bar {
    height: 100%;
    background: #e94560;
    transition: width 0.3s ease;
  }

  .q-count {
    font-size: 11px;
    font-weight: 600;
    color: #888;
    text-transform: uppercase;
    letter-spacing: 0.08em;
  }

  .q-text {
    font-size: 15px;
    font-weight: 700;
    color: #fff;
    line-height: 1.5;
  }

  .options {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .option {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 14px;
    background: #0f0f1e;
    border: 1.5px solid #2d2d4e;
    border-radius: 10px;
    cursor: pointer;
    text-align: left;
    transition: border-color 0.2s, background 0.2s;
    font-family: 'Poppins', sans-serif;
    color: #ccc;
    font-size: 13px;
    font-weight: 500;
  }

  .option:hover:not(:disabled):not(.correct):not(.wrong):not(.dim) {
    border-color: #e94560;
    color: #fff;
  }

  .option.correct {
    border-color: #22c55e;
    background: rgba(34, 197, 94, 0.1);
    color: #22c55e;
  }

  .option.wrong {
    border-color: #e94560;
    background: rgba(233, 69, 96, 0.1);
    color: #e94560;
  }

  .option.dim {
    opacity: 0.4;
  }

  .opt-letter {
    width: 22px;
    height: 22px;
    border-radius: 6px;
    background: #2d2d4e;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 11px;
    font-weight: 700;
    flex-shrink: 0;
    color: #888;
  }

  .opt-text {
    flex: 1;
  }

  .tick { color: #22c55e; font-size: 14px; }
  .cross { color: #e94560; font-size: 14px; }

  .explanation {
    font-size: 12px;
    color: #aaa;
    background: #0f0f1e;
    border-left: 3px solid #e94560;
    padding: 10px 12px;
    border-radius: 0 8px 8px 0;
    line-height: 1.5;
  }

  .next-btn {
    align-self: flex-end;
    padding: 10px 20px;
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

  .next-btn:hover { background: #c73652; }
</style>
