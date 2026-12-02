'use strict';

const experience = document.querySelector('#experience');
const magicCanvas = document.querySelector('#magic');
const magic = magicCanvas.getContext('2d');
const mystery = document.querySelector('#mystery');
const explanation = document.querySelector('#explanation');
const roseChapter = document.querySelector('#rose-chapter');
const bloomCopy = document.querySelector('#bloom-copy');
const holdControls = document.querySelector('#hold-controls');
const holdHint = document.querySelector('#hold-hint');
const bloomButton = document.querySelector('#bloom');
const fallback = document.querySelector('#bloom-fallback');
const progressRing = document.querySelector('#progress-ring');
const secretsCopy = document.querySelector('#secrets-copy');
const hotspots = document.querySelector('#hotspots');
const idleHint = document.querySelector('#idle-hint');
const petalNote = document.querySelector('#petal-note');
const discovery = document.querySelector('#discovery');
const lastSecret = document.querySelector('#last-secret');
const secretHint = document.querySelector('#secret-hint');
const finalCopy = document.querySelector('#final-copy');
const skip = document.querySelector('#skip');
const sound = document.querySelector('#sound');
const easter = document.querySelector('#easter');
const finalTitle = document.querySelector('#final-title');
const psLink = document.querySelector('#ps-link');
const scrollCue = document.querySelector('#scroll-cue');

const secretPool = [
  'Original plan: A rose. Backup plan: Ferrero Rochers. Final solution: Both.',
  'Designed for Juveria. Developed by Ossu. Approved by absolutely nobody.',
  "Almost as pretty as you. Unfortunately, that's a rather unfair competition.",
  "The fragrance feature is still under development. Please don't raise a bug report.",
  "Who said a programmer couldn't be a florist?",
  'Ferrero Rochers: delivered. Rose: delivered. Making you smile: pending confirmation.',
  'No thorns included. One dangerous person is enough. 🤭',
  "The rose wasn't cancelled. It was just undergoing a digital transformation.",
  'Disclaimer: Any blushing caused by this rose is entirely intentional.',
  'A virtual rose with a surprisingly non-virtual amount of affection.',
  'Juveria smiling was the primary requirement. Everything else was just implementation.',
  "P.S. You're a little sweeter than those Ferrero Rochers. Don't let it get to your head."
];
const petalCount = 12;
const petalStorage = 'eternal-rose-petals-v3';
const runStorage = 'eternal-rose-run-v1';
const sessionStore = {
  read(key, fallback) {
    try { return JSON.parse(sessionStorage.getItem(key)) ?? fallback; }
    catch { return fallback; }
  },
  write(key, value) {
    try { sessionStorage.setItem(key, JSON.stringify(value)); }
    catch { /* The current experience still works with storage blocked. */ }
  }
};

function validIndexes(list, limit) {
  if (!Array.isArray(list)) return [];
  return [...new Set(list.filter(index => Number.isInteger(index) && index >= 0 && index < limit))];
}

function shuffled(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// Pool indexes of every secret discovered in past experiences.
const seenSecrets = new Set(validIndexes(localPreferences.read(petalStorage, []), secretPool.length));

// Unseen secrets come first; seen ones only fill the remainder, so the pool recycles once exhausted.
function drawSecrets() {
  const indexes = secretPool.map((_, index) => index);
  const unseen = shuffled(indexes.filter(index => !seenSecrets.has(index)));
  const seen = shuffled(indexes.filter(index => seenSecrets.has(index)));
  return [...unseen, ...seen].slice(0, petalCount);
}

function saveRun() {
  sessionStore.write(runStorage, { secrets: run.secrets, opened: [...run.opened] });
}

// Within one session, the assigned secrets and opened petals stay the same until replay.
const savedRun = sessionStore.read(runStorage, null);
const savedSecrets = validIndexes(savedRun?.secrets, secretPool.length);
let run = savedSecrets.length === petalCount
  ? { secrets: savedSecrets, opened: new Set(validIndexes(savedRun.opened, petalCount)) }
  : { secrets: drawSecrets(), opened: new Set() };
saveRun();

const petalButtons = Array.from({ length: petalCount }, (_, index) => {
  const button = document.createElement('button');
  button.className = 'petal';
  button.type = 'button';
  button.setAttribute('aria-label', 'Little secret ' + (index + 1));
  button.setAttribute('aria-pressed', 'false');
  const star = document.createElement('span');
  star.setAttribute('aria-hidden', 'true');
  star.textContent = '✦';
  button.append(star);
  hotspots.append(button);
  return button;
});
const drifting = [];
const magicBursts = [];
const ambient = Array.from({ length: 68 }, () => ({
  x: random(), y: random(), phase: random() * TAU, size: .45 + random() ** 2 * 1.25
}));
let scene = 'mystery';
let since = performance.now();
let skipMotion = false;
let open = 0;
let openTarget = 0;
let autoBloomAt = null;
let fullyOpenAt = null;
let holding = null;
let gesture = null;
let suppressPetalClick = false;
let angle = -.2;
let turn = 0;
let previous = performance.now();
let lastPaint = -Infinity;
let worldWidth = 1;
let worldHeight = 1;
let magicScale = 1;
let focusAfterBloom = false;
let priorModel = '';
let paintedFrame = null;
let nextFinalDrift = Infinity;
let lastDiscovery = Infinity;
let stageVisible = true;
if (typeof IntersectionObserver === 'function') {
  new IntersectionObserver(([entry]) => { stageVisible = entry.isIntersecting; }).observe(stage);
}

// True when the letter is below the viewport. The observer only reports changes, so the
// letter is re-observed each time the explore scene shows it (see setScene).
let letterBelowView = typeof IntersectionObserver !== 'function';
const letterObserver = typeof IntersectionObserver === 'function'
  ? new IntersectionObserver(([entry]) => {
    letterBelowView = !entry.isIntersecting && entry.boundingClientRect.top > 0;
    syncScrollCue();
  })
  : null;

function scrollToLetter() {
  finalTitle.scrollIntoView({ behavior: shortMotion() ? 'auto' : 'smooth', block: 'start' });
  finalTitle.focus({ preventScroll: true });
}

function syncScrollCue() {
  scrollCue.hidden = !(scene === 'explore' && letterBelowView);
}

scrollCue.addEventListener('click', scrollToLetter);
psLink.addEventListener('click', scrollToLetter);

const shortMotion = () => skipMotion || motion.matches;
const focusSection = (selector) => document.querySelector(selector).focus({ preventScroll: true });

function resizeMagic() {
  const bounds = magicCanvas.getBoundingClientRect();
  worldWidth = Math.max(1, bounds.width);
  worldHeight = Math.max(1, bounds.height);
  magicScale = Math.min(devicePixelRatio || 1, compactRenderer.matches ? 1.4 : 1.65);
  magicCanvas.width = Math.round(worldWidth * magicScale);
  magicCanvas.height = Math.round(worldHeight * magicScale);
  paintedFrame = null;
}
if (typeof ResizeObserver === 'function') new ResizeObserver(resizeMagic).observe(experience);
window.addEventListener('resize', resizeMagic);
resizeMagic();

function vibrate(ms) {
  if (!shortMotion() && typeof navigator.vibrate === 'function') navigator.vibrate(ms);
}

function setScene(next, moveFocus = false) {
  if (next === scene) return;
  scene = next;
  since = performance.now();
  paintedFrame = null;
  experience.dataset.scene = next;
  if (next !== 'leaving' && next !== 'hold') delete experience.dataset.textReady;
  const story = next === 'mystery' || next === 'explanation' || next === 'leaving';
  mystery.hidden = next !== 'mystery';
  explanation.hidden = next !== 'explanation' && next !== 'leaving';
  roseChapter.hidden = story;
  bloomCopy.hidden = story || next === 'explore';
  holdControls.hidden = next !== 'hold';
  holdHint.hidden = next !== 'hold';
  bloomButton.hidden = next !== 'hold';
  hotspots.hidden = next !== 'explore';
  secretsCopy.hidden = next !== 'explore';
  melodyNote.hidden = next !== 'explore';
  psLink.hidden = next !== 'explore';
  finalCopy.hidden = next !== 'explore';
  roseAudio.setScene(next);
  if (next === 'explore') {
    if (letterObserver) {
      letterObserver.unobserve(finalTitle);
      letterObserver.observe(finalTitle);
    }
    placePetals();
    updateDiscovery();
    lastDiscovery = since;
    nextFinalDrift = since + 2100;
    if (moveFocus) focusSection('#final-title');
  }
  if (next === 'explanation' || next === 'mystery' || next === 'form') {
    window.scrollTo(0, 0);
    if (next === 'form') resize();
    focusSection(next === 'form' ? '.rose-intro' : '#' + next + '-title');
  }
  if (next === 'hold' && moveFocus) bloomButton.focus({ preventScroll: true });
  syncScrollCue();
}

function pointInScene(event) {
  return [event.clientX, event.clientY];
}

function stageCenter() {
  const box = stage.getBoundingClientRect();
  return [box.left + box.width * .5, box.top + box.height * .36];
}

function burstAt(x, y, count = 20) {
  const limit = compactRenderer.matches ? 90 : 160;
  const now = performance.now();
  const quiet = shortMotion();
  for (let i = 0; i < (quiet ? Math.min(7, count) : count); i++) {
    const a = random() * TAU;
    const speed = 24 + random() * 105;
    magicBursts.push({
      x: x + (quiet ? Math.cos(a) * 22 : 0), y: y + (quiet ? Math.sin(a) * 22 : 0),
      dx: quiet ? 0 : Math.cos(a) * speed,
      dy: quiet ? 0 : Math.sin(a) * speed,
      time: now, life: quiet ? .34 : .48 + random() * 1.18, scale: 1 + random() * 2.5,
      tone: Math.floor(random() * glows.length)
    });
  }
  if (magicBursts.length > limit) magicBursts.splice(0, magicBursts.length - limit);
  paintedFrame = null;
}

function releasePetals(x, y, count, fountain = true) {
  if (shortMotion()) return;
  const now = performance.now();
  const limit = compactRenderer.matches ? 26 : 42;
  for (let i = 0; i < count; i++) {
    drifting.push({
      x: x + (random() - .5) * (fountain ? 100 : worldWidth * .65),
      y: y + (random() - .5) * (fountain ? 45 : worldHeight * .15),
      dx: (random() - .5) * 148,
      dy: fountain ? -55 - random() * 115 : 20 + random() * 35,
      time: now, life: 2.5 + random() * 2.9,
      angle: random() * TAU, tilt: random() * TAU, spin: (random() - .5) * 3,
      size: 4 + random() * 7
    });
  }
  if (drifting.length > limit) drifting.splice(0, drifting.length - limit);
}

function paintMagic(now) {
  if (shortMotion() && magicBursts.length === 0 && paintedFrame === scene) return;
  magic.setTransform(magicScale, 0, 0, magicScale, 0, 0);
  magic.clearRect(0, 0, worldWidth, worldHeight);
  const t = shortMotion() ? 0 : now / 1000;
  const intro = scene === 'mystery' || scene === 'explanation' || scene === 'leaving';
  const gather = scene === 'leaving' ? ease(clamp((now - since) / 420)) : 0;
  const count = compactRenderer.matches ? 33 : ambient.length;
  for (let i = 0; i < count; i++) {
    const f = ambient[i];
    const x = lerp((f.x * worldWidth + Math.sin(t * .19 + f.phase) * 18 + worldWidth) % worldWidth, worldWidth * .5, gather);
    const y = lerp(((f.y * worldHeight - t * (2 + f.size)) % worldHeight + worldHeight) % worldHeight, worldHeight * .42, gather);
    const radius = f.size * 5;
    magic.globalAlpha = (.26 + .30 * Math.sin(t * .65 + f.phase) ** 2) * (intro ? 1 : .61);
    magic.drawImage(glows[i % 3], x - radius, y - radius, radius * 2, radius * 2);
  }
  for (let i = magicBursts.length - 1; i >= 0; i--) {
    const f = magicBursts[i];
    const age = (now - f.time) / 1000;
    const p = age / f.life;
    if (p >= 1) {
      magicBursts.splice(i, 1);
      continue;
    }
    const x = f.x + f.dx * age;
    const y = f.y + f.dy * age;
    const r = f.scale * 3;
    magic.globalAlpha = (1 - p) ** 1.4;
    magic.drawImage(glows[f.tone], x - r, y - r, r * 2, r * 2);
  }
  for (let i = drifting.length - 1; i >= 0; i--) {
    const f = drifting[i];
    const age = (now - f.time) / 1000;
    const p = age / f.life;
    if (p >= 1 || shortMotion()) {
      drifting.splice(i, 1);
      continue;
    }
    const x = f.x + age * f.dx + Math.sin(age * 2 + f.tilt) * 16;
    const y = f.y + age * f.dy + age * age * 28;
    magic.save();
    magic.translate(x, y);
    magic.rotate(f.angle + age * f.spin);
    magic.scale(.24 + .76 * Math.abs(Math.sin(age * 2 + f.tilt)), 1);
    magic.globalAlpha = Math.min(1, age * 8) * (1 - p) ** .69;
    const r = f.size;
    const shade = magic.createLinearGradient(-r, -r, r, r);
    shade.addColorStop(0, '#f28b91');
    shade.addColorStop(.4, '#b53552');
    shade.addColorStop(1, '#5d1229');
    magic.fillStyle = shade;
    magic.beginPath();
    magic.moveTo(0, r * .85);
    magic.bezierCurveTo(r * .85, r * .1, r, -r * 1.05, -.2 * r, -r * .75);
    magic.bezierCurveTo(-r * 1.05, -r * 1.12, -r, r * .18, 0, r * .85);
    magic.fill();
    magic.restore();
  }
  magic.globalAlpha = 1;
  paintedFrame = magicBursts.length || drifting.length ? null : scene;
}

function beginAutomaticBloom(moveFocus = false) {
  if (scene !== 'hold' || autoBloomAt !== null) return;
  holding = null;
  focusAfterBloom = moveFocus;
  autoBloomAt = performance.now() - openTarget * (shortMotion() ? 100 : 930);
}

function completeBloom(now) {
  open = openTarget = 1;
  fullyOpenAt = now;
  holding = null;
  autoBloomAt = null;
  setScene('explore', focusAfterBloom);
  roseAudio.cue('bloom');
  const [x, y] = stageCenter();
  burstAt(x, y, compactRenderer.matches ? 35 : 56);
  releasePetals(x, y, compactRenderer.matches ? 13 : 20);
  vibrate(20);
}

function placePetals() {
  const span = clamp(focal * .37, Math.min(width - 52, 164), width - 52);
  const center = clamp(height * .48 - focal * .14, 72, height - 73);
  const spacing = clamp(focal * .085, 43, 60);
  const wobble = shortMotion() ? 0 : Math.sin(angle) * Math.min(9, span * .04);
  petalButtons.forEach((button, index) => {
    const row = Math.floor(index / 4);
    const col = index % 4;
    const spread = row === 1 ? 1 : .86;
    const left = Math.round(width / 2 + (col / 3 - .5) * span * spread + (row - 1) * 7 + wobble);
    const top = Math.round(center + (row - 1) * spacing + (col === 0 || col === 3 ? 5 : -3));
    const coordinate = left + ':' + top;
    if (button.dataset.position === coordinate) return;
    button.dataset.position = coordinate;
    button.style.left = left + 'px';
    button.style.top = top + 'px';
  });
}

function updateDiscovery() {
  const complete = run.opened.size === petalCount;
  discovery.textContent = run.opened.size + ' of 12 little secrets discovered.';
  lastSecret.hidden = !complete;
  secretHint.hidden = !complete;
  petalButtons.forEach((button, index) => {
    const found = run.opened.has(index);
    button.setAttribute('aria-pressed', String(found));
    button.setAttribute('aria-disabled', String(found && !complete));
  });
  idleHint.hidden = true;
}

function revealPetal(index, button) {
  if (scene !== 'explore') return;
  const fresh = !run.opened.has(index);
  if (!fresh && run.opened.size < petalCount) return;
  run.opened.add(index);
  lastDiscovery = performance.now();
  if (fresh) {
    seenSecrets.add(run.secrets[index]);
    localPreferences.write(petalStorage, [...seenSecrets]);
    saveRun();
  }
  petalButtons.forEach(petal => petal.removeAttribute('aria-current'));
  button.setAttribute('aria-current', 'true');
  const message = document.createElement('p');
  message.className = 'appear';
  message.textContent = secretPool[run.secrets[index]];
  petalNote.replaceChildren(message);
  updateDiscovery();
  if (fresh) {
    const clicked = button.getBoundingClientRect();
    burstAt(clicked.left + clicked.width / 2, clicked.top + clicked.height / 2, 16);
    roseAudio.cue('petal');
    vibrate(10);
  }
}

function reset() {
  if (gesture) cancelGesture();
  holding = null;
  autoBloomAt = null;
  fullyOpenAt = null;
  focusAfterBloom = false;
  open = openTarget = turn = 0;
  angle = -.2;
  progressRing.style.setProperty('--progress', '0%');
  stage.style.setProperty('--bloom-light', '0');
  run = { secrets: drawSecrets(), opened: new Set() };
  saveRun();
  petalButtons.forEach(button => button.removeAttribute('aria-current'));
  petalNote.replaceChildren();
  updateDiscovery();
  resetQuestion();
  drifting.length = magicBursts.length = 0;
  setScene('mystery');
}

function cancelGesture() {
  gesture = null;
  holding = null;
  stage.classList.remove('turning');
}

bloomButton.addEventListener('pointerdown', event => {
  if (scene !== 'hold' || !event.isPrimary || event.button !== 0 || autoBloomAt !== null) return;
  holding = { id: event.pointerId, start: performance.now(), x: event.clientX, y: event.clientY };
  gesture = {
    id: event.pointerId, x: event.clientX, y: event.clientY,
    inRose: true, petal: null, moved: false, direction: null, turn
  };
  if (bloomButton.setPointerCapture) bloomButton.setPointerCapture(event.pointerId);
  vibrate(7);
});
bloomButton.addEventListener('lostpointercapture', event => {
  if (holding?.id === event.pointerId) holding = null;
});
bloomButton.addEventListener('click', event => {
  if (event.detail === 0) beginAutomaticBloom(true);
});
fallback.addEventListener('click', event => beginAutomaticBloom(event.detail === 0));

experience.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0) return;
  const inRose = stage.contains(event.target);
  const petal = event.target.closest('.petal');
  if (event.target.closest('button') && !petal) return;
  suppressPetalClick = false;
  gesture = {
    id: event.pointerId, x: event.clientX, y: event.clientY,
    inRose, petal, moved: false, direction: null, turn
  };
});
window.addEventListener('pointermove', event => {
  if (holding?.id === event.pointerId && Math.hypot(event.clientX - holding.x, event.clientY - holding.y) > 39) {
    holding = null;
  }
  if (gesture?.id !== event.pointerId) return;
  const dx = event.clientX - gesture.x;
  const dy = event.clientY - gesture.y;
  if (Math.hypot(dx, dy) > 12) gesture.moved = true;
  if ((scene !== 'explore' && scene !== 'hold') || holding || !gesture.inRose || !gesture.moved) return;
  if (!gesture.direction) gesture.direction = Math.abs(dx) >= Math.abs(dy) * .75 ? 'turn' : 'vertical';
  if (gesture.direction === 'turn') {
    stage.classList.add('turning');
    turn = gesture.turn + dx * .014;
  }
}, { passive: true });
window.addEventListener('pointerup', event => {
  if (holding?.id === event.pointerId) {
    const duration = performance.now() - holding.start;
    holding = null;
    if (scene === 'hold' && duration >= (shortMotion() ? 450 : 1700)) completeBloom(performance.now());
  }
  if (gesture?.id !== event.pointerId) return;
  const { x, y, moved, petal, direction } = gesture;
  cancelGesture();
  const dx = event.clientX - x;
  const dy = event.clientY - y;
  const upward = dy < -42 && Math.abs(dy) > Math.abs(dx) * .85;
  suppressPetalClick = moved || Math.hypot(dx, dy) > 12;
  const [localX, localY] = pointInScene(event);
  if (scene === 'explore' && upward && direction !== 'turn') {
    burstAt(localX, localY, 20);
    releasePetals(localX, localY, compactRenderer.matches ? 12 : 19);
    vibrate(10);
  } else if (!petal && !suppressPetalClick) {
    burstAt(localX, localY);
    if (event.target.closest('.story, .rose-copy') || event.target === experience) {
      experience.dataset.textReady = 'true';
    }
  }
});
window.addEventListener('pointercancel', event => {
  if (holding?.id === event.pointerId || gesture?.id === event.pointerId) cancelGesture();
  suppressPetalClick = true;
});
window.addEventListener('blur', cancelGesture);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) cancelGesture();
});
stage.addEventListener('contextmenu', event => event.preventDefault());
experience.addEventListener('dragstart', event => event.preventDefault());
hotspots.addEventListener('keydown', event => {
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    turn += event.key === 'ArrowLeft' ? -.24 : .24;
  }
  if (event.key === 'ArrowUp') {
    event.preventDefault();
    const [x, y] = stageCenter();
    burstAt(x, y, 18);
    releasePetals(x, y, 13);
  }
});
petalButtons.forEach((button, i) => button.addEventListener('click', event => {
  if (!suppressPetalClick || event.detail === 0) revealPetal(i, button);
}));

document.querySelector('#curious').addEventListener('click', () => {
  setScene('explanation');
  roseAudio.cue('transition');
  burstAt(worldWidth * .5, worldHeight * .35, 16);
});
document.querySelector('#workaround').addEventListener('click', event => {
  if (scene !== 'explanation') return;
  focusAfterBloom = event.detail === 0;
  setScene('leaving');
  roseAudio.cue('reveal');
  window.setTimeout(() => setScene('form'), shortMotion() ? 0 : 420);
});
document.querySelector('#replay').addEventListener('click', reset);
skip.addEventListener('click', () => {
  skipMotion = !skipMotion;
  experience.dataset.skip = String(skipMotion);
  document.documentElement.dataset.quietMotion = String(skipMotion);
  skip.setAttribute('aria-pressed', String(skipMotion));
  skip.textContent = skipMotion ? 'Animations off' : 'Skip animations';
  priorModel = '';
  paintedFrame = null;
});

const musicPanel = document.querySelector('#music-panel');
const themeChoices = document.querySelector('#theme-choices');
const musicVolume = document.querySelector('#music-volume');
const musicEffects = document.querySelector('#music-effects');
const musicStatus = document.querySelector('#music-status');
const invitation = document.querySelector('#music-invitation');
const melodyNote = document.querySelector('#melody-note');
const melodySecret = document.querySelector('#melody-secret');
const melodyStory = document.querySelector('#melody-story');
const gameView = document.querySelector('#melody-game');
const gameQuiz = document.querySelector('#game-quiz');
const gameOptions = document.querySelector('#game-options');
const gameSubmit = document.querySelector('#game-submit');
const gameReply = document.querySelector('#game-reply');
const gameReplyTitle = document.querySelector('#game-reply-title');
const gameReplyText = document.querySelector('#game-reply-text');
const gameRetry = document.querySelector('#game-retry');
const gameBack = document.querySelector('#game-back');
const melodyArt = document.querySelector('#melody-art');
const melodyStatus = document.querySelector('#melody-status');
const themeButtons = new Map();
const listenButtons = new Map();

for (const theme of soundtrackThemes) {
  const card = theme.card ? document.querySelector('#' + theme.card) : null;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = card ? 'theme-choice is-card' : 'theme-choice';
  if (card) button.setAttribute('aria-haspopup', 'dialog');
  else button.setAttribute('aria-pressed', 'false');
  const icon = document.createElement('span');
  icon.className = 'theme-icon';
  icon.setAttribute('aria-hidden', 'true');
  icon.textContent = theme.icon;
  const text = document.createElement('span');
  text.className = 'theme-text';
  const name = document.createElement('span');
  name.className = 'theme-name';
  name.textContent = theme.label;
  text.append(name);
  if (theme.description) {
    const description = document.createElement('span');
    description.className = 'theme-desc';
    description.textContent = theme.description;
    text.append(description);
  }
  const mark = document.createElement('span');
  mark.className = 'theme-mark';
  mark.setAttribute('aria-hidden', 'true');
  mark.textContent = card ? '›' : '✓';
  button.append(icon, text, mark);
  if (card) {
    button.addEventListener('click', () => openCard(card));
  } else {
    button.addEventListener('click', () => roseAudio.select(theme.id));
    themeButtons.set(theme.id, button);
  }
  themeChoices.append(button);
}

for (const id of guessingGame.options) {
  const theme = soundtrackThemes.find(item => item.id === id);
  const row = document.createElement('div');
  row.className = 'game-option';
  const label = document.createElement('label');
  const radio = document.createElement('input');
  radio.type = 'radio';
  radio.name = 'melody-guess';
  radio.value = id;
  const name = document.createElement('span');
  name.textContent = theme.label;
  label.append(radio, name);
  const listen = document.createElement('button');
  listen.type = 'button';
  listen.className = 'text-button listen-button';
  listen.setAttribute('aria-label', 'Listen to ' + theme.label);
  listen.addEventListener('click', () => toggleListen(id));
  row.append(label, listen);
  gameOptions.append(row);
  listenButtons.set(id, listen);
}

function showDialog(dialog) {
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
}

function hideDialog(dialog) {
  if (typeof dialog.close === 'function') dialog.close();
  else dialog.removeAttribute('open');
}

function openCard(card) {
  showDialog(card);
  spawnMotes(card.querySelector('.card-art'), ['✦', '✧', '♡'], 16);
  card.querySelector('h2').focus({ preventScroll: true });
}

for (const dialog of [musicPanel, easter, melodySecret, ...document.querySelectorAll('.card-dialog')]) {
  dialog.querySelector('.dialog-close').addEventListener('click', () => hideDialog(dialog));
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) hideDialog(dialog);
  });
}

roseAudio.onchange = () => {
  invitation.hidden = roseAudio.invited;
  for (const [id, button] of themeButtons) button.setAttribute('aria-pressed', String(roseAudio.theme === id));
  for (const [id, button] of listenButtons) {
    const playing = roseAudio.theme === id && roseAudio.desired;
    button.textContent = playing ? 'Pause ♪' : 'Listen ♪';
    button.setAttribute('aria-pressed', String(playing));
  }
  musicVolume.value = String(roseAudio.volume);
  musicEffects.checked = roseAudio.effects;
  musicStatus.textContent = roseAudio.error;
  melodyStatus.textContent = roseAudio.error;
  sound.dataset.playing = String(roseAudio.playing);
};
roseAudio.onchange();
document.querySelector('#accept-music').addEventListener('click', () => {
  roseAudio.start();
  document.querySelector('#curious').focus({ preventScroll: true });
});
document.querySelector('#decline-music').addEventListener('click', () => {
  roseAudio.quiet();
  document.querySelector('#curious').focus({ preventScroll: true });
});
sound.addEventListener('click', () => showDialog(musicPanel));
melodyNote.addEventListener('click', () => {
  showMelodyView(false);
  resetGame();
  showDialog(melodySecret);
  roseAudio.cue('chime');
  spawnMotes(melodyArt, ['♪', '♫', '✦'], 14);
  focusSection('#melody-title');
});
melodySecret.addEventListener('close', () => roseAudio.endPreview());
document.querySelector('#melody-game-open').addEventListener('click', () => {
  showMelodyView(true);
  resetGame();
  roseAudio.beginPreview();
  focusSection('#game-title');
});
gameOptions.addEventListener('change', () => {
  gameSubmit.disabled = !checkedGuess();
});
gameSubmit.addEventListener('click', () => {
  const guess = checkedGuess();
  if (!guess) return;
  const correct = guess.value === guessingGame.answer;
  gameQuiz.hidden = true;
  gameReply.hidden = false;
  gameRetry.hidden = correct;
  gameBack.hidden = !correct;
  gameReplyTitle.textContent = correct ? 'Someone remembers! ♡' : 'Not quite, pretty girl. 🤭';
  gameReplyText.textContent = correct
    ? "See? Ossu's music collection has expanded. You may take some credit for that."
    : "Listen a little more closely. I'm sure you'll recognize it.";
  setDialogTitle('game-reply-title');
  focusSection('#game-reply-title');
  if (correct) {
    spawnMotes(melodyArt, ['✦', '♡', '✧', '♡'], 18);
    roseAudio.cue('heart');
  } else {
    roseAudio.cue('playful');
  }
});
gameRetry.addEventListener('click', () => {
  resetGame();
  setDialogTitle('game-title');
  focusSection('#game-title');
});
gameBack.addEventListener('click', () => {
  showMelodyView(false);
  resetGame();
  focusSection('#melody-title');
});

function setDialogTitle(id) {
  melodySecret.setAttribute('aria-labelledby', id);
}

function showMelodyView(game) {
  melodyStory.hidden = game;
  gameView.hidden = !game;
  setDialogTitle(game ? 'game-title' : 'melody-title');
}

function resetGame() {
  for (const radio of gameOptions.querySelectorAll('input')) radio.checked = false;
  gameSubmit.disabled = true;
  gameQuiz.hidden = false;
  gameReply.hidden = true;
}

function checkedGuess() {
  return gameOptions.querySelector('input:checked');
}

function toggleListen(id) {
  if (roseAudio.theme === id && roseAudio.desired) roseAudio.pause();
  else roseAudio.preview(id);
}

function spawnMotes(container, glyphs, count) {
  if (shortMotion()) return;
  container.replaceChildren();
  for (let i = 0; i < count; i++) {
    const glyph = glyphs[i % glyphs.length];
    const mote = document.createElement('span');
    const a = i / count * TAU;
    const radius = 55 + random() * 120;
    mote.className = 'reply-mote';
    mote.classList.toggle('heart', glyph === '♡');
    mote.textContent = glyph;
    mote.style.setProperty('--x', Math.round(Math.cos(a) * radius) + 'px');
    mote.style.setProperty('--y', Math.round(Math.sin(a) * radius) + 'px');
    mote.style.setProperty('--tilt', Math.round((random() - .5) * 90) + 'deg');
    mote.style.setProperty('--size', Math.round(8 + random() * 11) + 'px');
    container.append(mote);
  }
}
musicVolume.addEventListener('input', () => {
  roseAudio.volume = Number(musicVolume.value);
  roseAudio.mix();
  roseAudio.save();
});
musicEffects.addEventListener('change', () => {
  roseAudio.effects = musicEffects.checked;
  if (roseAudio.effects) roseAudio.unlock();
  roseAudio.mix();
  roseAudio.save();
});

const question = document.querySelector('#question');
const reply = document.querySelector('#reply');
const replyArt = document.querySelector('#reply-art');
const answers = [
  ['Mission accomplished. ♡', "That's all I was hoping for.", 'heart'],
  ['Typical Juveria. 🤭', "Fine, I'll leave you to your little secrets.", 'playful'],
  ['Of course you do.', 'Additional chocolate requirements have been forwarded to Ossu. Delivery date subject to availability. 🤭', 'chocolate']
];

function resetQuestion() {
  question.hidden = false;
  reply.hidden = true;
  replyArt.replaceChildren();
  easter.setAttribute('aria-labelledby', 'easter-title');
}

lastSecret.addEventListener('click', () => {
  if (run.opened.size !== petalCount) return;
  resetQuestion();
  showDialog(easter);
  focusSection('#easter-title');
});

document.querySelectorAll('.answer').forEach((button, index) => {
  button.addEventListener('click', () => {
    const [title, message, cue] = answers[index];
    document.querySelector('#reply-title').textContent = title;
    document.querySelector('#reply-text').textContent = message;
    question.hidden = true;
    reply.hidden = false;
    easter.setAttribute('aria-labelledby', 'reply-title');
    focusSection('#reply-title');
    roseAudio.cue(cue);
    vibrate(11);
    if (shortMotion()) return;
    const count = cue === 'heart' ? 19 : 12;
    for (let i = 0; i < count; i++) {
      const mote = document.createElement('span');
      const a = i / count * TAU;
      const radius = 55 + random() * 120;
      mote.className = 'reply-mote';
      if (cue === 'heart' && i % 3 !== 1) {
        mote.classList.add('heart');
        mote.textContent = i % 3 === 0 ? '♡' : '❧';
      } else {
        mote.textContent = cue === 'chocolate' && i % 2 === 0 ? '◆' : '✦';
      }
      mote.style.setProperty('--x', Math.round(Math.cos(a) * radius) + 'px');
      mote.style.setProperty('--y', Math.round(Math.sin(a) * radius) + 'px');
      mote.style.setProperty('--tilt', Math.round((random() - .5) * 90) + 'deg');
      mote.style.setProperty('--size', Math.round(8 + random() * 11) + 'px');
      replyArt.append(mote);
    }
  });
});
document.querySelector('#try-again').addEventListener('click', () => {
  resetQuestion();
  focusSection('#easter-title');
});

function animate(now) {
  const delta = Math.min(50, Math.max(0, now - previous));
  previous = now;
  const reduced = shortMotion();
  const age = now - since;
  let intro = scene === 'form' ? clamp(age / (reduced ? 160 : 3700)) : 1;
  if (scene === 'form' && intro >= 1) {
    setScene('hold', focusAfterBloom);
    intro = 1;
  }
  if (scene === 'hold') {
    if (holding) openTarget = clamp((now - holding.start) / (reduced ? 450 : 1700));
    else if (autoBloomAt !== null) openTarget = clamp((now - autoBloomAt) / (reduced ? 100 : 930));
    else openTarget = Math.max(0, openTarget - delta / 370);
    open = ease(openTarget);
    roseAudio.bloom(open);
    stage.style.setProperty('--bloom-light', String(open * .85));
    progressRing.style.setProperty('--progress', (openTarget * 100).toFixed(1) + '%');
    if (openTarget >= 1) completeBloom(now);
  }

  if (scene === 'explore' && run.opened.size < petalCount && now - lastDiscovery > 10500) idleHint.hidden = false;
  if (scene === 'explore' && !reduced && now >= nextFinalDrift) {
    const [x, y] = stageCenter();
    if (y > -100 && y < worldHeight + 100) releasePetals(x, y - height * .24, 3, false);
    nextFinalDrift = now + 1950;
  }
  const interval = compactRenderer.matches ? 29 : 16;
  if (now - lastPaint >= interval) {
    lastPaint = now;
    if (!roseChapter.hidden && stageVisible) {
      const autoTurn = reduced ? 0 : Math.sin(now * .00065) * .11;
      angle = -.2 + autoTurn + open * .34 + turn;
      const opacity = ease(clamp((intro - .61) / .39));
      const cacheKey = [rendererRevision, width, height, angle, open, opacity].join(':');
      if (cacheKey !== priorModel) {
        drawModel(angle, open, opacity, now);
        priorModel = reduced ? cacheKey : '';
      }
      const reveal = fullyOpenAt === null || reduced ? null : (now - fullyOpenAt) / 1000;
      drawParticles(reduced ? 1 : now / 1000, intro, open, angle, reveal, reduced);
      if (scene === 'explore') placePetals();
    }
    paintMagic(now);
  }
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);
