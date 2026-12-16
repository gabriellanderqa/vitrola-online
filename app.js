{
/* =========================================================
   Vitrola — estante, toca-discos, TV com YouTube e chiado
   ========================================================= */

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wait = ms => new Promise(r => setTimeout(r, ms));
const STORE = 'vitrola.meus.v1';

/* ---------- Geometria do toca-discos (coordenadas do SVG) ---------- */
const C = { x: 205, y: 200 };        // centro do prato
const P = { x: 440, y: 70 };         // pivô do braço
const L = 250;                       // comprimento até a agulha
const R_OUT = 165, R_IN = 72;        // primeiro e último sulco com música
const D = Math.hypot(C.x - P.x, C.y - P.y);
const PHI = Math.atan2(C.y - P.y, C.x - P.x);
// ângulo do braço (graus, relativo ao descanso) para a agulha ficar no raio r
function armFor(r) {
  const cos = clamp((L * L + D * D - r * r) / (2 * L * D), -1, 1);
  return (PHI - Math.acos(cos)) * 180 / Math.PI - 90;
}
const radiusAt = f => R_OUT - clamp(f, 0, 1) * (R_OUT - R_IN);

/* ---------- Links do YouTube ---------- */
function ytId(s) {
  s = String(s || '').trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  try {
    const u = new URL(s);
    if (u.hostname.includes('youtu.be')) return u.pathname.slice(1, 12);
    const v = u.searchParams.get('v');
    if (v && /^[\w-]{11}$/.test(v)) return v;
    const m = u.pathname.match(/\/(embed|shorts|live)\/([\w-]{11})/);
    if (m) return m[2];
  } catch (e) {}
  return null;
}

/* ---------- Capas desenhadas ---------- */
function luminance(hex) {
  const n = parseInt(String(hex).replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  const c = [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });
  return .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
}
const textOn = bg => luminance(bg) > .35 ? '#111' : '#fff';

function wrap(t, max) {
  const words = String(t).split(/\s+/); const lines = [''];
  for (const w of words) {
    const cur = lines[lines.length - 1];
    if ((cur + ' ' + w).trim().length > max && cur) lines.push(w); else lines[lines.length - 1] = (cur + ' ' + w).trim();
  }
  return lines.slice(0, 3);
}

function coverSVG(d) {
  const [a, b, c] = d.cores || ['#e4572e', '#f2b134', '#1b998b'];
  let art = '';
  if (d.estilo === 'listras') {
    art = `<rect width="200" height="200" fill="${esc(a)}"/>` +
      [0, 1, 2, 3, 4, 5].map(i => `<rect x="${-60 + i * 50}" y="-40" width="22" height="300" fill="${esc(i % 2 ? c : b)}" transform="rotate(30 100 100)"/>`).join('');
  } else if (d.estilo === 'circulos') {
    art = `<rect width="200" height="200" fill="${esc(a)}"/>` +
      [110, 85, 60, 35, 12].map((r, i) => `<circle cx="140" cy="140" r="${r}" fill="${esc(i % 2 ? c : b)}"/>`).join('');
  } else if (d.estilo === 'ondas') {
    art = `<rect width="200" height="200" fill="${esc(a)}"/>` +
      [0, 1, 2, 3, 4, 5, 6].map(i => `<path d="M-10 ${95 + i * 16} q 27 -22 55 0 t 55 0 t 55 0 t 55 0" fill="none" stroke="${esc(i % 2 ? c : b)}" stroke-width="7"/>`).join('');
  } else {
    art = `<rect width="200" height="200" fill="${esc(a)}"/><circle cx="100" cy="160" r="78" fill="${esc(b)}"/>` +
      [0, 1, 2, 3, 4].map(i => `<rect x="0" y="${128 + i * 15}" width="200" height="${3 + i * 1.5}" fill="${esc(a)}"/>`).join('');
  }
  const lines = wrap(d.titulo, 13);
  const fill = textOn(a);
  if (d.estilo === 'listras' || d.estilo === 'circulos') art += `<rect width="200" height="${lines.length * 25 + 30}" fill="${esc(a)}"/>`;
  const title = lines.map((l, i) => `<text x="14" y="${40 + i * 25}" font-family="DM Serif Display, Georgia, serif" font-size="25" fill="${fill}">${esc(l)}</text>`).join('');
  const sub = `<text x="14" y="${40 + lines.length * 25 - 4}" font-family="Work Sans, sans-serif" font-size="11" font-weight="600" fill="${fill}" fill-opacity=".8">${esc(d.artista || '')}</text>`;
  const img = d.capa ? `<image href="${esc(d.capa)}" width="200" height="200" preserveAspectRatio="xMidYMid slice"/>` : '';
  return `<svg viewBox="0 0 200 200" aria-hidden="true">${art}${d.capa ? img : title + sub}</svg>`;
}

/* ---------- Biblioteca ---------- */
let baseDiscs = [], myDiscs = [];
function loadMine() { try { myDiscs = JSON.parse(localStorage.getItem(STORE) || '[]'); } catch (e) { myDiscs = []; } }
function saveMine() { try { localStorage.setItem(STORE, JSON.stringify(myDiscs)); } catch (e) {} }
const allDiscs = () => [...baseDiscs, ...myDiscs];
const SIDES = ['A', 'B', 'C', 'D'];            // disco 1: A/B · disco 2 (LP duplo): C/D
const OTHER = { A: 'B', B: 'A', C: 'D', D: 'C' };
const sideTracks = (d, s) => d['lado' + s] || [];
const sidesOf = d => SIDES.filter(s => s === 'A' || s === 'B' || sideTracks(d, s).length);
const lpOf = s => (s === 'C' || s === 'D') ? 2 : 1;

function normalize(d) {
  const fix = arr => (arr || []).map(t => typeof t === 'string' ? { id: ytId(t) } : { ...t, id: ytId(t.id || t.link) }).filter(t => t.id);
  const out = { ...d };
  for (const s of SIDES) if (d['lado' + s]) out['lado' + s] = fix(d['lado' + s]);
  out.ladoA = out.ladoA || []; out.ladoB = out.ladoB || [];
  return out;
}

function renderShelf() {
  const sel = sleeveDisc && sleeveDisc.id;
  $('#shelf').innerHTML = allDiscs().map(d => `
    <div class="album${d.id === sel ? ' sel' : ''}">
      <button class="pick" type="button" data-id="${esc(d.id)}" aria-label="Escolher ${esc(d.titulo)}">${coverSVG(d)}</button>
      ${d.meu ? `<button class="del" type="button" data-del="${esc(d.id)}" aria-label="Remover ${esc(d.titulo)}">Remover</button>` : ''}
      <div class="meta"><strong>${esc(d.titulo)}</strong><span>${esc(d.artista || '')}${d.ano ? ' · ' + esc(d.ano) : ''}</span></div>
    </div>`).join('');
}

// contracapa: imagem, se houver; senão, uma contracapa desenhada com a lista de faixas
function backSVG(d) {
  if (d.contracapa) return `<svg viewBox="0 0 200 200" aria-hidden="true"><rect width="200" height="200" fill="#222"/><image href="${esc(d.contracapa)}" width="200" height="200" preserveAspectRatio="xMidYMid slice"/></svg>`;
  const [a, b] = d.cores || ['#e4572e', '#f2b134'];
  const fg = textOn(a);
  const cut = s => { s = String(s || ''); return s.length > 34 ? s.slice(0, 33) + '…' : s; };
  let y = 30, out = `<rect width="200" height="200" fill="${esc(a)}"/><rect x="0" y="0" width="200" height="6" fill="${esc(b)}"/>` +
    `<text x="14" y="${y}" font-family="DM Serif Display, Georgia, serif" font-size="16" fill="${fg}">${esc(cut(d.titulo))}</text>`;
  y += 13; out += `<text x="14" y="${y}" font-family="Work Sans, sans-serif" font-size="8" fill="${fg}" fill-opacity=".75">${esc(cut(d.artista))}${d.ano ? ' · ' + esc(d.ano) : ''}</text>`;
  const top = y, sides = sidesOf(d).filter(s => sideTracks(d, s).length), two = sides.length > 2;
  sides.forEach((side, k) => {
    const x = two && k >= 2 ? 106 : 14;
    if (two && k === 2) y = top;
    const list = sideTracks(d, side);
    y += 18; out += `<text x="${x}" y="${y}" font-family="Work Sans, sans-serif" font-size="8" font-weight="600" fill="${fg}">LADO ${side}</text>`;
    list.slice(0, 8).forEach((t, i) => { y += 11; out += `<text x="${x}" y="${y}" font-family="Work Sans, sans-serif" font-size="8" fill="${fg}" fill-opacity=".9">${i + 1}. ${esc(two ? (t.titulo || 'Faixa ' + (i + 1)).slice(0, 17) : cut(t.titulo || 'Faixa ' + (i + 1)))}</text>`; });
  });
  return `<svg viewBox="0 0 200 200" aria-hidden="true">${out}</svg>`;
}

/* ---------- Capa / disco escolhido ---------- */
let sleeveDisc = null;
function selectDisc(d) {
  sleeveDisc = d;
  renderShelf();
  const sl = $('#sleeve');
  sl.classList.remove('out', 'empty');
  $('#coverFront').innerHTML = coverSVG(d);
  $('#coverBack').innerHTML = backSVG(d);
  turnCover(false);
  $('#sleeveTools').hidden = false;
  $('#sleeveLabel').style.background = labelColor(d);
  $('#sleeveInfo').innerHTML = `<strong>${esc(d.titulo)}</strong><span>${esc(d.artista || '')}</span><span>Arraste o disco até a vitrola, ou clique nele.</span>`;
  updateSleeve();
  requestAnimationFrame(() => setTimeout(updateSleeve, 120));
  const top = $('.stage').getBoundingClientRect().top;
  if (top < -40 || top > innerHeight * .6) $('.stage').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
}
function updateSleeve() {
  const sl = $('#sleeve');
  const onPlatter = sleeveDisc && S.disc && S.disc.id === sleeveDisc.id;
  sl.classList.toggle('empty', !sleeveDisc || onPlatter);
  sl.classList.toggle('out', !!sleeveDisc && !onPlatter);
  if (sleeveDisc && onPlatter) $('#sleeveInfo').innerHTML = `<strong>${esc(sleeveDisc.titulo)}</strong><span>O disco está na vitrola.</span>`;
}
const labelColor = d => (d.cores && (d.cores[1] || d.cores[0])) || '#e4572e';

/* ---------- Estado ---------- */
const S = {
  disc: null, side: 'A', idx: 0,
  needle: false, motor: false,
  op: 0, pendingFrac: null, ourPause: false, ending: false,
  loadedId: null, playing: false,
};

/* ---------- Desenho do toca-discos ---------- */
const svg = $('#tt');
const platter = $('#platter'), arm = $('#arm'), armShadow = $('#armShadow'), armShadowRot = $('#armShadowRot');
$('#strobe').innerHTML = Array.from({ length: 72 }, (_, i) => {
  const a = i * 5 * Math.PI / 180;
  return `<rect x="${C.x + Math.cos(a) * 176 - 1}" y="${C.y + Math.sin(a) * 176 - 1}" width="2" height="2" fill="#666"/>`;
}).join('');

function drawGrooves() {
  const n = S.disc ? Math.max(1, sideTracks(S.disc, S.side).length) : 1;
  let g = `<circle cx="${C.x}" cy="${C.y}" r="168" fill="none" stroke="#262626" stroke-width="3"/>`;
  for (let r = R_OUT; r > R_IN - 6; r -= 2.2) g += `<circle cx="${C.x}" cy="${C.y}" r="${r.toFixed(1)}" fill="none" stroke="${Math.round(r) % 2 ? '#1b1b1b' : '#0a0a0a'}" stroke-width="1.1"/>`;
  for (let i = 1; i < n; i++) g += `<circle cx="${C.x}" cy="${C.y}" r="${radiusAt(i / n).toFixed(1)}" fill="none" stroke="#333" stroke-width="2.4"/>`;
  $('#grooves').innerHTML = g;
}
function drawLabel() {
  if (!S.disc) return;
  const col = labelColor(S.disc);
  $('#labelBg').setAttribute('fill', col);
  const fg = textOn(col);
  for (const id of ['#labelTitle', '#labelArtist', '#labelSide']) $(id).style.fill = fg;
  const t = S.disc.titulo || '';
  $('#labelTitle').textContent = t.length > 14 ? t.slice(0, 13).trim() + '…' : t;
  $('#labelTitle').style.fontSize = $('#labelTitle').textContent.length > 11 ? '11px' : '';
  const a = S.disc.artista || '';
  $('#labelArtist').textContent = a.length > 22 ? a.slice(0, 21) + '…' : a;
  $('#labelSide').textContent = 'LADO ' + S.side;
  $('#labelLp').textContent = sidesOf(S.disc).length > 2 ? 'DISCO ' + lpOf(S.side) : '33⅓';
}

let platAng = 0, platVel = 0, armAng = 0, armTarget = 0, lift = 1, liftTarget = 1, armWaiters = [];
function moveArm(a) {
  armTarget = a;
  return new Promise(res => armWaiters.push(res));
}

let last = performance.now(), frame = 0;
function tick(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now; frame++;
  // prato: 33⅓ rpm = 200 graus por segundo
  const target = S.motor ? 200 : 0;
  platVel += (target - platVel) * (1 - Math.exp(-dt * (S.motor ? 2.2 : .9)));
  if (!S.motor && platVel < .5) platVel = 0;
  platAng = (platAng + platVel * dt) % 360;
  platter.setAttribute('transform', `rotate(${platAng.toFixed(2)} ${C.x} ${C.y})`);
  $('#led').setAttribute('fill', S.motor ? '#ff3b2f' : '#3a1010');

  // agulha acompanha a música
  if (S.needle && S.playing && player && player.getDuration) {
    const d = player.getDuration(), t = player.getCurrentTime();
    if (d > 0) armTarget = armFor(radiusAt((S.idx + clamp(t / d, 0, 1)) / trackCount()));
  }
  armAng += (armTarget - armAng) * (1 - Math.exp(-dt * 3.2));
  if (Math.abs(armTarget - armAng) < .25) { armAng = armTarget; armWaiters.splice(0).forEach(r => r()); }
  lift += (liftTarget - lift) * (1 - Math.exp(-dt * 8));
  arm.setAttribute('transform', `rotate(${armAng.toFixed(2)} ${P.x} ${P.y})`);
  armShadowRot.setAttribute('transform', `rotate(${armAng.toFixed(2)} ${P.x} ${P.y})`);
  armShadow.setAttribute('transform', `translate(${(4 + lift * 10).toFixed(1)} ${(6 + lift * 12).toFixed(1)})`);

  if (frame % 2 === 0) drawStatic();
  requestAnimationFrame(tick);
}
const trackCount = () => S.disc ? Math.max(1, sideTracks(S.disc, S.side).length) : 1;

/* ---------- Chiado de TV sem sinal ---------- */
const stat = $('#static'), sctx = stat.getContext('2d'), simg = sctx.createImageData(stat.width, stat.height);
const screen = document.querySelector('.tv-screen');
function drawStatic() {
  if (screen.classList.contains('on')) return;
  const d = simg.data;
  for (let i = 0; i < d.length; i += 4) { const v = Math.random() * 200 | 0; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
  sctx.putImageData(simg, 0, 0);
}
function tvOn(on) { screen.classList.toggle('on', on); $('#tvLed').classList.toggle('on', on); }

/* ---------- Áudio: chiado do vinil (Web Audio) ---------- */
let ac = null, master, crackleGain;
function ensureAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  master = ac.createGain(); master.connect(ac.destination);
  crackleGain = ac.createGain(); crackleGain.gain.value = 0; crackleGain.connect(master);
  const src = ac.createBufferSource();
  src.buffer = makeCrackle(); src.loop = true; src.connect(crackleGain); src.start();
}
// 4 voltas do disco (1,8 s cada): chiado + estalos + "tic" a cada volta + ronco grave
function makeCrackle() {
  const sr = ac.sampleRate, rot = 1.8, len = Math.floor(sr * rot * 4);
  const buf = ac.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0, slow = 0, rum = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      lp += (w - lp) * .35; slow += (lp - slow) * .02;
      rum += (w - rum) * .0015;
      d[i] = (lp - slow) * .010 + rum * .35;
    }
    // estalos aleatórios
    const pops = Math.floor(rot * 4 * 9);
    for (let p = 0; p < pops; p++) addPop(d, Math.random() * len | 0, .02 + .28 * Math.random() ** 4, 8 + Math.random() * 60, sr);
    // pequenos chuviscos (grupos de estalos)
    for (let c = 0; c < 6; c++) { const at = Math.random() * len | 0; for (let k = 0; k < 8; k++) addPop(d, at + (Math.random() * sr * .05 | 0), .015 + Math.random() * .04, 6 + Math.random() * 15, sr); }
    // marca que se repete a cada volta
    const off = (ch ? 37 : 0);
    for (let r = 0; r < 4; r++) addPop(d, Math.floor((r * rot + .4) * sr) + off, .09, 30, sr);
  }
  return buf;
}
function addPop(d, at, amp, tau, sr) {
  const sign = Math.random() < .5 ? -1 : 1, n = Math.floor(tau * 6);
  for (let k = 0; k < n && at + k < d.length; k++) {
    const env = Math.exp(-k / tau);
    d[at + k] += sign * amp * env * (k < 2 ? 1 : (Math.random() * 2 - 1) * .7);
  }
}
function oneShot(fn, dur) {
  if (!ac) return;
  const sr = ac.sampleRate, len = Math.floor(sr * dur), buf = ac.createBuffer(1, len, sr), d = buf.getChannelData(0);
  fn(d, sr);
  const s = ac.createBufferSource(); s.buffer = buf; s.connect(master); s.start();
}
// agulha encostando no disco
const playThud = () => oneShot((d, sr) => {
  let lp = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / sr; lp += ((Math.random() * 2 - 1) - lp) * .25;
    d[i] = Math.sin(2 * Math.PI * 58 * t) * Math.exp(-t * 14) * .45 + lp * Math.exp(-t * 35) * .35 + (Math.random() * 2 - 1) * Math.exp(-t * 9) * .02;
  }
}, .6);
// agulha saindo do disco
const playClick = () => oneShot((d, sr) => {
  for (let i = 0; i < d.length; i++) { const t = i / sr; d[i] = (Math.random() * 2 - 1) * Math.exp(-t * 180) * .18; }
}, .08);

const crackleLevel = () => (+$('#volCrackle').value / 100) * 1.6;
function crackle(on) {
  if (!ac) return;
  crackleGain.gain.setTargetAtTime(on ? crackleLevel() : 0, ac.currentTime, on ? .08 : .05);
}

/* ---------- YouTube ---------- */
let player = null, playerReady = false;
window.onYouTubeIframeAPIReady = () => {
  player = new YT.Player('player', {
    width: '100%', height: '100%',
    playerVars: { playsinline: 1, rel: 0, controls: 1, origin: location.origin },
    events: {
      onReady: () => { playerReady = true; player.setVolume(+$('#volMusic').value); },
      onStateChange: onState,
      onError: onYTError,
    },
  });
};
(() => { const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(s); })();

let fadeTimer = null;
function fadeIn(ms = 1200) {
  clearInterval(fadeTimer);
  const target = +$('#volMusic').value; let v = 0;
  player.setVolume(0);
  fadeTimer = setInterval(() => {
    v = Math.min(target, v + target / (ms / 60));
    player.setVolume(v);
    if (v >= target) clearInterval(fadeTimer);
  }, 60);
}

function onState(e) {
  const st = e.data;
  S.playing = st === YT.PlayerState.PLAYING;
  if (st === YT.PlayerState.PLAYING) {
    tvOn(true);
    if (S.pendingFrac != null) {
      const d = player.getDuration();
      if (d > 0) player.seekTo(d * S.pendingFrac, true);
      S.pendingFrac = null;
    }
    learnTitle();
    if (!S.needle) { // usuário apertou play no próprio YouTube
      ensureAudio(); S.needle = true; S.motor = true; liftTarget = 0; crackle(true); syncButtons();
    }
  } else if (st === YT.PlayerState.PAUSED) {
    if (S.needle && !S.ourPause) { S.needle = false; liftTarget = 1; crackle(false); syncButtons(); }
  } else if (st === YT.PlayerState.ENDED) {
    if (S.needle) nextTrack();
  }
}

function onYTError(e) {
  const t = currentTrack();
  const link = t ? `https://www.youtube.com/watch?v=${encodeURIComponent(t.id)}` : 'https://www.youtube.com';
  const why = (e.data === 101 || e.data === 150) ? 'O dono deste vídeo não permite tocar fora do YouTube.' : 'Este vídeo não está disponível.';
  $('#now').innerHTML = `<strong>${esc(t ? t.titulo || 'Faixa ' + (S.idx + 1) : 'Erro')}</strong>${why} <a href="${esc(link)}" target="_blank" rel="noopener">Abrir no YouTube</a>`;
  if (S.needle) { const op = S.op; setTimeout(() => { if (op === S.op && S.needle) nextTrack(); }, 2500); }
}

function learnTitle() {
  const t = currentTrack();
  if (!t) return;
  const vd = player.getVideoData ? player.getVideoData() : null;
  if (!t.titulo && vd && vd.title) {
    t.titulo = vd.title;
    if (S.disc.meu) saveMine();
    renderTracks();
  }
  showNow();
}

/* ---------- Reprodução ---------- */
const currentTrack = () => S.disc ? sideTracks(S.disc, S.side)[S.idx] : null;

function showNow(extra) {
  const t = currentTrack();
  if (!S.disc) { $('#now').textContent = 'A TV liga quando a agulha encostar no disco.'; return; }
  if (!t) { $('#now').innerHTML = `<strong>${esc(S.disc.titulo)}</strong>Este lado está vazio.`; return; }
  const link = `https://www.youtube.com/watch?v=${encodeURIComponent(t.id)}`;
  $('#now').innerHTML = `<strong>${esc(t.titulo || 'Faixa ' + (S.idx + 1))}</strong>${esc(t.artista || S.disc.artista || '')} · Lado ${S.side}, faixa ${S.idx + 1}${extra ? ' · ' + esc(extra) : ''} · <a href="${esc(link)}" target="_blank" rel="noopener">ver no YouTube</a>`;
}

function loadTrack(idx, frac) {
  const t = sideTracks(S.disc, S.side)[idx];
  if (!t) return;
  S.idx = idx; S.ending = false;
  S.pendingFrac = frac > .02 ? frac : null;
  S.loadedId = t.id;
  player.loadVideoById(t.id);
  fadeIn(frac > .02 ? 600 : 1500);
  tvOn(true);
  renderTracks(); showNow();
}

async function dropNeedle({ idx = S.idx, frac = 0, resume = false } = {}) {
  if (!S.disc) { flash('Coloque um disco na vitrola primeiro.'); return; }
  if (!sideTracks(S.disc, S.side).length) { flash('Este lado do disco não tem faixas.'); return; }
  if (!playerReady) { flash('O player do YouTube ainda está carregando. Tente de novo em instantes.'); return; }
  ensureAudio();
  const op = ++S.op;
  if (S.needle) { S.ourPause = true; player.pauseVideo(); crackle(false); setTimeout(() => S.ourPause = false, 400); }
  S.needle = true; S.motor = true; S.ending = false; syncButtons();
  liftTarget = 1;
  await moveArm(armFor(radiusAt((idx + frac) / trackCount())));
  if (op !== S.op) return;
  await wait(platVel < 150 ? 700 : 150);   // espera o prato pegar velocidade
  if (op !== S.op) return;
  liftTarget = 0;
  await wait(220);
  if (op !== S.op) return;
  playThud(); crackle(true);
  if (resume && S.loadedId === sideTracks(S.disc, S.side)[idx]?.id) {
    await wait(500); if (op !== S.op) return;
    fadeIn(700); player.playVideo(); return;
  }
  await wait(frac > .02 ? 400 : 1400);   // sulco de entrada: só chiado
  if (op !== S.op) return;
  loadTrack(idx, frac);
}

function liftNeedle() {
  S.op++;
  if (!S.needle) return;
  S.needle = false; S.ourPause = true;
  if (player && player.pauseVideo) player.pauseVideo();
  setTimeout(() => S.ourPause = false, 500);
  crackle(false); playClick(); liftTarget = 1; syncButtons();
}
function parkArm() { liftNeedle(); liftTarget = 1; armTarget = 0; }

async function nextTrack() {
  const op = ++S.op;
  const n = sideTracks(S.disc, S.side).length;
  S.playing = false;
  if (S.idx + 1 < n) {
    armTarget = armFor(radiusAt((S.idx + 1) / n));
    await wait(S.disc.semPausa ? 0 : 1600); if (op !== S.op || !S.needle) return;   // intervalo entre faixas (álbuns com faixas emendadas não têm)
    loadTrack(S.idx + 1, 0);
  } else {
    // sulco final: fica girando com chiado e depois o braço volta
    S.ending = true;
    armTarget = armFor(R_IN - 8);
    showNow(`fim do lado ${S.side}`);
    await wait(6000); if (op !== S.op) return;
    parkArm(); tvOn(false);
    const nxt = sidesOf(S.disc)[sidesOf(S.disc).indexOf(S.side) + 1];
    const tip = nxt && lpOf(nxt) !== lpOf(S.side) ? `Escolha o Lado ${nxt} para colocar o disco ${lpOf(nxt)}.` : 'Clique em "Virar disco" para ouvir o outro lado.';
    $('#now').innerHTML = `<strong>Fim do lado ${S.side}</strong>${tip}`;
  }
}

/* ---------- Colocar e tirar o disco ---------- */
function platterRect() {
  const m = svg.getScreenCTM(), p = svg.createSVGPoint();
  p.x = C.x - 170; p.y = C.y - 170; const a = p.matrixTransform(m);
  p.x = C.x + 170; p.y = C.y + 170; const b = p.matrixTransform(m);
  return { left: a.x, top: a.y, width: b.x - a.x, height: b.y - a.y };
}
const floating = $('#floating');
function showFloating(rect, disc) {
  $('#floatingLabel').style.background = labelColor(disc);
  Object.assign(floating.style, { left: rect.left + 'px', top: rect.top + 'px', width: rect.width + 'px', height: rect.height + 'px' });
  floating.hidden = false;
}
async function flyFloating(to, ms = 650) {
  const from = floating.getBoundingClientRect();
  const k = f => ({ left: f.left + 'px', top: f.top + 'px', width: f.width + 'px', height: f.height + 'px' });
  try { await floating.animate([k(from), k(to)], { duration: ms, easing: 'cubic-bezier(.2,.8,.2,1)' }).finished; } catch (e) {}
  Object.assign(floating.style, k(to));
}

async function placeOnPlatter(disc, fromRect) {
  if (S.disc) ejectNow(false);
  showFloating(fromRect, disc);
  $('#sleeveVinyl').style.visibility = 'hidden';
  await flyFloating(platterRect());
  floating.hidden = true;
  $('#sleeveVinyl').style.visibility = '';
  S.disc = disc; S.side = 'A'; S.idx = 0; S.loadedId = null;
  drawGrooves(); drawLabel();
  $('#record').setAttribute('opacity', '1');
  $('#sheenGroup').setAttribute('opacity', '1');
  updateSleeve(); renderTracks(); syncButtons();
  $('#now').innerHTML = `<strong>${esc(disc.titulo)}</strong>Disco no prato. Baixe a agulha ou clique nos sulcos.`;
}

function ejectNow(motorOff = true) {
  parkArm();
  if (player && player.stopVideo) player.stopVideo();
  tvOn(false);
  if (motorOff) S.motor = false;
  S.disc = null; S.loadedId = null; S.playing = false;
  $('#record').setAttribute('opacity', '0');
  $('#sheenGroup').setAttribute('opacity', '0');
  updateSleeve(); renderTracks(); syncButtons(); showNow();
}

// vira o disco (mesmo LP) ou troca pelo outro LP de um álbum duplo
async function goToSide(side) {
  if (!S.disc || side === S.side) return;
  parkArm();
  if (player && player.stopVideo) player.stopVideo();
  tvOn(false);
  const anim = lpOf(side) === lpOf(S.side) ? 'flip' : 'swap';
  const rec = $('#record');
  rec.classList.remove('flip', 'swap'); void rec.getBoundingClientRect(); rec.classList.add(anim);
  await wait(anim === 'flip' ? 450 : 600);
  S.side = side; S.idx = 0; S.loadedId = null;
  drawGrooves(); drawLabel(); renderTracks();
  const lp = sidesOf(S.disc).length > 2 ? `Disco ${lpOf(side)}, lado ${side}` : `Lado ${side}`;
  $('#now').innerHTML = `<strong>${lp}</strong>Baixe a agulha para começar.`;
  await wait(anim === 'flip' ? 500 : 650); rec.classList.remove(anim);
}
const flipDisc = () => S.disc && goToSide(OTHER[S.side]);

/* ---------- Arrastar o vinil da capa ---------- */
(() => {
  const v = $('#sleeveVinyl'), tt = $('#turntable');
  let start = null, dragging = false, grab = { x: 0, y: 0 };
  const over = (x, y) => { const r = tt.getBoundingClientRect(); return x > r.left && x < r.right && y > r.top && y < r.bottom; };
  v.addEventListener('pointerdown', e => {
    if (!sleeveDisc) return;
    start = { x: e.clientX, y: e.clientY }; dragging = false;
    const r = v.getBoundingClientRect(); grab = { x: e.clientX - r.left, y: e.clientY - r.top };
    v.setPointerCapture(e.pointerId);
  });
  v.addEventListener('pointermove', e => {
    if (!start) return;
    if (!dragging && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6) {
      dragging = true; ensureAudio();
      showFloating(v.getBoundingClientRect(), sleeveDisc); v.style.visibility = 'hidden';
    }
    if (dragging) {
      floating.style.left = e.clientX - grab.x + 'px'; floating.style.top = e.clientY - grab.y + 'px';
      tt.classList.toggle('drop', over(e.clientX, e.clientY));
    }
  });
  const end = async e => {
    if (!start) return;
    const wasDrag = dragging; start = null; dragging = false; tt.classList.remove('drop');
    if (!wasDrag) { ensureAudio(); placeOnPlatter(sleeveDisc, v.getBoundingClientRect()); return; }
    if (e.type === 'pointerup' && over(e.clientX, e.clientY)) placeOnPlatter(sleeveDisc, floating.getBoundingClientRect());
    else { await flyFloating(v.getBoundingClientRect(), 400); floating.hidden = true; v.style.visibility = ''; }
  };
  v.addEventListener('pointerup', end);
  v.addEventListener('pointercancel', end);
  v.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && sleeveDisc) { e.preventDefault(); ensureAudio(); placeOnPlatter(sleeveDisc, v.getBoundingClientRect()); }
  });
})();

$('#sleeveCover').addEventListener('click', () => {
  if (!sleeveDisc) return;
  if (coverFlipped) { openZoom(); return; }   // na contracapa, clicar amplia
  if (!(S.disc && S.disc.id === sleeveDisc.id)) { ensureAudio(); placeOnPlatter(sleeveDisc, $('#sleeveVinyl').getBoundingClientRect()); }
});

/* ---------- Capa e contracapa ---------- */
let coverFlipped = false, zoomBack = false;
function turnCover(back) {
  coverFlipped = back;
  $('#sleeveCover').classList.toggle('flipped', back);
  $('#btnTurnCover').textContent = back ? 'Ver capa' : 'Ver contracapa';
}
const dlgZoom = $('#dlgZoom');
function drawZoom() {
  const d = sleeveDisc;
  const src = zoomBack ? d.contracapa : d.capa;
  $('#zoomArt').innerHTML = src ? `<img src="${esc(src)}" alt="${zoomBack ? 'Contracapa' : 'Capa'} de ${esc(d.titulo)}">` : (zoomBack ? backSVG(d) : coverSVG(d));
  $('#zoomTurn').textContent = zoomBack ? 'Ver capa' : 'Ver contracapa';
}
function openZoom() { if (!sleeveDisc) return; zoomBack = coverFlipped; drawZoom(); dlgZoom.showModal(); }
$('#btnTurnCover').addEventListener('click', () => turnCover(!coverFlipped));
$('#btnZoom').addEventListener('click', openZoom);
$('#zoomTurn').addEventListener('click', () => { zoomBack = !zoomBack; drawZoom(); });
$('#zoomClose').addEventListener('click', () => dlgZoom.close());
dlgZoom.addEventListener('click', e => { if (e.target === dlgZoom) dlgZoom.close(); });

/* ---------- Clicar nos sulcos para posicionar a agulha ---------- */
$('#hit').addEventListener('click', e => {
  if (!S.disc) { flash('Coloque um disco na vitrola primeiro.'); return; }
  const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
  const q = p.matrixTransform(svg.getScreenCTM().inverse());
  const r = Math.hypot(q.x - C.x, q.y - C.y);
  if (r < R_IN - 4) { flash('Esse é o rótulo. Clique nos sulcos.'); return; }
  const n = trackCount();
  const f = clamp((R_OUT - Math.min(r, R_OUT)) / (R_OUT - R_IN), 0, .999);
  const idx = Math.floor(f * n); let frac = f * n - idx;
  if (frac < .06) frac = 0;   // caiu no intervalo entre faixas: começa do início
  dropNeedle({ idx, frac });
});

/* ---------- Lista de faixas e botões ---------- */
function renderTracks() {
  const list = $('#trackList');
  $('#sideTitle').textContent = S.disc ? (sidesOf(S.disc).length > 2 ? `${S.disc.titulo} · Disco ${lpOf(S.side)}` : S.disc.titulo) : 'Faixas';
  $('#sideTabs').innerHTML = S.disc ? sidesOf(S.disc).map(s => `<button type="button" data-side="${s}" aria-pressed="${s === S.side}">Lado ${s}</button>`).join('') : '';
  $('#sideHint').textContent = S.disc ? 'Clique numa faixa ou nos sulcos do disco' : '';
  if (!S.disc) { list.innerHTML = '<li class="empty">Nenhum disco na vitrola.</li>'; return; }
  const tr = sideTracks(S.disc, S.side);
  list.innerHTML = tr.length ? tr.map((t, i) => `
    <li class="${i === S.idx && S.loadedId ? 'on' : ''}"><button type="button" data-i="${i}">
      <span class="n">${S.side}${i + 1}</span>
      <span><span class="t">${esc(t.titulo || 'Faixa ' + (i + 1))}</span><span class="a">${esc(t.artista || S.disc.artista || '')}</span></span>
    </button></li>`).join('') : '<li class="empty">Este lado não tem faixas.</li>';
}
$('#sideTabs').addEventListener('click', e => {
  const b = e.target.closest('[data-side]');
  if (b) goToSide(b.dataset.side);
});
$('#trackList').addEventListener('click', e => {
  const b = e.target.closest('button[data-i]');
  if (b) dropNeedle({ idx: +b.dataset.i, frac: 0 });
});

function syncButtons() {
  $('#btnNeedle').textContent = S.needle ? 'Levantar agulha' : 'Baixar agulha';
  $('#btnMotor').textContent = S.motor ? 'Desligar motor' : 'Ligar motor';
  for (const id of ['#btnNeedle', '#btnFlip', '#btnEject']) $(id).disabled = !S.disc;
}
$('#btnNeedle').addEventListener('click', () => {
  if (S.needle) liftNeedle();
  else dropNeedle({ idx: S.idx, frac: 0, resume: !!S.loadedId && !S.ending });
});
$('#btnMotor').addEventListener('click', () => {
  ensureAudio();
  S.motor = !S.motor;
  if (!S.motor) liftNeedle();
  syncButtons();
});
$('#btnFlip').addEventListener('click', flipDisc);
$('#btnEject').addEventListener('click', () => ejectNow(true));
$('#volMusic').addEventListener('input', e => { clearInterval(fadeTimer); if (playerReady) player.setVolume(+e.target.value); });
$('#volCrackle').addEventListener('input', () => { if (S.needle) crackle(true); });

let flashTimer;
function flash(msg) {
  const now = $('#now'), prev = now.innerHTML;
  now.textContent = msg;
  clearTimeout(flashTimer); flashTimer = setTimeout(() => { if (now.textContent === msg) now.innerHTML = prev; }, 3000);
}

/* ---------- Estante: escolher, remover ---------- */
$('#shelf').addEventListener('click', e => {
  const del = e.target.closest('[data-del]');
  if (del) {
    const id = del.dataset.del;
    if (S.disc && S.disc.id === id) ejectNow(true);
    myDiscs = myDiscs.filter(d => d.id !== id); saveMine();
    if (sleeveDisc && sleeveDisc.id === id) { sleeveDisc = null; $('#sleeve').classList.add('empty'); $('#coverFront').innerHTML = ''; $('#coverBack').innerHTML = ''; $('#sleeveTools').hidden = true; $('#sleeveInfo').innerHTML = '<strong>Nenhum disco escolhido</strong><span>Escolha um na estante.</span>'; }
    renderShelf(); return;
  }
  const b = e.target.closest('[data-id]');
  if (b) { const d = allDiscs().find(x => x.id === b.dataset.id); if (d) selectDisc(d); }
});

/* ---------- Adicionar disco ---------- */
const dlgAdd = $('#dlgAdd');
$('#btnAdd').addEventListener('click', () => { $('#addErr').textContent = ''; dlgAdd.showModal(); });
$('#addCancel').addEventListener('click', () => dlgAdd.close());
function parseSide(text, label) {
  const out = [];
  String(text || '').split('\n').map(l => l.trim()).filter(Boolean).forEach((line, i) => {
    const parts = line.split('|');
    const link = parts.length > 1 ? parts.slice(1).join('|') : parts[0];
    const id = ytId(link);
    if (!id) throw new Error(`${label}, linha ${i + 1}: não encontrei um link do YouTube.`);
    out.push(parts.length > 1 && parts[0].trim() ? { titulo: parts[0].trim(), id } : { id });
  });
  return out;
}
$('#formAdd').addEventListener('submit', e => {
  e.preventDefault();
  const f = new FormData(e.target);
  try {
    const d = {
      id: 'meu-' + Date.now().toString(36),
      meu: true,
      titulo: f.get('titulo').trim(),
      artista: f.get('artista').trim(),
      cores: [f.get('c1'), f.get('c2'), f.get('c3')],
      estilo: f.get('estilo'),
      ladoA: parseSide(f.get('ladoA'), 'Lado A'),
      ladoB: parseSide(f.get('ladoB'), 'Lado B'),
    };
    const capa = f.get('capa').trim(); if (capa) d.capa = capa;
    const contra = f.get('contracapa').trim(); if (contra) d.contracapa = contra;
    if (!d.ladoA.length) throw new Error('Coloque pelo menos uma faixa no Lado A.');
    myDiscs.push(d); saveMine(); renderShelf(); selectDisc(d);
    e.target.reset(); dlgAdd.close();
  } catch (err) { $('#addErr').textContent = err.message; }
});

/* ---------- Exportar ---------- */
const dlgExp = $('#dlgExport');
$('#btnExport').addEventListener('click', () => {
  const clean = allDiscs().map(({ meu, ...d }) => d);
  $('#exportText').value = JSON.stringify({ discos: clean }, null, 2);
  dlgExp.showModal();
});
$('#exportClose').addEventListener('click', () => dlgExp.close());
$('#exportCopy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('#exportText').value); $('#exportCopy').textContent = 'Copiado'; }
  catch (e) { $('#exportText').select(); $('#exportCopy').textContent = 'Selecionado: use Ctrl+C'; }
  setTimeout(() => $('#exportCopy').textContent = 'Copiar', 2000);
});

/* ---------- Início ---------- */
async function boot() {
  loadMine();
  if (location.protocol === 'file:') {
    $('#shelf').innerHTML = '<p class="note">Abra o site por um servidor local (veja o README). O YouTube não toca em páginas abertas direto do arquivo.</p>';
  }
  try {
    const r = await fetch('discos.json', { cache: 'no-cache' });
    baseDiscs = (await r.json()).discos.map(normalize);
  } catch (e) { baseDiscs = []; }
  myDiscs = myDiscs.map(d => ({ ...normalize(d), meu: true }));
  renderShelf(); renderTracks(); syncButtons(); drawGrooves();
  requestAnimationFrame(tick);
}
boot();
}
