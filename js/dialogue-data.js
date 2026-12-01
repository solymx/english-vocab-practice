async function fetchJson(url, label) {
  let response;
  try {
    response = await fetch(url);
  } catch {
    throw new Error(`無法讀取 ${label}。請用本機伺服器開啟網站，不要直接點開檔案。`);
  }
  if (!response.ok) throw new Error(`找不到 ${label}（${response.status}）。`);
  try {
    return await response.json();
  } catch {
    throw new Error(`${label} 不是有效的 JSON。`);
  }
}

function requireText(value, label) {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`${label} 缺少文字。`);
  }
  return value;
}

function normalizeRole(role, index, file) {
  const label = `data/dialogues/${file} 的第 ${index + 1} 個角色`;
  const id = requireText(role?.id, label);
  return {
    id,
    name: requireText(role.name, label),
    zh: requireText(role.zh, label),
    label: typeof role.label === "string" && role.label.trim() ? role.label : role.zh,
    voice: Number.isInteger(role.voice) && role.voice >= 0 ? role.voice : index,
    playable: role.playable !== false,
  };
}

function normalizeLine(line, index, file, roles) {
  const label = `data/dialogues/${file} 的第 ${index + 1} 句`;
  const id = requireText(line?.id, label);
  if (line.kind === "stage") {
    return { id, kind: "stage", text: requireText(line.text, label) };
  }
  const role = requireText(line.role, label);
  if (!roles.has(role)) throw new Error(`${label} 的角色 ${role} 沒有定義。`);
  return {
    id,
    kind: "line",
    role,
    en: requireText(line.en, label),
    zh: requireText(line.zh, label),
  };
}

export function dialogueSteps(scene) {
  const steps = [];
  for (const part of scene.parts) {
    for (const line of part.lines) {
      steps.push({
        ...line,
        partId: part.id,
        partTitle: part.title,
        partZh: part.zh,
      });
    }
  }
  return steps;
}

const dialogueCache = new Map();
const seenDialogueIds = new Set();

export async function loadDialogueIndex() {
  const indexUrl = new URL("../data/dialogues/index.json", import.meta.url);
  const index = await fetchJson(indexUrl, "data/dialogues/index.json");
  if (!index || !Array.isArray(index.dialogues)) {
    throw new Error("data/dialogues/index.json 裡找不到 dialogues 陣列。");
  }
  return index.dialogues.map((meta) => {
    if (!meta || typeof meta.id !== "string" || typeof meta.file !== "string") {
      throw new Error("data/dialogues/index.json 的情境資料不完整。");
    }
    if (!/^[a-z0-9-]+\.json$/i.test(meta.file)) {
      throw new Error(`不允許的對話檔名：${meta.file}`);
    }
    return { id: meta.id, title: meta.title || meta.id, file: meta.file };
  });
}

async function fetchDialogue(meta) {
  const fileUrl = new URL(`../data/dialogues/${meta.file}`, import.meta.url);
  const data = await fetchJson(fileUrl, `data/dialogues/${meta.file}`);
  const roles = Array.isArray(data?.roles) ? data.roles.map((role, index) => normalizeRole(role, index, meta.file)) : [];
  if (!roles.length) throw new Error(`data/dialogues/${meta.file} 沒有角色。`);
  const roleIds = new Set(roles.map((role) => role.id));
  if (!Array.isArray(data.parts) || !data.parts.length) {
    throw new Error(`data/dialogues/${meta.file} 沒有 Part。`);
  }

  const ids = new Set();
  const parts = data.parts.map((part, partIndex) => {
    const label = `data/dialogues/${meta.file} 的第 ${partIndex + 1} 個 Part`;
    const lines = Array.isArray(part?.lines) ? part.lines : [];
    if (!lines.length) throw new Error(`${label} 沒有對白。`);
    return {
      id: requireText(part.id, label),
      title: requireText(part.title, label),
      zh: requireText(part.zh, label),
      lines: lines.map((line) => {
        const normalized = normalizeLine(line, ids.size, meta.file, roleIds);
        if (ids.has(normalized.id) || seenDialogueIds.has(normalized.id)) {
          throw new Error(`對話 id 重複：${normalized.id}`);
        }
        ids.add(normalized.id);
        seenDialogueIds.add(normalized.id);
        return normalized;
      }),
    };
  });

  const terms = (Array.isArray(data.terms) ? data.terms : []).map((term, index) => {
    const id = requireText(term?.id, `data/dialogues/${meta.file} 的重點單字`);
    if (seenDialogueIds.has(id)) throw new Error(`對話 id 重複：${id}`);
    seenDialogueIds.add(id);
    return {
      id,
      en: requireText(term.en, id),
      zh: requireText(term.zh, id),
      no: index + 1,
    };
  });

  const patterns = (Array.isArray(data.patterns) ? data.patterns : []).map((pattern) => {
    const id = requireText(pattern?.id, `data/dialogues/${meta.file} 的句型`);
    if (seenDialogueIds.has(id)) throw new Error(`對話 id 重複：${id}`);
    seenDialogueIds.add(id);
    const examples = Array.isArray(pattern.examples) ? pattern.examples : [];
    return {
      id,
      pattern: requireText(pattern.pattern, id),
      zh: requireText(pattern.zh, id),
      examples: examples.map((example, index) => ({
        en: requireText(example?.en, `${id} 的第 ${index + 1} 個例句`),
        zh: requireText(example?.zh, `${id} 的第 ${index + 1} 個例句`),
      })),
    };
  });

  return {
    id: data.id || meta.id,
    title: data.title || meta.title || meta.id,
    roles,
    parts,
    terms,
    patterns,
  };
}

export function loadDialogue(meta) {
  if (!dialogueCache.has(meta.id)) {
    const pending = fetchDialogue(meta).catch((error) => {
      dialogueCache.delete(meta.id);
      throw error;
    });
    dialogueCache.set(meta.id, pending);
  }
  return dialogueCache.get(meta.id);
}

export async function loadDialogues() {
  const index = await loadDialogueIndex();
  return Promise.all(index.map((meta) => loadDialogue(meta)));
}
