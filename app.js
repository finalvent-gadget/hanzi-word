const QUESTIONS_PER_TEST = 10;
const CSV_PATH = './data.csv';

let allCards = [];
let quizCards = [];
let currentIndex = 0;
let okCount = 0;
let flipped = false;

const els = {
  loading: document.getElementById('loading'),
  quiz: document.getElementById('quiz'),
  result: document.getElementById('result'),
  error: document.getElementById('error'),
  progress: document.getElementById('progress'),
  score: document.getElementById('score'),
  card: document.getElementById('card'),
  pinyin: document.getElementById('pinyin'),
  speakerBtn: document.getElementById('speakerBtn'),
  answerPinyin: document.getElementById('answerPinyin'),
  simplified: document.getElementById('simplified'),
  traditional: document.getElementById('traditional'),
  japanese: document.getElementById('japanese'),
  okBtn: document.getElementById('okBtn'),
  noBtn: document.getElementById('noBtn'),
  resultText: document.getElementById('resultText'),
  restartBtn: document.getElementById('restartBtn'),
};

init();

async function init() {
  try {
    warmUpSpeechSynthesis();

    const response = await fetch(`${CSV_PATH}?v=${Date.now()}`);
    if (!response.ok) {
      throw new Error(`CSVを読み込めませんでした: ${response.status}`);
    }

    const csvText = await response.text();
    const rows = parseCSV(csvText);
    allCards = normalizeRows(rows);

    if (allCards.length === 0) {
      throw new Error('CSVに利用できるデータがありません。拼音、簡体字、繁体字、日本語訳の列を確認してください。');
    }

    els.loading.classList.add('hidden');
    startTest();
  } catch (error) {
    showError(error.message);
  }
}

function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const next = text[i + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        field += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === ',' && !inQuotes) {
      row.push(field);
      field = '';
      continue;
    }

    if ((char === '\n' || char === '\r') && !inQuotes) {
      if (char === '\r' && next === '\n') i++;
      row.push(field);
      if (row.some(value => value.trim() !== '')) rows.push(row);
      row = [];
      field = '';
      continue;
    }

    field += char;
  }

  row.push(field);
  if (row.some(value => value.trim() !== '')) rows.push(row);

  if (rows.length < 2) return [];

  const headers = rows[0].map(header => normalizeHeader(header));
  return rows.slice(1).map(values => {
    const record = {};
    headers.forEach((header, index) => {
      record[header] = (values[index] || '').trim();
    });
    return record;
  });
}

function normalizeHeader(value) {
  return String(value || '').trim().replace(/^\uFEFF/, '');
}

function normalizeRows(rows) {
  return rows
    .map(row => ({
      simplified: row['簡体字'] || row['简体字'] || '',
      traditional: row['繁体字'] || row['傳統字'] || row['繁体'] || '',
      pinyin: row['拼音'] || row['ピンイン'] || row['pinyin'] || row['Pinyin'] || '',
      japanese: row['日本語訳'] || row['日本語の解説'] || row['意味'] || row['日本語'] || '',
    }))
    .filter(card => card.pinyin && card.simplified && card.japanese);
}

function startTest() {
  window.speechSynthesis?.cancel();
  quizCards = shuffle([...allCards]).slice(0, Math.min(QUESTIONS_PER_TEST, allCards.length));
  currentIndex = 0;
  okCount = 0;

  els.result.classList.add('hidden');
  els.quiz.classList.remove('hidden');
  showCurrentCard();
}

function showCurrentCard() {
  const card = quizCards[currentIndex];
  flipped = false;

  els.card.classList.remove('flipped');
  els.okBtn.disabled = true;
  els.noBtn.disabled = true;

  const pinyin = card.pinyin || '';
  els.progress.textContent = `${currentIndex + 1} / ${quizCards.length}`;
  els.score.textContent = `OK: ${okCount}`;
  els.pinyin.textContent = pinyin;
  els.answerPinyin.textContent = pinyin;
  els.simplified.textContent = card.simplified;
  els.traditional.textContent = card.traditional || card.simplified;
  els.japanese.textContent = card.japanese;
}

function warmUpSpeechSynthesis() {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.getVoices();
  window.speechSynthesis.onvoiceschanged = () => window.speechSynthesis.getVoices();
}

function getChineseVoice() {
  if (!('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  return voices.find(voice => voice.lang === 'zh-CN')
    || voices.find(voice => voice.lang && voice.lang.toLowerCase().startsWith('zh'))
    || voices.find(voice => /chinese|mandarin|china|中文|普通话/i.test(voice.name))
    || null;
}

function speakCurrentCard() {
  const card = quizCards[currentIndex];
  if (!card || !('speechSynthesis' in window)) {
    alert('このブラウザでは読み上げ機能を利用できません。');
    return;
  }

  window.speechSynthesis.cancel();

  // 拼音を画面に表示し、読み上げは自然に発音されやすい簡体字を使います。
  const text = card.simplified || card.traditional || card.pinyin;
  const utterance = new SpeechSynthesisUtterance(text);
  const voice = getChineseVoice();
  if (voice) utterance.voice = voice;
  utterance.lang = voice?.lang || 'zh-CN';
  utterance.rate = 0.82;
  utterance.pitch = 1;

  window.speechSynthesis.speak(utterance);
}

function handleSpeakerClick(event) {
  event.preventDefault();
  event.stopPropagation();
  speakCurrentCard();
}

function flipCard() {
  if (flipped) return;
  flipped = true;
  els.card.classList.add('flipped');
  els.okBtn.disabled = false;
  els.noBtn.disabled = false;
}

function answer(isOk) {
  if (!flipped) return;
  window.speechSynthesis?.cancel();
  if (isOk) okCount++;

  currentIndex++;
  if (currentIndex >= quizCards.length) {
    showResult();
  } else {
    showCurrentCard();
  }
}

function showResult() {
  els.quiz.classList.add('hidden');
  els.result.classList.remove('hidden');
  els.resultText.textContent = `${okCount} / ${quizCards.length} 点`;
}

function showError(message) {
  els.loading.classList.add('hidden');
  els.error.classList.remove('hidden');
  els.error.textContent = message;
}

function shuffle(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

els.card.addEventListener('click', flipCard);
els.speakerBtn.addEventListener('click', handleSpeakerClick);
els.okBtn.addEventListener('click', () => answer(true));
els.noBtn.addEventListener('click', () => answer(false));
els.restartBtn.addEventListener('click', startTest);

document.addEventListener('keydown', event => {
  const key = event.key.toLowerCase();
  if (key === ' ' || key === 'enter') {
    event.preventDefault();
    flipCard();
  }
  if (key === 'o') answer(true);
  if (key === 'n') answer(false);
});
