(function () {
  const API_BASE = '/api';
  const HISTORY_KEY = 'aws-cp-quiz-history';

  const state = {
    categories: [],
    currentQuestions: [],
    lastResults: null,
    mode: 'practice',
    examMode: false,
    timerInterval: null,
    timerEndsAt: null
  };

  const views = {
    setup: document.getElementById('view-setup'),
    quiz: document.getElementById('view-quiz'),
    results: document.getElementById('view-results'),
    history: document.getElementById('view-history')
  };

  function showView(name) {
    Object.entries(views).forEach(([key, el]) => {
      el.classList.toggle('active', key === name);
    });
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === name);
    });
  }

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const view = btn.dataset.view;
      showView(view);
      if (view === 'history') renderHistory();
    });
  });

  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.mode = btn.dataset.mode;
      document.querySelectorAll('.mode-btn').forEach((b) => b.classList.toggle('active', b === btn));
      document.getElementById('practice-fields').style.display = state.mode === 'practice' ? '' : 'none';
      document.getElementById('exam-fields').style.display = state.mode === 'exam' ? '' : 'none';
    });
  });

  async function loadCategories() {
    const res = await fetch(`${API_BASE}/categories`);
    const data = await res.json();
    state.categories = data.categories;

    const select = document.getElementById('category');
    select.innerHTML = '';
    const allOpt = document.createElement('option');
    allOpt.value = 'all';
    allOpt.textContent = `Todos los dominios (${data.total} preguntas)`;
    select.appendChild(allOpt);

    data.categories.forEach((cat) => {
      const opt = document.createElement('option');
      opt.value = cat.id;
      opt.textContent = `${cat.label} (${cat.count})`;
      select.appendChild(opt);
    });

    renderDomainInfo(data.categories);
  }

  function renderDomainInfo(categories) {
    const el = document.getElementById('domain-info');
    el.innerHTML = `
      <strong>Dominios del examen CLF-C02:</strong>
      <ul>
        ${categories.map((c) => `<li>${c.label} — ${c.count} preguntas disponibles</li>`).join('')}
      </ul>
    `;
  }

  async function startQuiz() {
    stopTimer();
    const params = new URLSearchParams();

    if (state.mode === 'exam') {
      params.set('mode', 'exam');
      state.examMode = true;
    } else {
      state.examMode = false;
      const category = document.getElementById('category').value;
      const countValue = document.getElementById('count').value;
      if (category !== 'all') params.set('category', category);
      if (countValue !== 'all') params.set('count', countValue);
    }

    const res = await fetch(`${API_BASE}/questions?${params.toString()}`);
    if (!res.ok) {
      alert('No se pudieron cargar preguntas para esa selección.');
      return;
    }
    const data = await res.json();
    state.currentQuestions = data.questions;
    renderQuiz();
    showView('quiz');

    const timerBox = document.getElementById('timer-box');
    if (state.examMode && data.durationMinutes) {
      timerBox.style.display = '';
      startTimer(data.durationMinutes * 60);
    } else {
      timerBox.style.display = 'none';
    }
  }

  function startTimer(seconds) {
    state.timerEndsAt = Date.now() + seconds * 1000;
    updateTimerLabel();
    state.timerInterval = setInterval(() => {
      const remaining = Math.round((state.timerEndsAt - Date.now()) / 1000);
      if (remaining <= 0) {
        stopTimer();
        document.getElementById('timer-label').textContent = '00:00';
        submitQuiz();
        return;
      }
      updateTimerLabel();
    }, 1000);
  }

  function updateTimerLabel() {
    const remaining = Math.max(0, Math.round((state.timerEndsAt - Date.now()) / 1000));
    const mm = String(Math.floor(remaining / 60)).padStart(2, '0');
    const ss = String(remaining % 60).padStart(2, '0');
    document.getElementById('timer-label').textContent = `${mm}:${ss}`;
    document.getElementById('timer-box').classList.toggle('timer-warning', remaining <= 300);
  }

  function stopTimer() {
    if (state.timerInterval) {
      clearInterval(state.timerInterval);
      state.timerInterval = null;
    }
  }

  const CATEGORY_LABELS = {
    'cloud-concepts': 'Conceptos de la Nube',
    security: 'Seguridad y Cumplimiento',
    technology: 'Tecnologia y Servicios',
    billing: 'Facturacion, Precios y Soporte'
  };

  function renderQuiz() {
    const container = document.getElementById('quiz-questions');
    container.innerHTML = state.currentQuestions
      .map((q, idx) => `
        <div class="question-block" data-qid="${q.id}">
          <span class="question-category">${CATEGORY_LABELS[q.category] || q.category}</span>
          <div class="question-title">${idx + 1}. ${q.question}</div>
          <div class="options">
            ${q.options
              .map(
                (opt, i) => `
                  <label class="option-label">
                    <input type="radio" name="q-${q.id}" value="${escapeAttr(opt)}" />
                    <span>${opt}</span>
                  </label>
                `
              )
              .join('')}
          </div>
        </div>
      `)
      .join('');

    updateProgress();
    container.addEventListener('change', updateProgress);
  }

  function escapeAttr(str) {
    return String(str).replace(/"/g, '&quot;');
  }

  function updateProgress() {
    const total = state.currentQuestions.length;
    const answered = new Set(
      Array.from(document.querySelectorAll('#quiz-questions input:checked')).map(
        (input) => input.name
      )
    ).size;
    const pct = total ? Math.round((answered / total) * 100) : 0;
    document.getElementById('progress-fill').style.width = `${pct}%`;
    document.getElementById('progress-label').textContent = `${answered} / ${total} respondidas`;
  }

  async function submitQuiz() {
    stopTimer();
    const answers = state.currentQuestions.map((q) => {
      const checked = document.querySelector(`input[name="q-${q.id}"]:checked`);
      return { id: q.id, selectedText: checked ? checked.value : null };
    });

    const res = await fetch(`${API_BASE}/grade`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answers, examMode: state.examMode })
    });
    const data = await res.json();
    state.lastResults = data;
    renderResults(data);
    saveHistoryEntry(data);
    showView('results');
  }

  function renderResults(data) {
    const pct = data.total ? Math.round((data.score / data.total) * 100) : 0;
    const pass = pct >= 70;

    document.getElementById('score-summary').innerHTML = `
      <span class="score-big">${data.score}/${data.total}</span>
      <span class="score-pct ${pass ? 'pass' : 'fail'}">${pct}% ${pass ? '(Aprobatorio)' : '(A reforzar)'}</span>
    `;

    const examBox = document.getElementById('exam-score-summary');
    if (data.exam) {
      const passed = data.exam.passed;
      examBox.style.display = '';
      examBox.innerHTML = `
        <span class="scaled-big">${data.exam.scaledScore}/${data.exam.scoreMax}</span>
        <span class="scaled-verdict ${passed ? 'pass' : 'fail'}">${passed ? 'APROBADO' : 'NO APROBADO'} (mínimo ${data.exam.passScore})</span>
        <span class="scaled-note">Puntaje escalado aproximado, estilo AWS (100–1000). No es el algoritmo oficial de calificación de AWS.</span>
      `;
    } else {
      examBox.style.display = 'none';
      examBox.innerHTML = '';
    }

    const list = document.getElementById('results-list');
    list.innerHTML = data.results
      .filter((r) => r.valid)
      .map(
        (r) => `
          <div class="result-item">
            <span class="result-flag ${r.correct ? 'correct' : 'incorrect'}">${r.correct ? 'CORRECTO' : 'INCORRECTO'}</span>
            <strong>${r.question}</strong>
            <div class="result-answer">Tu respuesta: ${r.selectedText ? escapeHtml(r.selectedText) : '(sin responder)'}</div>
            ${!r.correct ? `<div class="result-answer">Respuesta correcta: ${escapeHtml(r.correctText)}</div>` : ''}
            <div class="result-explanation">${escapeHtml(r.explanation)}</div>
          </div>
        `
      )
      .join('');
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function saveHistoryEntry(data) {
    const history = getHistory();
    history.unshift({
      date: new Date().toISOString(),
      score: data.score,
      total: data.total,
      examMode: Boolean(data.exam),
      scaledScore: data.exam ? data.exam.scaledScore : null,
      passed: data.exam ? data.exam.passed : null
    });
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 50)));
  }

  function getHistory() {
    try {
      return JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];
    } catch {
      return [];
    }
  }

  function renderHistory() {
    const history = getHistory();
    const el = document.getElementById('history-list');
    if (history.length === 0) {
      el.innerHTML = '<div class="history-empty">Aún no has completado ningún test.</div>';
      return;
    }
    el.innerHTML = history
      .map((h) => {
        const pct = h.total ? Math.round((h.score / h.total) * 100) : 0;
        const dateStr = new Date(h.date).toLocaleString('es');
        const tag = h.examMode
          ? ` · Simulacro ${h.scaledScore}/1000 (${h.passed ? 'aprobado' : 'no aprobado'})`
          : '';
        return `
          <div class="history-item">
            <span>${dateStr}</span>
            <span>${h.score}/${h.total} (${pct}%)${tag}</span>
          </div>
        `;
      })
      .join('');
  }

  document.getElementById('start-btn').addEventListener('click', startQuiz);
  document.getElementById('submit-btn').addEventListener('click', submitQuiz);
  document.getElementById('retry-btn').addEventListener('click', () => showView('setup'));
  document.getElementById('clear-history-btn').addEventListener('click', () => {
    localStorage.removeItem(HISTORY_KEY);
    renderHistory();
  });

  loadCategories();
})();
