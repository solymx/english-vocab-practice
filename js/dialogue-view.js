import { escapeHtml } from "./html.js";
import { SPEECH_FALLBACK } from "./speech.js";

const VIEWS = [
  ["read", "閱讀"],
  ["role", "角色扮演"],
  ["terms", "重點單字"],
  ["patterns", "句型"],
];

const TERM_VIEWS = [
  ["terms", "清單"],
  ["cards", "字卡"],
  ["quiz", "選擇題"],
];

function speakerIcon() {
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 10h3.2L12 6.2v11.6L7.2 14H4v-4zm11.2 2a3.8 3.8 0 0 0-1.9-3.3v6.6A3.8 3.8 0 0 0 15.2 12zm-1.9-6.4v2.05a6.2 6.2 0 0 1 0 8.7v2.05a8.2 8.2 0 0 0 0-12.8z"/></svg>`;
}

function speakIconButton(lineId, label) {
  return `<button type="button" class="icon-btn" data-action="speak-line" data-id="${escapeHtml(lineId)}" aria-label="${escapeHtml(label)}">${speakerIcon()}</button>`;
}

function textSpeakButton(text, label, voice) {
  const voiceAttr = voice == null ? "" : ` data-voice="${voice}"`;
  return `<button type="button" class="btn btn-ghost" data-action="speak" data-text="${escapeHtml(text)}"${voiceAttr}>${speakerIcon()}<span>${escapeHtml(label)}</span></button>`;
}

function shell(vm, main) {
  return `${vm.topbar}
  <main class="stack">
    ${main}
  </main>`;
}

function sceneLinks(scene, view) {
  const links = VIEWS.map(([id, label]) => {
    const on = view === id || (id === "terms" && (view === "cards" || view === "quiz"));
    const href = id === "read"
      ? `#/dialogue/${escapeHtml(scene.id)}`
      : `#/dialogue/${escapeHtml(scene.id)}/${id}`;
    return `<a href="${href}" class="${on ? "is-on" : ""}"${on ? ' aria-current="page"' : ""}>${label}</a>`;
  }).join("");
  return `<nav class="chip-row" aria-label="對話練習">${links}</nav>`;
}

function termLinks(scene, view) {
  const links = TERM_VIEWS.map(([id, label]) => {
    const on = view === id;
    const href = id === "terms" ? "terms" : id;
    return `<a href="#/dialogue/${escapeHtml(scene.id)}/${href}" class="${on ? "is-on" : ""}"${on ? ' aria-current="page"' : ""}>${label}</a>`;
  }).join("");
  return `<nav class="chip-row sub" aria-label="重點單字練習">${links}</nav>`;
}

function roleById(scene, roleId) {
  return scene.roles.find((role) => role.id === roleId) || null;
}

function bubble(scene, line, showZh) {
  if (line.kind === "stage") {
    return `<p class="stage"><span>舞台說明</span>${escapeHtml(line.text)}</p>`;
  }
  const role = roleById(scene, line.role);
  const label = role ? role.label : line.role;
  const zh = showZh ? `<p class="bubble-zh">${escapeHtml(line.zh)}</p>` : "";
  return `<article class="bubble role-${escapeHtml(line.role)}">
    <div class="bubble-head">
      <p class="bubble-role">${escapeHtml(label)}</p>
      ${speakIconButton(line.id, `朗讀${label}的英文`)}
    </div>
    <p class="bubble-en" lang="en">${escapeHtml(line.en)}</p>
    ${zh}
  </article>`;
}

function readView(model) {
  const { scene, showZh, playingAll, speechOk } = model;
  const parts = scene.parts.map((part) => {
    const lines = part.lines.map((line) => bubble(scene, line, showZh)).join("");
    return `<section class="stack">
      <h2 class="part-title"><span lang="en">${escapeHtml(part.title)}</span><small>${escapeHtml(part.zh)}</small></h2>
      <div class="bubbles">${lines}</div>
    </section>`;
  }).join("");
  const zhLabel = showZh ? "隱藏中文" : "顯示中文";
  const playLabel = playingAll ? "停止" : "全部播放";
  return `<div class="action-row two">
      <button type="button" class="btn btn-ghost" data-action="dialogue-zh" aria-pressed="${showZh ? "true" : "false"}">${zhLabel}</button>
      <button type="button" class="btn btn-primary" data-action="play-all" ${speechOk ? "" : "disabled"}>${playLabel}</button>
    </div>
    ${speechOk ? "" : `<p class="warn">${escapeHtml(SPEECH_FALLBACK)}</p>`}
    ${parts}`;
}

function roleSwitcher(scene, roleId) {
  const buttons = scene.roles.filter((role) => role.playable !== false).map((role) => {
    const on = role.id === roleId;
    return `<button type="button" class="${on ? "is-on" : ""}" data-action="dialogue-role" data-id="${escapeHtml(role.id)}" aria-pressed="${on ? "true" : "false"}">${escapeHtml(role.label)}</button>`;
  }).join("");
  return `<div class="segmented wrap" role="group" aria-label="你要扮演的角色">${buttons}</div>`;
}

function roleView(model) {
  const { scene, steps, roleId, lineIndex, revealed, showZh, speechOk } = model;
  const role = roleById(scene, roleId) || scene.roles[0];
  const total = steps.length;
  if (!total) return `<p class="empty">這個情境還沒有對白。</p>`;
  if (lineIndex >= total) {
    return `${roleSwitcher(scene, role.id)}
      <section class="panel stack">
        <h2>這輪角色扮演結束</h2>
        <p class="lede">你扮演的是${escapeHtml(role.label)}。可以換一個角色，或再走一次。</p>
        <button type="button" class="btn btn-primary" data-action="role-restart">再練一次</button>
      </section>`;
  }
  const step = steps[lineIndex];
  const mine = step.kind === "line" && step.role === role.id;
  const showEnglish = step.kind !== "line" || !mine || revealed;
  const showChinese = step.kind === "stage" || mine || showZh;
  const speaker = step.kind === "line" ? roleById(scene, step.role) : null;
  let body = "";
  if (step.kind === "stage") {
    body = `<p class="stage"><span>舞台說明</span>${escapeHtml(step.text)}</p>`;
  } else {
    const english = showEnglish
      ? `<p class="bubble-en" lang="en">${escapeHtml(step.en)}</p>`
      : `<p class="cue">先看中文，說完再看英文。</p>`;
    const chinese = showChinese ? `<p class="bubble-zh">${escapeHtml(step.zh)}</p>` : "";
    const tools = showEnglish
      ? speakIconButton(step.id, "朗讀這句英文")
      : "";
    body = `<article class="bubble role-${escapeHtml(step.role)} is-focus">
      <div class="bubble-head">
        <p class="bubble-role">${escapeHtml(speaker ? speaker.label : step.role)}${mine ? " · 輪到你" : ""}</p>
        ${tools}
      </div>
      ${english}
      ${chinese}
    </article>`;
  }
  const reveal = mine && !revealed
    ? `<button type="button" class="btn btn-primary" data-action="role-reveal">顯示答案</button>`
    : `<button type="button" class="btn btn-primary" data-action="role-next">${lineIndex + 1 >= total ? "完成" : "下一句"}</button>`;
  const back = lineIndex > 0
    ? `<button type="button" class="btn btn-ghost" data-action="role-prev">上一句</button>`
    : `<button type="button" class="btn btn-ghost" disabled>上一句</button>`;
  return `${roleSwitcher(scene, role.id)}
    <p class="field-help">輪到${escapeHtml(role.label)}時，先只看中文。其他角色的英文會留下來給你接話。</p>
    <p class="count">${lineIndex + 1} / ${total}</p>
    <div class="bar" role="progressbar" aria-valuemin="1" aria-valuemax="${total}" aria-valuenow="${lineIndex + 1}" aria-label="角色扮演進度"><span style="width:${Math.round(((lineIndex + 1) / total) * 100)}%"></span></div>
    <p class="eyebrow">${escapeHtml(step.partTitle)} · ${escapeHtml(step.partZh)}</p>
    ${body}
    ${speechOk || step.kind === "stage" ? "" : `<p class="warn">${escapeHtml(SPEECH_FALLBACK)}</p>`}
    <div class="action-row two">${back}${reveal}</div>`;
}

function termList(model) {
  const items = model.scene.terms.map((term) => `<article class="entry">
      <div class="entry-head">
        <button type="button" class="icon-btn" data-action="speak" data-text="${escapeHtml(term.en)}" aria-label="朗讀 ${escapeHtml(term.en)}">${speakerIcon()}</button>
        <div>
          <h2 lang="en">${escapeHtml(term.en)}</h2>
          <p>${escapeHtml(term.zh)}</p>
        </div>
      </div>
    </article>`).join("");
  return `${termLinks(model.scene, "terms")}
    <p class="field-help">${model.scene.terms.length} 個重點單字與片語。</p>
    <div class="word-list">${items || `<p class="empty">這個情境還沒有重點單字。</p>`}</div>`;
}

function termCards(model) {
  const session = model.termSession;
  if (!session || session.empty) {
    return `${termLinks(model.scene, "cards")}<p class="empty">這個情境還沒有重點單字。</p>`;
  }
  const term = session.term;
  const face = session.flipped
    ? `<h2 class="meaning">${escapeHtml(term.zh)}</h2><p class="headword headword-small" lang="en">${escapeHtml(term.en)}</p>`
    : `<h2 class="headword" lang="en">${escapeHtml(term.en)}</h2><button type="button" class="text-btn" data-action="term-flip">看中文</button>`;
  return `${termLinks(model.scene, "cards")}
    <p class="count">${session.index} / ${session.total}</p>
    <article class="study-card">
      <div class="card-tools">${textSpeakButton(term.en, "發音")}
        <button type="button" class="btn btn-mark${term.marked ? " is-on" : ""}" data-action="term-mark" data-id="${escapeHtml(term.id)}" aria-pressed="${term.marked ? "true" : "false"}">${term.marked ? "已標記" : "不熟"}</button>
      </div>
      ${face}
      ${session.flipped ? `<button type="button" class="text-btn" data-action="term-flip">看英文</button>` : ""}
    </article>
    <div class="action-row two">
      <button type="button" class="btn btn-ghost" data-action="term-prev" ${session.canPrev ? "" : "disabled"}>上一個</button>
      <button type="button" class="btn btn-primary" data-action="term-next" ${session.canNext ? "" : "disabled"}>下一個</button>
    </div>`;
}

function termQuiz(model) {
  const session = model.termSession;
  if (!session || session.empty) {
    return `${termLinks(model.scene, "quiz")}<p class="empty">這個情境還沒有重點單字。</p>`;
  }
  if (session.done) {
    return `${termLinks(model.scene, "quiz")}
      <section class="panel stack">
        <h2>這一輪練完了</h2>
        <p class="lede">答對 ${session.roundCorrect} · 答錯 ${session.roundWrong}</p>
        <button type="button" class="btn btn-primary" data-action="term-again">再練一輪</button>
      </section>`;
  }
  const term = session.term;
  const letters = ["A", "B", "C", "D"];
  const prompt = session.asked === "en-zh"
    ? `<p class="ask-label">這個英文是什麼意思？</p><div class="prompt-row"><h2 class="headword" lang="en">${escapeHtml(term.en)}</h2>${textSpeakButton(term.en, "發音")}</div>`
    : `<p class="ask-label">哪個英文是這個意思？</p><h2 class="meaning">${escapeHtml(term.zh)}</h2>`;
  const choices = session.choices.map((choice, index) => `<button type="button" class="choice ${choice.state}" data-action="term-pick" data-id="${escapeHtml(choice.id)}" ${session.phase === "feedback" ? "disabled" : ""}>
      <span class="letter">${letters[index] || ""}</span>
      <span>${escapeHtml(choice.label)}</span>
    </button>`).join("");
  const direction = [
    ["en-zh", "英選中"],
    ["zh-en", "中選英"],
  ].map(([value, label]) => {
    const on = session.direction === value;
    return `<button type="button" class="${on ? "is-on" : ""}" data-action="term-direction" data-value="${value}" aria-pressed="${on ? "true" : "false"}">${label}</button>`;
  }).join("");
  const feedback = session.phase === "feedback"
    ? `<div class="feedback ${session.result === "correct" ? "is-ok" : "is-bad"}" role="status">
        <h3>${session.result === "correct" ? "答對了" : "這次答錯了"}</h3>
        <p class="answer-word" lang="en">${escapeHtml(term.en)}</p>
        <p class="meaning-inline">${escapeHtml(term.zh)}</p>
        <button type="button" class="btn btn-primary" data-action="term-continue">${session.index >= session.total ? "看成績" : "下一題"}</button>
      </div>`
    : "";
  return `${termLinks(model.scene, "quiz")}
    <div class="segmented" role="group" aria-label="選擇題方向">${direction}</div>
    <p class="count">${session.index} / ${session.total}</p>
    <section class="panel stack">
      ${prompt}
      <div class="choices" role="group" aria-label="選項">${choices}</div>
      ${feedback}
    </section>`;
}

function patternView(model) {
  const blocks = model.scene.patterns.map((pattern, index) => {
    const examples = pattern.examples.map((example) => `<li>
        <p lang="en">${escapeHtml(example.en)}</p>
        <p class="example-zh">${escapeHtml(example.zh)}</p>
        ${textSpeakButton(example.en, "朗讀例句")}
      </li>`).join("");
    return `<article class="panel stack">
      <h2>${index + 1}. <span lang="en">${escapeHtml(pattern.pattern)}</span></h2>
      <p>${escapeHtml(pattern.zh)}</p>
      <ul class="pattern-list">${examples}</ul>
    </article>`;
  }).join("");
  return blocks || `<p class="empty">這個情境還沒有句型。</p>`;
}

function sceneBody(model) {
  switch (model.view) {
    case "role":
      return roleView(model);
    case "terms":
      return termList(model);
    case "cards":
      return termCards(model);
    case "quiz":
      return termQuiz(model);
    case "patterns":
      return patternView(model);
    case "read":
      return readView(model);
    default: {
      const unknown = model.view;
      throw new Error(`未知的對話畫面：${String(unknown)}`);
    }
  }
}

export function renderDialogueRoute(model) {
  if (model.route === "dialogues") {
    const cards = model.list.map((item) => `<a class="mode-card" href="#/dialogue/${escapeHtml(item.id)}">
        <span class="mode-index">話</span>
        <span>
          <strong>${escapeHtml(item.title)}</strong>
          <small>${escapeHtml(item.parts)}</small>
        </span>
      </a>`).join("");
    const empty = model.error
      ? `<p class="warn">${escapeHtml(model.error)}</p>`
      : `<p class="empty">還沒有情境。之後可以在 data/dialogues 加新的 JSON。</p>`;
    return shell(model, `
      <a class="back" href="#/">回首頁</a>
      <section class="hero">
        <p class="eyebrow">情境對話</p>
        <h1>選一個情境</h1>
        <p class="lede">閱讀對白、角色扮演，並練該情境的重點單字和句型。</p>
      </section>
      ${model.list.length ? `<section class="mode-grid" aria-label="情境清單">${cards}</section>` : empty}`);
  }

  if (!model.scene) {
    return shell(model, `
      <a class="back" href="#/dialogues">全部情境</a>
      <h1>找不到這個情境</h1>
      <p class="lede">${model.error ? escapeHtml(model.error) : "這個連結沒有對應的對話。"}</p>`);
  }

  const scene = model.scene;
  return shell(model, `
    <a class="back" href="#/dialogues">全部情境</a>
    <section class="hero">
      <p class="eyebrow">情境對話</p>
      <h1>${escapeHtml(scene.title)}</h1>
    </section>
    ${sceneLinks(scene, model.view)}
    ${sceneBody(model)}`);
}
