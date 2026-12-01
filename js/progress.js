const WORD_KEY = "evp.progress.v1";
const PHRASE_KEY = "evp.phrase-progress.v1";
const PREFS_KEY = "evp.prefs.v1";

const caches = {
  [WORD_KEY]: null,
  [PHRASE_KEY]: null,
};

function emptyProgress() {
  return { stats: {}, marked: {} };
}

function read(key) {
  if (caches[key]) return caches[key];
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : emptyProgress();
    if (!parsed || typeof parsed !== "object" || typeof parsed.stats !== "object" || typeof parsed.marked !== "object") {
      caches[key] = emptyProgress();
    } else {
      caches[key] = { stats: parsed.stats, marked: parsed.marked };
    }
  } catch {
    caches[key] = emptyProgress();
  }
  return caches[key];
}

function write(key) {
  try {
    localStorage.setItem(key, JSON.stringify(read(key)));
  } catch {
    // Private mode can reject storage; keep the in-memory copy for this visit.
  }
}

function statOf(key, itemId) {
  const stat = read(key).stats[itemId];
  return {
    correct: stat?.correct || 0,
    wrong: stat?.wrong || 0,
  };
}

function markedOf(key, itemId) {
  return Boolean(read(key).marked[itemId]);
}

function reviewOf(key, itemId) {
  if (markedOf(key, itemId)) return true;
  const stat = statOf(key, itemId);
  return stat.wrong > stat.correct;
}

function recordOf(key, itemId, correct) {
  const data = read(key);
  const current = data.stats[itemId] || { correct: 0, wrong: 0 };
  if (correct) current.correct += 1;
  else current.wrong += 1;
  data.stats[itemId] = current;
  write(key);
  return { correct: current.correct, wrong: current.wrong };
}

function toggleOf(key, itemId) {
  const data = read(key);
  if (data.marked[itemId]) delete data.marked[itemId];
  else data.marked[itemId] = true;
  write(key);
  return Boolean(data.marked[itemId]);
}

export function getWordStat(wordId) {
  return statOf(WORD_KEY, wordId);
}

export function isMarked(wordId) {
  return markedOf(WORD_KEY, wordId);
}

export function isReviewWord(wordId) {
  return reviewOf(WORD_KEY, wordId);
}

export function recordAnswer(wordId, correct) {
  return recordOf(WORD_KEY, wordId, correct);
}

export function toggleMarked(wordId) {
  return toggleOf(WORD_KEY, wordId);
}

export function getPhraseStat(phraseId) {
  return statOf(PHRASE_KEY, phraseId);
}

export function isPhraseMarked(phraseId) {
  return markedOf(PHRASE_KEY, phraseId);
}

export function isPhraseReview(phraseId) {
  return reviewOf(PHRASE_KEY, phraseId);
}

export function recordPhraseAnswer(phraseId, correct) {
  return recordOf(PHRASE_KEY, phraseId, correct);
}

export function togglePhraseMarked(phraseId) {
  return toggleOf(PHRASE_KEY, phraseId);
}

export function resetProgress() {
  caches[WORD_KEY] = emptyProgress();
  caches[PHRASE_KEY] = emptyProgress();
  write(WORD_KEY);
  write(PHRASE_KEY);
}

export function summarize(words) {
  let correct = 0;
  let wrong = 0;
  let marked = 0;
  let review = 0;
  for (const word of words) {
    const stat = getWordStat(word.id);
    correct += stat.correct;
    wrong += stat.wrong;
    if (isMarked(word.id)) marked += 1;
    if (isReviewWord(word.id)) review += 1;
  }
  const answered = correct + wrong;
  return {
    correct,
    wrong,
    answered,
    marked,
    review,
    total: words.length,
    rate: answered ? Math.round((correct / answered) * 100) : null,
  };
}

export function summarizeStored(total) {
  const progress = read(WORD_KEY);
  let correct = 0;
  let wrong = 0;
  for (const stat of Object.values(progress.stats)) {
    correct += Number(stat?.correct) || 0;
    wrong += Number(stat?.wrong) || 0;
  }
  const answered = correct + wrong;
  const marked = Object.keys(progress.marked).length;
  return {
    correct,
    wrong,
    answered,
    marked,
    review: marked,
    total,
    rate: answered ? Math.round((correct / answered) * 100) : null,
  };
}

export function loadPrefs() {
  const fallback = { unitId: "all", scope: "all", direction: "en-zh" };
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    const direction = ["en-zh", "zh-en", "mix"].includes(parsed.direction) ? parsed.direction : "en-zh";
    return {
      unitId: typeof parsed.unitId === "string" ? parsed.unitId : "all",
      scope: parsed.scope === "review" ? "review" : "all",
      direction,
    };
  } catch {
    return fallback;
  }
}

export function savePrefs(prefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage failures; the current visit still keeps prefs in memory.
  }
}

const DIALOGUE_KEY = "evp.dialogue-progress.v1";
let dialogueCache = null;

function emptyDialogue() {
  return { showZh: true, direction: "en-zh", scenes: {}, stats: {}, marked: {} };
}

function normalizeDialogue(parsed) {
  const empty = emptyDialogue();
  if (!parsed || typeof parsed !== "object") return empty;
  const direction = ["en-zh", "zh-en", "mix"].includes(parsed.direction) ? parsed.direction : "en-zh";
  const scenes = parsed.scenes && typeof parsed.scenes === "object" ? parsed.scenes : {};
  const stats = parsed.stats && typeof parsed.stats === "object" ? parsed.stats : {};
  const marked = parsed.marked && typeof parsed.marked === "object" ? parsed.marked : {};
  return {
    showZh: parsed.showZh !== false,
    direction,
    scenes,
    stats,
    marked,
  };
}

function readDialogue() {
  if (dialogueCache) return dialogueCache;
  try {
    const raw = localStorage.getItem(DIALOGUE_KEY);
    dialogueCache = normalizeDialogue(raw ? JSON.parse(raw) : emptyDialogue());
  } catch {
    dialogueCache = emptyDialogue();
  }
  return dialogueCache;
}

function writeDialogue() {
  try {
    localStorage.setItem(DIALOGUE_KEY, JSON.stringify(readDialogue()));
  } catch {
    // Private mode can reject storage; keep the in-memory copy for this visit.
  }
}

export function dialogueShowZh() {
  return readDialogue().showZh;
}

export function setDialogueShowZh(showZh) {
  readDialogue().showZh = Boolean(showZh);
  writeDialogue();
}

export function dialogueDirection() {
  return readDialogue().direction;
}

export function setDialogueDirection(direction) {
  if (!["en-zh", "zh-en", "mix"].includes(direction)) return;
  readDialogue().direction = direction;
  writeDialogue();
}

export function dialogueScene(sceneId) {
  const scene = readDialogue().scenes[sceneId];
  const line = Number(scene?.line);
  return {
    roleId: typeof scene?.roleId === "string" ? scene.roleId : "",
    line: Number.isFinite(line) && line >= 0 ? line : 0,
  };
}

export function saveDialogueScene(sceneId, patch) {
  const current = dialogueScene(sceneId);
  readDialogue().scenes[sceneId] = {
    roleId: typeof patch.roleId === "string" ? patch.roleId : current.roleId,
    line: Number.isFinite(patch.line) && patch.line >= 0 ? patch.line : current.line,
  };
  writeDialogue();
}

export function getDialogueTermStat(termId) {
  const stat = readDialogue().stats[termId];
  return {
    correct: Number(stat?.correct) || 0,
    wrong: Number(stat?.wrong) || 0,
  };
}

export function isDialogueTermMarked(termId) {
  return Boolean(readDialogue().marked[termId]);
}

export function recordDialogueTerm(termId, correct) {
  const progress = readDialogue();
  const stat = progress.stats[termId] || { correct: 0, wrong: 0 };
  if (correct) stat.correct += 1;
  else stat.wrong += 1;
  progress.stats[termId] = stat;
  writeDialogue();
  return stat;
}

export function toggleDialogueTermMarked(termId) {
  const progress = readDialogue();
  progress.marked[termId] = !progress.marked[termId];
  if (!progress.marked[termId]) delete progress.marked[termId];
  writeDialogue();
  return Boolean(progress.marked[termId]);
}
