import { splitExample } from "./cloze.js";
import { loadUnit, loadUnitIndex, loadUnits } from "./data.js";
import { dialogueSteps, loadDialogue, loadDialogueIndex } from "./dialogue-data.js";
import { renderDialogueRoute } from "./dialogue-view.js";
import { buildChoices, gradeTyped, matchesQuery, shuffle } from "./logic.js";
import {
  dialogueDirection,
  dialogueScene,
  dialogueShowZh,
  getDialogueTermStat,
  getPhraseStat,
  getWordStat,
  isDialogueTermMarked,
  isMarked,
  isPhraseMarked,
  isPhraseReview,
  isReviewWord,
  loadPrefs,
  recordAnswer,
  recordDialogueTerm,
  recordPhraseAnswer,
  resetProgress,
  saveDialogueScene,
  savePrefs,
  setDialogueDirection,
  setDialogueShowZh,
  summarize,
  summarizeStored,
  toggleDialogueTermMarked,
  toggleMarked,
  togglePhraseMarked,
} from "./progress.js";
import { SPEECH_FALLBACK, cancelSpeech, isSpeechSupported, speak, speakSequence } from "./speech.js";
import { escapeHtml } from "./html.js";
import { modeName, renderApp, renderEntries, renderTopbar } from "./views.js";

const PRACTICE_MODES = ["cards", "quiz", "spell", "listen", "cloze", "phrase-cards", "phrase-quiz"];
const PHRASE_MODES = new Set(["phrase-cards", "phrase-quiz"]);
const MODE_TO_SLUG = {
  cards: "flashcard",
  quiz: "quiz",
  spell: "spell",
  listen: "listen",
  cloze: "cloze",
  list: "list",
  "phrase-cards": "phrases",
  "phrase-quiz": "phrase-quiz",
};
const SLUG_TO_MODE = {
  flashcard: "cards",
  quiz: "quiz",
  spell: "spell",
  listen: "listen",
  cloze: "cloze",
  list: "list",
  phrases: "phrase-cards",
  "phrase-quiz": "phrase-quiz",
  cards: "cards",
  "phrase-cards": "phrase-cards",
};
const UNIT_ROUTES = new Set([...PRACTICE_MODES, "list"]);
const app = document.querySelector("#app");

const state = {
  units: [],
  unitIndex: [],
  allUnitsLoaded: false,
  dialogues: [],
  dialogueIndex: [],
  dialogueError: "",
  dialogueId: "",
  dialogueView: "read",
  loading: false,
  loadError: "",
  navToken: 0,
  playingAll: false,
  roleId: "",
  roleLine: 0,
  roleRevealed: false,
  termSession: null,
  prefs: loadPrefs(),
  route: "home",
  query: "",
  dialog: false,
  session: null,
};

function indexMetas(unitId = state.prefs.unitId) {
  if (unitId === "all") return state.unitIndex;
  return state.unitIndex.filter((unit) => unit.id === unitId);
}

function indexWordCount(unitId = state.prefs.unitId) {
  return indexMetas(unitId).reduce((sum, unit) => sum + (unit.wordCount || 0), 0);
}

function indexPhraseCount(unitId = state.prefs.unitId) {
  return indexMetas(unitId).reduce((sum, unit) => sum + (unit.phraseCount || 0), 0);
}

function unitNumber(unitId) {
  if (unitId === "all") return "all";
  const match = /^unit-0*(\d+)$/.exec(unitId || "");
  return match ? String(Number(match[1])) : unitId;
}

function modeHref(mode, unitId = state.prefs.unitId) {
  return `#/unit/${unitNumber(unitId)}/${MODE_TO_SLUG[mode]}`;
}

function currentSummary() {
  const expected = indexWordCount();
  if (state.prefs.unitId === "all" && !state.allUnitsLoaded) return summarizeStored(expected);
  const words = unitWords();
  if (!words.length && state.prefs.unitId !== "all") {
    return { correct: 0, wrong: 0, answered: 0, marked: 0, review: 0, total: expected, rate: null };
  }
  return summarize(words);
}

function allWords() {
  return state.units.flatMap((unit) => unit.words);
}

function unitWords() {
  if (state.prefs.unitId === "all") return allWords();
  const unit = state.units.find((item) => item.id === state.prefs.unitId);
  return unit ? unit.words : allWords();
}

function phrasePool() {
  const units = state.prefs.unitId === "all"
    ? state.units
    : state.units.filter((item) => item.id === state.prefs.unitId);
  return units.flatMap((unit) => unit.phrases || []);
}

function scopedPhrases() {
  const phrases = phrasePool();
  if (state.prefs.scope === "review") return phrases.filter((phrase) => isPhraseReview(phrase.id));
  return phrases;
}

function isPhraseMode(mode) {
  return PHRASE_MODES.has(mode);
}

function scopedWords() {
  const words = unitWords();
  if (state.prefs.scope === "review") return words.filter((word) => isReviewWord(word.id));
  return words;
}

function presentItem(item, kind) {
  const phrase = kind === "phrase";
  const stat = phrase ? getPhraseStat(item.id) : getWordStat(item.id);
  const marked = phrase ? isPhraseMarked(item.id) : isMarked(item.id);
  return { ...item, marked, correct: stat.correct, wrong: stat.wrong };
}

function presentWord(word) {
  return presentItem(word, "word");
}

function currentWord() {
  const session = state.session;
  if (!session || session.empty || session.done) return null;
  return session.queue[session.index] || null;
}

function eyebrow() {
  if (state.prefs.unitId === "all") return "全部單元";
  const unit = state.unitIndex.find((item) => item.id === state.prefs.unitId);
  if (!unit) return "全部單元";
  return [unit.level, unit.title].filter(Boolean).join(" · ");
}

function listWords() {
  return scopedWords().filter((word) => matchesQuery(word, state.query)).map(presentWord);
}

function buildVm() {
  const session = state.session;
  return {
    route: state.route,
    units: state.unitIndex.map((unit) => ({
      id: unit.id,
      level: unit.level,
      title: unit.title,
      count: unit.wordCount || 0,
    })),
    unitId: state.prefs.unitId,
    scope: state.prefs.scope,
    allCount: indexWordCount("all"),
    phraseCount: indexPhraseCount(),
    summary: currentSummary(),
    speechOk: isSpeechSupported(),
    eyebrow: eyebrow(),
    query: state.query,
    listWords: state.route === "list" ? listWords() : [],
    dialog: state.dialog,
    session: session ? presentSession(session) : null,
    modeHrefs: Object.fromEntries(Object.keys(MODE_TO_SLUG).map((mode) => [mode, modeHref(mode)])),
    loading: state.loading,
    loadError: state.loadError,
    dialogueList: state.dialogueIndex.map((item) => ({
      id: item.id,
      title: item.title,
      parts: "閱讀、角色扮演、重點單字",
    })),
    dialogueError: state.dialogueError,
  };
}

function presentSession(session) {
  const word = currentWord();
  const total = session.queue.length;
  const index = Math.min(session.index + 1, Math.max(total, 1));
  return {
    mode: session.mode,
    modeName: modeName(session.mode),
    index,
    total,
    percent: total ? Math.round((index / total) * 100) : 0,
    done: session.done,
    empty: session.empty,
    blocked: session.blocked,
    word: word ? presentItem(word, session.kind) : null,
    flipped: session.flipped,
    phase: session.phase,
    result: session.result,
    answer: session.answer,
    hint: session.hint,
    canPrev: session.index > 0,
    canNext: session.index < total - 1,
    choices: (session.choices || []).map((choice) => ({ ...choice, state: choiceState(session, choice.id) })),
    asked: session.asked,
    direction: session.direction,
    roundCorrect: session.roundCorrect,
    roundWrong: session.roundWrong,
    note: session.note,
    error: session.error,
    speechOk: isSpeechSupported(),
    surface: session.surface,
  };
}

function choiceState(session, id) {
  if (session.phase !== "feedback") return "";
  const word = currentWord();
  if (word && id === word.id) return "is-correct";
  if (id === session.picked) return "is-wrong";
  return "is-dim";
}

function pageTitle() {
  if (state.loading) return "載入中 · 英文單字練習";
  if (state.route === "dialogues") return "情境對話 · 英文單字練習";
  if (state.route === "dialogue") {
    const scene = currentDialogue();
    return `${scene ? scene.title : "情境對話"} · 英文單字練習`;
  }
  if (state.route === "unit") return `${eyebrow()} · 英文單字練習`;
  return state.route === "home" ? "英文單字練習" : `${modeName(state.route)} · 英文單字練習`;
}

function render({ keepScroll = false } = {}) {
  const y = keepScroll ? window.scrollY : 0;
  const activeId = document.activeElement?.id;
  const selectionStart = document.activeElement?.selectionStart;
  const selectionEnd = document.activeElement?.selectionEnd;
  const vm = buildVm();
  let body;
  if (state.loading) {
    body = `${renderTopbar(vm)}<main class="stack"><p class="lede">載入中…</p></main>`;
  } else if (state.loadError && state.route !== "home") {
    body = `${renderTopbar(vm)}<main class="stack"><h1>載入失敗</h1><p>${escapeHtml(state.loadError)}</p><a class="back" href="#/">回首頁</a></main>`;
  } else if (isDialogueRoute(state.route)) {
    body = renderDialogueRoute(dialogueModel(vm));
  } else {
    body = renderApp(vm);
  }
  app.innerHTML = body;
  document.title = pageTitle();
  if (keepScroll) window.scrollTo(0, y);
  else window.scrollTo(0, 0);
  if (keepScroll && activeId) {
    const next = document.getElementById(activeId);
    if (next) {
      next.focus();
      if (typeof selectionStart === "number" && typeof next.setSelectionRange === "function") {
        next.setSelectionRange(selectionStart, selectionEnd ?? selectionStart);
      }
    }
  }
  afterRender();
}

function afterRender() {
  if (state.dialog) {
    document.querySelector("[data-action='cancel-reset']")?.focus();
    return;
  }
  const session = state.session;
  const input = document.getElementById("answer");
  if (input && session?.phase === "ask" && document.activeElement !== input && window.matchMedia("(pointer: fine)").matches) {
    input.focus();
  }
  if (!session || session.mode !== "listen" || session.phase !== "ask" || session.empty || session.done) return;
  if (session.spokenIndex === session.index) return;
  session.spokenIndex = session.index;
  const word = currentWord();
  if (word && isSpeechSupported()) speak(word.word);
}

function announce(text) {
  const live = document.getElementById("live");
  if (live) live.textContent = text;
}

function unitsReady(unitId) {
  if (unitId === "all") return state.allUnitsLoaded;
  return state.units.some((unit) => unit.id === unitId && Array.isArray(unit.words));
}

async function ensureUnits(unitId) {
  if (!unitId || unitId === "all") {
    if (state.allUnitsLoaded) return;
    state.units = await loadUnits(state.unitIndex);
    state.allUnitsLoaded = true;
    return;
  }
  const meta = state.unitIndex.find((unit) => unit.id === unitId);
  if (!meta) throw new Error("找不到這個單元。");
  if (unitsReady(unitId)) return;
  const unit = await loadUnit(meta);
  state.units = state.units.filter((item) => item.id !== unit.id).concat(unit);
}

function dialogueReady(dialogueId) {
  return state.dialogues.some((item) => item.id === dialogueId);
}

async function ensureDialogue(dialogueId) {
  if (dialogueReady(dialogueId)) return;
  const meta = state.dialogueIndex.find((item) => item.id === dialogueId);
  if (!meta) throw new Error("找不到這個情境。");
  const scene = await loadDialogue(meta);
  state.dialogues = state.dialogues.filter((item) => item.id !== scene.id).concat(scene);
}

function parseUnitId(token) {
  if (token === "all") return "all";
  if (/^\d+$/.test(token)) return `unit-${token.padStart(2, "0")}`;
  const prefixed = /^unit-(\d+)$/.exec(token);
  if (prefixed) return `unit-${prefixed[1].padStart(2, "0")}`;
  return "";
}

function readHash() {
  const raw = location.hash.replace(/^#\/?/, "");
  const unit = /^unit\/([a-z0-9-]+)(?:\/([a-z-]+))?$/.exec(raw);
  if (unit) {
    const unitId = parseUnitId(unit[1]);
    const mode = unit[2] ? SLUG_TO_MODE[unit[2]] || "" : "";
    return { route: mode || "unit", unitId, dialogueId: "", view: "read" };
  }
  const dialogue = /^dialogue\/([a-z0-9-]+)(?:\/([a-z]+))?$/.exec(raw);
  if (dialogue) {
    const views = new Set(["read", "role", "terms", "cards", "quiz", "patterns"]);
    const view = views.has(dialogue[2]) ? dialogue[2] : "read";
    return { route: "dialogue", unitId: "", dialogueId: dialogue[1], view };
  }
  const known = new Set(["", "cards", "quiz", "spell", "listen", "cloze", "list", "phrase-cards", "phrase-quiz", "dialogues"]);
  if (!known.has(raw)) return { route: "home", unitId: "", dialogueId: "", view: "read" };
  return { route: raw === "" ? "home" : raw, unitId: "", dialogueId: "", view: "read" };
}

async function applyHash() {
  const token = state.navToken + 1;
  state.navToken = token;
  cancelSpeech();
  state.playingAll = false;
  const next = readHash();
  if (next.unitId) state.prefs.unitId = next.unitId;
  state.dialogueId = next.dialogueId;
  state.dialogueView = next.view;
  state.loadError = "";
  const needsUnits = UNIT_ROUTES.has(next.route);
  const needsDialogue = next.route === "dialogue";
  const ready = (!needsUnits || unitsReady(state.prefs.unitId)) && (!needsDialogue || dialogueReady(next.dialogueId));
  if (!ready) {
    state.loading = true;
    state.route = next.route;
    state.session = null;
    state.termSession = null;
    render();
  }
  try {
    if (needsUnits) await ensureUnits(state.prefs.unitId);
    if (needsDialogue) await ensureDialogue(next.dialogueId);
  } catch (error) {
    if (token !== state.navToken) return;
    state.loading = false;
    state.loadError = error instanceof Error ? error.message : "載入失敗。";
    state.route = next.route;
    render();
    return;
  }
  if (token !== state.navToken) return;
  state.loading = false;
  go(next.route);
}

function rememberPrefs() {
  if (state.prefs.unitId !== "all" && !state.unitIndex.some((unit) => unit.id === state.prefs.unitId)) {
    state.prefs.unitId = "all";
  }
  savePrefs(state.prefs);
}

function isDialogueRoute(route) {
  return route === "dialogues" || route === "dialogue";
}

function go(route) {
  cancelSpeech();
  state.playingAll = false;
  state.route = route;
  state.dialog = false;
  if (isDialogueRoute(route) || route === "home" || route === "list" || route === "unit") state.session = null;
  else startSession(route);
  if (route === "dialogue") openDialogueView();
  else state.termSession = null;
  render();
}

function startSession(mode) {
  switch (mode) {
    case "cards":
    case "quiz":
    case "spell":
    case "listen":
    case "cloze":
    case "phrase-cards":
    case "phrase-quiz":
      break;
    default: {
      const unknown = mode;
      throw new Error(`無法開始這個模式：${String(unknown)}`);
    }
  }
  const phrase = isPhraseMode(mode);
  const pool = phrase ? scopedPhrases() : scopedWords();
  const queue = mode === "cards" || mode === "phrase-cards" ? pool.slice() : shuffle(pool);
  state.session = {
    mode,
    kind: phrase ? "phrase" : "word",
    queue,
    index: 0,
    flipped: false,
    phase: "ask",
    result: null,
    answer: "",
    hint: false,
    picked: null,
    choices: [],
    asked: state.prefs.direction === "zh-en" ? "zh-en" : "en-zh",
    direction: state.prefs.direction,
    roundCorrect: 0,
    roundWrong: 0,
    note: "",
    error: "",
    recorded: false,
    empty: queue.length === 0,
    blocked: false,
    done: false,
    surface: "",
    spokenIndex: -1,
  };
  if (!state.session.empty) prepareQuestion();
}

function askedDirection(session) {
  if (session.direction === "mix") return Math.random() < 0.5 ? "en-zh" : "zh-en";
  return session.direction === "zh-en" ? "zh-en" : "en-zh";
}

function prepareQuestion() {
  const session = state.session;
  const word = currentWord();
  session.phase = "ask";
  session.result = null;
  session.answer = "";
  session.hint = false;
  session.picked = null;
  session.error = "";
  session.recorded = false;
  session.flipped = false;
  session.blocked = false;
  session.surface = "";
  if (!word) return;
  if (session.mode === "quiz" || session.mode === "phrase-quiz") {
    session.asked = askedDirection(session);
    const pool = session.kind === "phrase" ? phrasePool() : unitWords();
    session.choices = buildChoices(word, pool, session.asked);
    session.blocked = session.choices.length < 2;
  }
  if (session.mode === "cloze") {
    const parts = splitExample(word.example, word.word);
    session.surface = parts.surface;
  }
}

function settle(ok) {
  const session = state.session;
  const word = currentWord();
  if (!session || !word || session.recorded) return;
  session.recorded = true;
  session.result = ok ? "correct" : "wrong";
  session.phase = "feedback";
  if (session.kind === "phrase") recordPhraseAnswer(word.id, ok);
  else recordAnswer(word.id, ok);
  if (ok) session.roundCorrect += 1;
  else session.roundWrong += 1;
  announce(ok ? `答對了。${word.word}` : `答錯了。正確是 ${word.word}`);
}

function checkAnswer() {
  const session = state.session;
  const word = currentWord();
  if (!session || !word || session.phase !== "ask") return;
  const input = document.getElementById("answer");
  if (input) session.answer = input.value;
  const accepted = session.mode === "cloze" && session.surface
    ? [session.surface, word.word]
    : [word.word];
  const graded = gradeTyped(accepted, session.answer);
  if (graded.empty) {
    session.error = "請先輸入英文。";
    render({ keepScroll: true });
    document.getElementById("answer")?.focus();
    return;
  }
  settle(graded.ok);
  render({ keepScroll: true });
}

function revealAnswer() {
  const session = state.session;
  if (!session || session.phase !== "ask") return;
  settle(false);
  render({ keepScroll: true });
}

function nextQuestion() {
  const session = state.session;
  if (!session) return;
  if (session.index + 1 >= session.queue.length) {
    session.done = true;
    cancelSpeech();
    render();
    announce("這一輪練完了");
    return;
  }
  session.index += 1;
  session.note = "";
  prepareQuestion();
  render();
}

function onScope(value) {
  state.prefs.scope = value === "review" ? "review" : "all";
  rememberPrefs();
  render({ keepScroll: true });
}

function onUnit(unitId) {
  state.prefs.unitId = unitId;
  rememberPrefs();
  render({ keepScroll: true });
  if (unitId !== "all" && !unitsReady(unitId)) {
    ensureUnits(unitId).then(() => {
      if (state.route === "home" && state.prefs.unitId === unitId) render({ keepScroll: true });
    }).catch(() => {});
  }
}

function onDirection(value) {
  const allowed = ["en-zh", "zh-en", "mix"];
  if (!allowed.includes(value)) return;
  state.prefs.direction = value;
  rememberPrefs();
  if (state.session) {
    state.session.direction = value;
    if (state.session.phase === "ask" && state.session.mode === "quiz") prepareQuestion();
  }
  render({ keepScroll: true });
}

function onMark(wordId) {
  if (!wordId) return;
  const phrase = state.session?.kind === "phrase";
  const marked = phrase ? togglePhraseMarked(wordId) : toggleMarked(wordId);
  announce(marked ? "已標記不熟" : "已取消不熟");
  render({ keepScroll: true });
}

function currentDialogue() {
  return state.dialogues.find((item) => item.id === state.dialogueId) || null;
}

function activeRole(scene) {
  if (!scene) return null;
  return scene.roles.find((role) => role.id === state.roleId) || scene.roles[0] || null;
}

function openDialogueView() {
  const scene = currentDialogue();
  if (!scene) {
    state.termSession = null;
    return;
  }
  if (state.dialogueView === "role") {
    const saved = dialogueScene(scene.id);
    const playable = scene.roles.filter((role) => role.playable !== false);
    const known = playable.some((role) => role.id === saved.roleId);
    state.roleId = known ? saved.roleId : (playable.some((role) => role.id === "P") ? "P" : playable[0].id);
    const total = dialogueSteps(scene).length;
    state.roleLine = Math.min(saved.line, total);
    state.roleRevealed = false;
    state.termSession = null;
    return;
  }
  if (state.dialogueView === "cards" || state.dialogueView === "quiz") {
    ensureTermSession();
    return;
  }
  state.termSession = null;
}

function saveRole() {
  const scene = currentDialogue();
  if (!scene) return;
  saveDialogueScene(scene.id, { roleId: state.roleId, line: state.roleLine });
}

function chooseRole(roleId) {
  const scene = currentDialogue();
  if (!scene || !scene.roles.some((role) => role.id === roleId && role.playable !== false)) return;
  if (state.roleId === roleId) return;
  state.roleId = roleId;
  state.roleLine = 0;
  state.roleRevealed = false;
  saveRole();
  render();
}

function moveRole(delta) {
  const scene = currentDialogue();
  if (!scene) return;
  const total = dialogueSteps(scene).length;
  const next = state.roleLine + delta;
  if (next < 0 || next > total) return;
  state.roleLine = next;
  state.roleRevealed = false;
  saveRole();
  render();
}

function lineById(lineId) {
  const scene = currentDialogue();
  if (!scene) return null;
  return dialogueSteps(scene).find((step) => step.id === lineId) || null;
}

function speakLine(lineId) {
  const line = lineById(lineId);
  if (!line || line.kind !== "line") return;
  const scene = currentDialogue();
  const role = scene?.roles.find((item) => item.id === line.role);
  onSpeak(line.en, 0.92, role ? role.voice : 0);
}

function playableLines(scene) {
  return dialogueSteps(scene)
    .filter((step) => step.kind === "line")
    .map((step) => {
      const role = scene.roles.find((item) => item.id === step.role);
      return { text: step.en, voiceSlot: role ? role.voice : 0 };
    });
}

function togglePlayAll() {
  if (state.playingAll) {
    state.playingAll = false;
    cancelSpeech();
    render({ keepScroll: true });
    return;
  }
  const scene = currentDialogue();
  if (!scene) return;
  const items = playableLines(scene);
  state.playingAll = true;
  render({ keepScroll: true });
  const ok = speakSequence(items, {
    ondone: () => {
      state.playingAll = false;
      if (state.route === "dialogue") render({ keepScroll: true });
    },
  });
  if (!ok) {
    state.playingAll = false;
    announce(SPEECH_FALLBACK);
    render({ keepScroll: true });
  }
}

function currentTerm() {
  const session = state.termSession;
  if (!session || session.empty || session.done) return null;
  return session.queue[session.index] || null;
}

function termWord(term) {
  return { id: term.id, word: term.en, zh: term.zh, pos: "" };
}

function prepareTermQuestion() {
  const session = state.termSession;
  const term = currentTerm();
  if (!session) return;
  session.phase = "ask";
  session.result = null;
  session.picked = null;
  session.recorded = false;
  session.flipped = false;
  session.choices = [];
  if (!term || session.view !== "quiz") return;
  const pool = session.queue.map(termWord);
  session.choices = buildChoices(termWord(term), pool, session.asked);
}

function ensureTermSession() {
  const scene = currentDialogue();
  const view = state.dialogueView;
  if (!scene || !scene.terms.length) {
    state.termSession = {
      dialogueId: scene?.id || "",
      view,
      queue: [],
      index: 0,
      empty: true,
      done: false,
    };
    return;
  }
  const direction = dialogueDirection() === "zh-en" ? "zh-en" : "en-zh";
  const queue = view === "cards" ? scene.terms.slice() : shuffle(scene.terms.slice());
  state.termSession = {
    dialogueId: scene.id,
    view,
    queue,
    index: 0,
    flipped: false,
    phase: "ask",
    result: null,
    picked: null,
    choices: [],
    asked: direction,
    direction,
    roundCorrect: 0,
    roundWrong: 0,
    recorded: false,
    done: false,
    empty: false,
  };
  if (view === "quiz") prepareTermQuestion();
}

function presentTerm(term) {
  const stat = getDialogueTermStat(term.id);
  return {
    ...term,
    marked: isDialogueTermMarked(term.id),
    correct: stat.correct,
    wrong: stat.wrong,
  };
}

function termChoiceState(session, id) {
  if (session.phase !== "feedback") return "";
  const term = currentTerm();
  if (term && id === term.id) return "is-correct";
  if (id === session.picked) return "is-wrong";
  return "is-dim";
}

function presentTermSession() {
  const session = state.termSession;
  if (!session) return null;
  const term = currentTerm();
  const total = session.queue.length;
  return {
    empty: session.empty,
    done: session.done,
    index: Math.min(session.index + 1, Math.max(total, 1)),
    total,
    canPrev: session.index > 0,
    canNext: session.index < total - 1,
    flipped: session.flipped,
    phase: session.phase,
    result: session.result,
    asked: session.asked,
    direction: session.direction,
    roundCorrect: session.roundCorrect,
    roundWrong: session.roundWrong,
    term: term ? presentTerm(term) : null,
    choices: (session.choices || []).map((choice) => ({
      ...choice,
      state: termChoiceState(session, choice.id),
    })),
  };
}

function dialogueModel(vm) {
  const scene = state.route === "dialogue" ? currentDialogue() : null;
  return {
    route: state.route,
    error: state.dialogueError,
    list: vm.dialogueList,
    topbar: renderTopbar(vm),
    scene,
    view: state.dialogueView,
    showZh: dialogueShowZh(),
    playingAll: state.playingAll,
    speechOk: vm.speechOk,
    steps: scene ? dialogueSteps(scene) : [],
    roleId: scene ? (activeRole(scene)?.id || "") : "",
    lineIndex: state.roleLine,
    revealed: state.roleRevealed,
    termSession: presentTermSession(),
  };
}

function settleTerm(ok) {
  const session = state.termSession;
  const term = currentTerm();
  if (!session || !term || session.recorded) return;
  session.recorded = true;
  session.result = ok ? "correct" : "wrong";
  session.phase = "feedback";
  recordDialogueTerm(term.id, ok);
  if (ok) session.roundCorrect += 1;
  else session.roundWrong += 1;
  announce(ok ? `答對了。${term.en}` : `答錯了。正確是 ${term.en}`);
}

function pickTerm(id) {
  const session = state.termSession;
  const term = currentTerm();
  if (!session || !term || session.phase !== "ask") return;
  session.picked = id;
  settleTerm(id === term.id);
  render({ keepScroll: true });
}

function continueTerm() {
  const session = state.termSession;
  if (!session) return;
  if (session.index + 1 >= session.queue.length) {
    session.done = true;
    render();
    announce("這一輪練完了");
    return;
  }
  session.index += 1;
  prepareTermQuestion();
  render();
}

function moveTerm(delta) {
  const session = state.termSession;
  if (!session || session.empty) return;
  const next = session.index + delta;
  if (next < 0 || next >= session.queue.length) return;
  session.index = next;
  session.flipped = false;
  render();
}

function changeTermDirection(value) {
  if (value !== "en-zh" && value !== "zh-en") return;
  setDialogueDirection(value);
  const session = state.termSession;
  if (!session) return;
  session.direction = value;
  session.asked = value;
  if (session.phase === "ask") prepareTermQuestion();
  render({ keepScroll: true });
}

function onSpeak(text, rate, voiceSlot) {
  const wasPlaying = state.playingAll;
  state.playingAll = false;
  const numeric = Number(rate);
  const safeRate = Number.isFinite(numeric) && numeric > 0 ? numeric : 0.92;
  const slot = voiceSlot == null || voiceSlot === "" ? null : Number(voiceSlot);
  const ok = speak(text, { rate: safeRate, voiceSlot: Number.isFinite(slot) ? slot : null });
  if (!ok) announce(SPEECH_FALLBACK);
  if (wasPlaying && state.route === "dialogue") render({ keepScroll: true });
}

function handleAction(action, element) {
  const session = state.session;
  switch (action) {
    case "scope":
      onScope(element.dataset.value);
      break;
    case "direction":
      onDirection(element.dataset.value);
      break;
    case "open-reset":
      state.dialog = true;
      render({ keepScroll: true });
      break;
    case "cancel-reset":
      state.dialog = false;
      render({ keepScroll: true });
      break;
    case "confirm-reset":
      resetProgress();
      state.dialog = false;
      announce("已清除練習紀錄");
      render();
      break;
    case "speak":
      onSpeak(element.dataset.text, Number(element.dataset.rate), element.dataset.voice);
      break;
    case "replay": {
      const word = currentWord();
      if (word) onSpeak(word.word, 0.92);
      break;
    }
    case "mark":
      onMark(element.dataset.id);
      break;
    case "flip":
      if (session) {
        session.flipped = !session.flipped;
        session.note = "";
        render({ keepScroll: true });
      }
      break;
    case "prev":
      if (session && session.index > 0) {
        session.index -= 1;
        session.note = "";
        prepareQuestion();
        render();
      }
      break;
    case "next":
      if (session && session.index < session.queue.length - 1) {
        session.index += 1;
        session.note = "";
        prepareQuestion();
        render();
      }
      break;
    case "shuffle":
      if (session) {
        session.queue = shuffle(session.queue);
        session.index = 0;
        session.note = "已打亂順序";
        prepareQuestion();
        render();
      }
      break;
    case "restart-cards":
      if (session) {
        session.index = 0;
        session.note = "";
        prepareQuestion();
        render();
      }
      break;
    case "pick":
      if (session && session.phase === "ask") {
        session.picked = element.dataset.id;
        settle(element.dataset.id === currentWord()?.id);
        render({ keepScroll: true });
      }
      break;
    case "hint":
      if (session) {
        session.hint = true;
        render({ keepScroll: true });
      }
      break;
    case "reveal":
      revealAnswer();
      break;
    case "next-question":
      nextQuestion();
      break;
    case "again":
      if (PRACTICE_MODES.includes(state.route)) startSession(state.route);
      render();
      break;
    case "dialogue-zh":
      setDialogueShowZh(!dialogueShowZh());
      render({ keepScroll: true });
      break;
    case "dialogue-role":
      chooseRole(element.dataset.id);
      break;
    case "play-all":
      togglePlayAll();
      break;
    case "speak-line":
      speakLine(element.dataset.id);
      break;
    case "role-reveal":
      state.roleRevealed = true;
      render({ keepScroll: true });
      break;
    case "role-next":
      moveRole(1);
      break;
    case "role-prev":
      moveRole(-1);
      break;
    case "role-restart":
      state.roleLine = 0;
      state.roleRevealed = false;
      saveRole();
      render();
      break;
    case "term-flip":
      if (state.termSession) {
        state.termSession.flipped = !state.termSession.flipped;
        render({ keepScroll: true });
      }
      break;
    case "term-prev":
      moveTerm(-1);
      break;
    case "term-next":
      moveTerm(1);
      break;
    case "term-pick":
      pickTerm(element.dataset.id);
      break;
    case "term-continue":
      continueTerm();
      break;
    case "term-again":
      ensureTermSession();
      render();
      break;
    case "term-direction":
      changeTermDirection(element.dataset.value);
      break;
    case "term-mark":
      if (element.dataset.id) {
        const marked = toggleDialogueTermMarked(element.dataset.id);
        announce(marked ? "已標記不熟" : "已取消不熟");
        render({ keepScroll: true });
      }
      break;
    default: {
      const unknown = action;
      throw new Error(`未知操作：${String(unknown)}`);
    }
  }
}

function onClick(event) {
  if (event.target.classList?.contains("modal-back")) {
    state.dialog = false;
    render({ keepScroll: true });
    return;
  }
  const element = event.target.closest("[data-action]");
  if (!element || !app.contains(element)) return;
  handleAction(element.dataset.action, element);
}

function onChange(event) {
  if (event.target.id === "unit-select") onUnit(event.target.value);
}

function onInput(event) {
  if (event.target.id === "answer" && state.session) {
    state.session.answer = event.target.value;
    state.session.error = "";
    document.getElementById("form-error")?.remove();
    return;
  }
  if (event.target.id === "search") {
    state.query = event.target.value;
    const list = document.querySelector("#word-list");
    const count = document.querySelector("#list-count");
    const words = listWords();
    if (list) list.innerHTML = renderEntries(words);
    if (count) count.textContent = `${words.length} 個，範圍是${state.prefs.scope === "review" ? "不熟與答錯" : "全部單字"}。`;
  }
}

function onSubmit(event) {
  if (!(event.target instanceof HTMLFormElement)) return;
  event.preventDefault();
  checkAnswer();
}

function onKey(event) {
  if (event.key === "Escape" && state.dialog) {
    state.dialog = false;
    render({ keepScroll: true });
    return;
  }
  const session = state.session;
  if (!session || session.done || session.empty || state.dialog) return;
  const tag = document.activeElement?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
  if (session.mode !== "cards" && session.mode !== "phrase-cards") return;
  if (event.key === "ArrowRight") {
    event.preventDefault();
    handleAction("next", app);
  } else if (event.key === "ArrowLeft") {
    event.preventDefault();
    handleAction("prev", app);
  } else if (event.key === " " && tag !== "BUTTON" && tag !== "A") {
    event.preventDefault();
    handleAction("flip", app);
  } else if (event.key === "s" || event.key === "S") {
    const word = currentWord();
    if (word) onSpeak(word.word, 0.92);
  } else if (event.key === "m" || event.key === "M") {
    const word = currentWord();
    if (word) onMark(word.id);
  }
}

function renderFatal(error) {
  const message = error instanceof Error ? error.message : "發生不明錯誤。";
  app.innerHTML = `<main class="stack fatal">
    <h1>單字載入失敗</h1>
    <p>${escapeHtml(message)}</p>
  </main>`;
}

async function boot() {
  app.innerHTML = `<main class="stack"><p class="lede">載入中…</p></main>`;
  try {
    state.unitIndex = await loadUnitIndex();
    state.dialogueIndex = await loadDialogueIndex();
  } catch (error) {
    renderFatal(error);
    return;
  }
  state.prefs = loadPrefs();
  rememberPrefs();
  window.addEventListener("hashchange", () => { applyHash(); });
  document.addEventListener("keydown", onKey);
  app.addEventListener("click", onClick);
  app.addEventListener("change", onChange);
  app.addEventListener("input", onInput);
  app.addEventListener("submit", onSubmit);
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
  applyHash();
}

boot();
