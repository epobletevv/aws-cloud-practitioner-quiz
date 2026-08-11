const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const compression = require('compression');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

const questions = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'data', 'questions.json'), 'utf8')
);

const CATEGORY_LABELS = {
  'cloud-concepts': 'Conceptos de la Nube',
  security: 'Seguridad y Cumplimiento',
  technology: 'Tecnologia y Servicios',
  billing: 'Facturacion, Precios y Soporte'
};

// Pesos de dominio del examen real AWS Certified Cloud Practitioner (CLF-C02)
const EXAM_DOMAIN_WEIGHTS = {
  'cloud-concepts': 0.24,
  security: 0.3,
  technology: 0.34,
  billing: 0.12
};
const EXAM_TOTAL_QUESTIONS = 65;
const EXAM_DURATION_MINUTES = 90;
const EXAM_SCORE_MIN = 100;
const EXAM_SCORE_MAX = 1000;
const EXAM_PASS_SCORE = 700;

// Reparte EXAM_TOTAL_QUESTIONS entre categorias segun EXAM_DOMAIN_WEIGHTS
// usando el metodo del resto mayor, para que la suma cierre exacto.
function apportionExamCounts() {
  const entries = Object.entries(EXAM_DOMAIN_WEIGHTS);
  const raw = entries.map(([id, weight]) => ({ id, raw: EXAM_TOTAL_QUESTIONS * weight }));
  const base = raw.map((r) => ({ id: r.id, count: Math.floor(r.raw), remainder: r.raw - Math.floor(r.raw) }));
  let remaining = EXAM_TOTAL_QUESTIONS - base.reduce((sum, r) => sum + r.count, 0);
  base.sort((a, b) => b.remainder - a.remainder);
  for (let i = 0; i < base.length && remaining > 0; i++, remaining--) {
    base[i].count += 1;
  }
  return Object.fromEntries(base.map((r) => [r.id, r.count]));
}

app.use(helmet());
app.use(cors());
app.use(compression());
app.use(express.json());

function shuffle(array) {
  const result = array.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function publicQuestion(q) {
  return {
    id: q.id,
    category: q.category,
    question: q.question,
    options: q.options
  };
}

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', questionCount: questions.length });
});

app.get('/api/categories', (req, res) => {
  const counts = {};
  for (const q of questions) {
    counts[q.category] = (counts[q.category] || 0) + 1;
  }
  const categories = Object.keys(counts).map((key) => ({
    id: key,
    label: CATEGORY_LABELS[key] || key,
    count: counts[key]
  }));
  res.json({ categories, total: questions.length });
});

app.get('/api/exam-info', (req, res) => {
  res.json({
    totalQuestions: EXAM_TOTAL_QUESTIONS,
    durationMinutes: EXAM_DURATION_MINUTES,
    scoreMin: EXAM_SCORE_MIN,
    scoreMax: EXAM_SCORE_MAX,
    passScore: EXAM_PASS_SCORE,
    domainWeights: EXAM_DOMAIN_WEIGHTS
  });
});

app.get('/api/questions', (req, res) => {
  const { category, count, mode } = req.query;

  if (mode === 'exam') {
    const counts = apportionExamCounts();
    const selected = [];
    for (const [catId, needed] of Object.entries(counts)) {
      const pool = questions.filter((q) => q.category === catId);
      if (pool.length < needed) {
        return res.status(500).json({
          error: `No hay suficientes preguntas en "${catId}" para el modo examen (se necesitan ${needed}, hay ${pool.length})`
        });
      }
      selected.push(...shuffle(pool).slice(0, needed));
    }
    const examQuestions = shuffle(selected).map((q) => ({
      ...publicQuestion(q),
      options: shuffle(q.options)
    }));
    return res.json({
      mode: 'exam',
      total: examQuestions.length,
      durationMinutes: EXAM_DURATION_MINUTES,
      questions: examQuestions
    });
  }

  let pool = questions;
  if (category && category !== 'all') {
    pool = pool.filter((q) => q.category === category);
  }

  if (pool.length === 0) {
    return res.status(404).json({ error: 'No hay preguntas para esa categoria' });
  }

  const shuffled = shuffle(pool);
  const limit = count ? Math.max(1, Math.min(parseInt(count, 10) || pool.length, pool.length)) : pool.length;
  const selected = shuffled.slice(0, limit).map((q) => ({
    ...publicQuestion(q),
    options: shuffle(q.options)
  }));

  res.json({ total: selected.length, questions: selected });
});

app.post('/api/grade', (req, res) => {
  const { answers, examMode } = req.body;

  if (!Array.isArray(answers)) {
    return res.status(400).json({ error: 'El cuerpo debe incluir un arreglo "answers"' });
  }

  const byId = new Map(questions.map((q) => [q.id, q]));
  let score = 0;

  const results = answers.map((a) => {
    const q = byId.get(a.id);
    if (!q) {
      return { id: a.id, valid: false };
    }
    const correct = a.selectedText === q.options[q.correctIndex];
    if (correct) score += 1;
    return {
      id: q.id,
      valid: true,
      correct,
      question: q.question,
      selectedText: a.selectedText ?? null,
      correctText: q.options[q.correctIndex],
      explanation: q.explanation,
      category: q.category
    };
  });

  const total = results.filter((r) => r.valid).length;
  const response = { score, total, results };

  if (examMode && total > 0) {
    const scaledScore = Math.round(EXAM_SCORE_MIN + (score / total) * (EXAM_SCORE_MAX - EXAM_SCORE_MIN));
    response.exam = {
      scaledScore,
      scoreMin: EXAM_SCORE_MIN,
      scoreMax: EXAM_SCORE_MAX,
      passScore: EXAM_PASS_SCORE,
      passed: scaledScore >= EXAM_PASS_SCORE
    };
  }

  res.json(response);
});

app.use(express.static(path.join(__dirname, 'public')));

app.listen(PORT, () => {
  console.log(`AWS Cloud Practitioner Quiz API escuchando en el puerto ${PORT}`);
});
