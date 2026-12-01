export const SPEECH_FALLBACK = "這個瀏覽器不支援語音朗讀（Web Speech API）。請改用 Chrome、Edge 或 Safari。";

let speakToken = 0;

export function isSpeechSupported() {
  return typeof window !== "undefined"
    && typeof window.speechSynthesis !== "undefined"
    && typeof window.SpeechSynthesisUtterance === "function";
}

let voicesPrimed = false;

export function primeVoices() {
  if (!isSpeechSupported() || voicesPrimed) return;
  voicesPrimed = true;
  window.speechSynthesis.getVoices();
  window.speechSynthesis.addEventListener("voiceschanged", () => {
    window.speechSynthesis.getVoices();
  });
}

function pickVoice() {
  const voices = window.speechSynthesis.getVoices();
  const enUs = voices.filter((voice) => /^en-US$/i.test(voice.lang) || /^en-US/i.test(voice.lang));
  const preferred = [/Google US English$/i, /Samantha/i, /Aaron/i, /Nicky/i, /Aria/i, /Jenny/i];
  for (const pattern of preferred) {
    const found = enUs.find((voice) => pattern.test(voice.name));
    if (found) return found;
  }
  return enUs.find((voice) => voice.localService) || enUs[0] || voices.find((voice) => /^en/i.test(voice.lang)) || null;
}

function englishVoices() {
  const voices = window.speechSynthesis.getVoices();
  const english = voices.filter((voice) => /^en(-|$)/i.test(voice.lang));
  const pool = english.length ? english : voices;
  return pool.slice().sort((left, right) => left.name.localeCompare(right.name));
}

function voiceForSlot(slot) {
  if (slot == null) return pickVoice();
  const voices = englishVoices();
  if (!voices.length) return null;
  const index = Math.abs(Number(slot)) || 0;
  return voices[index % voices.length];
}

export function cancelSpeech() {
  speakToken += 1;
  if (!isSpeechSupported()) return;
  window.speechSynthesis.cancel();
}

export function speak(text, { rate = 0.92, voiceSlot = null } = {}) {
  if (!isSpeechSupported()) return false;
  primeVoices();
  const spoken = String(text || "").trim();
  if (!spoken) return false;
  cancelSpeech();
  const token = speakToken + 1;
  speakToken = token;
  const synth = window.speechSynthesis;
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(spoken);
  utterance.lang = "en-US";
  utterance.rate = rate;
  const voice = voiceForSlot(voiceSlot);
  if (voice) utterance.voice = voice;
  synth.resume();
  window.setTimeout(() => {
    if (token !== speakToken) return;
    synth.speak(utterance);
  }, 40);
  return true;
}

export function speakSequence(items, { rate = 0.92, ondone } = {}) {
  if (!isSpeechSupported()) return false;
  primeVoices();
  const list = (items || []).filter((item) => String(item?.text || "").trim());
  if (!list.length) return false;
  cancelSpeech();
  const token = speakToken;
  const synth = window.speechSynthesis;
  let index = 0;

  const finish = () => {
    if (token !== speakToken) return;
    if (ondone) ondone();
  };

  const step = () => {
    if (token !== speakToken) return;
    if (index >= list.length) {
      finish();
      return;
    }
    const item = list[index];
    index += 1;
    const utterance = new SpeechSynthesisUtterance(String(item.text).trim());
    utterance.lang = "en-US";
    utterance.rate = item.rate || rate;
    const voice = voiceForSlot(item.voiceSlot);
    if (voice) utterance.voice = voice;
    let moved = false;
    const next = () => {
      if (moved || token !== speakToken) return;
      moved = true;
      step();
    };
    utterance.onend = next;
    utterance.onerror = next;
    synth.resume();
    synth.speak(utterance);
  };

  window.setTimeout(() => {
    if (token !== speakToken) return;
    step();
  }, 40);
  return true;
}
