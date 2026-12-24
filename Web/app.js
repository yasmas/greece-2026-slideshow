(() => {
  'use strict';
  const trip = window.GR_TRIP;
  const PLAN = window.GR_PLAYBACK_PLAN;
  if (!trip || !trip.slides?.length || !PLAN) return;
  // The full show is the default; QUICK is chosen on the start screen (or ?mode=quick).
  const fullPlan = PLAN(trip, 'full');
  const quickPlan = PLAN(trip, 'quick');
  let playlist = fullPlan;
  const $ = id => document.getElementById(id);
  const stage = $('stage');
  const theater = $('theater');
  const shell = document.querySelector('.app-shell');
  let audio = $('musicAudio');
  let standbyAudio = $('nextMusicAudio');
  const hasMusic = trip.music.length > 0;
  const ui = {
    prev: $('prevBtn'), next: $('nextBtn'), play: $('playBtn'), playIcon: $('playIcon'),
    progress: $('progress'), fill: $('progressFill'), marker: $('progressMarker'), current: $('frameCurrent'), total: $('frameTotal'),
    chapter: $('chapterName'), kicker: $('chapterKicker'), date: $('frameDate'),
    nav: $('chapterNav'),
    music: $('musicBtn'), musicState: $('musicState'), fullscreen: $('fullscreenBtn'), credit: $('trackCredit'), loading: $('loadingNote'),
    chooser: $('modeChooser'), quick: $('quickMode'), full: $('fullMode'), quickSummary: $('quickSummary'), fullSummary: $('fullSummary'),
    mode: $('modeBtn'), albumBtn: $('albumBtn')
  };
  const state = { index: 0, pendingIndex: null, pendingLayer: null, transitionId: 0, playing: false, begun: false, timer: null,
    slideStarted: 0, remaining: 0, video: null, layer: null, track: 0, muted: false, ducked: false, duckLevel: 0, raf: null,
    trackReady: false, finalLoop: false, incoming: null, ended: false };
  const imagePreloads = new Map();
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  // ---------- Art ----------
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const LEAF = (x, y, a, k = 1) => `<path transform="translate(${x} ${y}) rotate(${a}) scale(${k})" d="M0 0C9-9 30-11 46 0 30 9 9 8 0 0z"/>`;
  // An olive branch, drawn bottom to top.
  const OLIVE = `<svg class="olive-art" viewBox="0 0 160 320" aria-hidden="true">
    <path d="M78 316C70 240 92 170 78 96 72 62 80 30 92 8" fill="none" stroke="#8a7350" stroke-width="4" stroke-linecap="round"/>
    <g fill="#7f9b6c">${LEAF(76, 268, -28)}${LEAF(82, 206, -22)}${LEAF(86, 146, -34)}${LEAF(77, 88, -30, .9)}${LEAF(80, 42, -48, .8)}</g>
    <g fill="#a9bf94">${LEAF(75, 250, 208)}${LEAF(84, 186, 212)}${LEAF(84, 128, 204)}${LEAF(76, 70, 216, .9)}${LEAF(90, 12, 236, .7)}</g>
    <g fill="#4b4a6b"><ellipse cx="98" cy="232" rx="7" ry="10"/><ellipse cx="66" cy="160" rx="7" ry="10"/><ellipse cx="98" cy="112" rx="6" ry="9"/></g></svg>`;

  function sideArt(slide, ratio) {
    const art = document.createElement('div');
    art.className = 'side-art'; art.setAttribute('aria-hidden', 'true');
    art.style.setProperty('--ar', ratio.toFixed(4));
    art.innerHTML = `<div class="band left">${OLIVE}</div><div class="band right">${OLIVE}</div>`;
    art.querySelector('.band.right svg').style.transform = 'scaleX(-1)';
    return art;
  }

  // The opening: by moonlight a temple rises around Avi and the title arrives
  // line by line; when the full ensemble enters (10 s in; see MUSIC in
  // build_manifest.py) the sun comes up behind him, and at last the frame turns: cheers! Times are in style.css.
  const LAUREL = (() => {
    let leaves = '';
    for (const side of [-1, 1]) for (let i = 0; i < 13; i++) {
      const a = (96 - i * 11.6) * Math.PI / 180;
      const x = 200 + side * 172 * Math.cos(a), y = 146 + 122 * Math.sin(a);
      const along = Math.atan2(-122 * Math.cos(a), side * 172 * Math.sin(a)) * 180 / Math.PI;
      for (const k of [-1, 1]) leaves += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(along + k * 32).toFixed(1)}) scale(${(1 - i * .022).toFixed(2)})"><path class="leaf" style="animation-delay:${(5.4 + i * .1).toFixed(2)}s" d="M0 0C9-10 26-11 38 0 26 9 9 8 0 0Z" fill="${k < 0 ? '#f3cf6b' : '#cf9a2c'}"/></g>`;
    }
    return `<svg class="laurel" viewBox="0 0 400 300" aria-hidden="true">${leaves}<text class="eighty" x="200" y="190" text-anchor="middle">80<tspan class="th" dy="-44">th</tspan></text></svg>`;
  })();
  const COLUMN = `<svg viewBox="0 0 90 660" aria-hidden="true"><rect x="13" y="34" width="64" height="604" fill="url(#opMarble)"/>
    <path d="M22 40v594M32 40v594M42 40v594M52 40v594M62 40v594M70 40v594" stroke="#8d8268" stroke-opacity=".42" stroke-width="2.4"/>
    <path d="M26 40v594M36 40v594M46 40v594M56 40v594M66 40v594" stroke="#fff" stroke-opacity=".55" stroke-width="1.6"/>
    <rect x="2" y="0" width="86" height="9" fill="#fffaf0"/><path d="M8 9h74v16H8z" fill="#efe5cf"/>
    <g fill="#f8f0de" stroke="#a8986f" stroke-width="2"><circle cx="13" cy="25" r="12.5"/><circle cx="77" cy="25" r="12.5"/></g>
    <g fill="none" stroke="#a8986f" stroke-width="2"><path d="M13 33a8 8 0 1 1 7-8 5 5 0 1 1-6-4"/><path d="M77 33a8 8 0 1 0-7-8 5 5 0 1 0 6-4"/></g>
    <rect x="8" y="634" width="74" height="10" rx="5" fill="#fffaf0"/><rect x="2" y="644" width="86" height="16" fill="#e6dabf"/></svg>`;
  const PEDIMENT = `<svg viewBox="0 0 720 192" aria-hidden="true"><defs><linearGradient id="opMarble"><stop offset="0" stop-color="#cbbd9c"/><stop offset=".35" stop-color="#fffaf0"/><stop offset=".7" stop-color="#eee3cb"/><stop offset="1" stop-color="#b8a781"/></linearGradient>
    <pattern id="opKey" width="40" height="34" patternUnits="userSpaceOnUse" x="20" y="142"><path d="M0 30h34V4H9v17h15v-9" fill="none" stroke="#1d5a9e" stroke-width="4"/><path d="M34 30h6" stroke="#1d5a9e" stroke-width="4"/></pattern></defs>
    <path d="M360 4 712 124H8Z" fill="#fffaf0"/><path d="M360 26 636 116H84Z" fill="#1d5a9e"/>
    <g fill="none" stroke="#f0c755" stroke-width="4" stroke-linecap="round"><circle cx="360" cy="80" r="17" fill="#f0c755"/><path d="M360 53v-9M386 66l8-6M334 66l-8-6M391 88h11M329 88h-11M379 106l5 6M341 106l-5 6"/>
      <path d="M432 104c26-3 52-3 92 4M288 104c-26-3-52-3-92 4"/></g>
    <g fill="#f0c755">${[0, 1, 2, 3].map(i => `<path d="M${446 + i * 20} ${102 + i}c4-10 13-12 19-12-1 8-8 13-19 12ZM${274 - i * 20} ${102 + i}c-4-10-13-12-19-12 1 8 8 13 19 12Z"/>`).join('')}</g>
    <rect x="8" y="124" width="704" height="12" fill="#e6dabf"/><rect x="20" y="136" width="680" height="46" fill="#fdf6e6"/><rect x="20" y="142" width="680" height="34" fill="url(#opKey)"/><rect x="8" y="182" width="704" height="10" fill="#e6dabf"/></svg>`;
  const VILLAGE = (() => {
    const house = (x, y, w, h) => `<path d="M${x} ${y}h${w}v${h}h-${w}z" fill="#fdfaf3"/><path d="M${x + w * .72} ${y}h${w * .28}v${h}h-${w * .28}z" fill="#c9d3e2"/><path d="M${x + w * .2} ${y + 14}h9v13h-9zM${x + w * .46} ${y + 14}h9v13h-9z" fill="#1d5a9e"/>`;
    const church = (x, y, r) => `<path d="M${x - r} ${y}h${2 * r}v90h-${2 * r}z" fill="#fff"/><path d="M${x - r} ${y}a${r} ${r} 0 0 1 ${2 * r} 0z" fill="#1f66b5"/><path d="M${x} ${y - r}v-20M${x - 6} ${y - r - 13}h12" stroke="#fff" stroke-width="3.5"/><path d="M${x - 5} ${y + 42}v-16a5 5 0 0 1 10 0v16z" fill="#1d5a9e"/>`;
    return `<svg class="village" viewBox="0 0 700 230" preserveAspectRatio="xMinYMax meet" aria-hidden="true"><path d="M0 230V96c60-22 130-6 190 30 90 34 210 52 330 104z" fill="#8c6f56"/><path d="M0 230V136c80-10 170 20 260 48 60 18 100 30 150 46z" fill="#6f543f"/>
      ${house(4, 70, 56, 74)}${house(52, 92, 62, 70)}${church(140, 84, 27)}${house(172, 112, 60, 62)}${house(20, 134, 64, 66)}${house(92, 146, 58, 58)}${house(226, 138, 54, 54)}${church(304, 144, 20)}${house(160, 170, 62, 46)}${house(328, 178, 50, 36)}</svg>`;
  })();
  const GULL = '<svg viewBox="0 0 60 24" aria-hidden="true"><path d="M2 14C12 2 22 4 30 14 38 4 48 2 58 14 48 9 38 10 30 19 22 10 12 9 2 14Z" fill="#fff"/></svg>';
  function openingScene(slide) {
    const scene = document.createElement('div'); scene.className = 'opening-scene';
    const rand = (seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647)(80);
    const range = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
    const stars = range(60, () => `<circle cx="${(rand() * 1600).toFixed(0)}" cy="${(rand() * 560).toFixed(0)}" r="${(1 + rand() * 2).toFixed(1)}" style="animation-delay:-${(rand() * 4).toFixed(1)}s"/>`);
    const petals = range(44, i => `<i style="left:${(rand() * 100).toFixed(1)}%;--drift:${(rand() * 24 - 12).toFixed(0)}cqw;--spin:${(300 + rand() * 700).toFixed(0)}deg;animation-duration:${(4.2 + rand() * 3).toFixed(1)}s;animation-delay:${(9.9 + rand() * 2.6).toFixed(2)}s" class="p${i % 4}"></i>`);
    scene.innerHTML = `<div class="sky"></div><div class="sun"><div class="rays"></div><div class="disc"></div></div>
      <div class="gulls">${GULL}${GULL}${GULL}</div>
      <div class="sea"><b class="w1"></b><b class="w2"></b><svg class="boat" viewBox="0 0 120 110" aria-hidden="true"><path d="M58 6v74M60 10c30 16 40 40 42 62H60z" fill="#fffaf0" stroke="#7a5a3a" stroke-width="3"/><path d="M54 22C38 36 28 54 24 72h30z" fill="#d8653b"/><path d="M8 80h104c-8 18-18 24-30 24H36C22 104 12 94 8 80z" fill="#1d5a9e"/><path d="M8 80h104l-3 7H11z" fill="#fff"/></svg></div>
      ${VILLAGE}<div class="petals">${petals}</div>
      <div class="temple"><div class="ped">${PEDIMENT}</div><div class="col l">${COLUMN}</div><div class="col r">${COLUMN}</div><div class="steps"><b></b><b></b></div><div class="portrait"><div class="turn"><img alt="Avi, holding a pencil portrait of himself"><img class="back" alt="Avi raising a glass"></div></div></div>
      <div class="night"></div><svg class="stars" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMin slice" aria-hidden="true">${stars}</svg>
      <div class="title"><h1 aria-label="Avi’s 80th Birthday"><span class="row"><span class="avi">Avi’s</span>${LAUREL}</span><span class="birthday">Birthday</span></h1><i class="meander"></i><p class="trip">Family Trip to Greece</p><p class="year">2026</p></div>`;
    const [front, back] = scene.querySelectorAll('.turn img');
    front.src = slide.src; back.src = slide.back;
    return scene;
  }

  // Avi's page: his photos one after another, each shown whole, then the wish.
  function tributeScene(slide) {
    const scene = document.createElement('div'); scene.className = 'tribute-scene';
    const total = slide.photos.length * slide.hold;
    scene.innerHTML = `<div class="words"><span class="eighty">80</span><h1>Avi Maish</h1><i class="meander"></i></div><div class="photos"></div>
      <div class="wish" style="animation-delay:${total}s"><span>${OLIVE}</span><div><h2>Χρόνια πολλά!</h2><h3 dir="rtl" lang="he">עד 120</h3><p>Happy 80th birthday, with all our love</p></div><span class="flip">${OLIVE}</span></div>`;
    const box = scene.querySelector('.photos');
    slide.photos.forEach((photo, i) => {
      const img = photoImage(photo.src, 'Avi in Greece');
      img.style.animationDelay = `${i * slide.hold}s`; img.style.animationDuration = `${slide.hold + 0.9}s`;
      box.append(img);
    });
    scene.querySelector('.words').style.animationDuration = `${total + 0.4}s`;
    return scene;
  }

  function cardScene(kind) {
    const scene = document.createElement('div');
    scene.className = `card-scene ${kind}`;
    const branches = `<div class="branch left">${OLIVE}</div><div class="branch right">${OLIVE}</div>`;
    if (kind === 'credits') {
      const sections = [...(trip.credits || []), ['Music', trip.music.map(song => [song.title, song.artist].filter(Boolean).join(' — '))]];
      scene.innerHTML = `${branches}<div class="tablet"><i class="meander"></i><div class="tablet-body"></div><small>Maps: AWS Terrain Tiles · roads © OpenStreetMap contributors</small><i class="meander"></i></div>`;
      const body = scene.querySelector('.tablet-body');
      for (const [heading, names] of sections) {
        const section = document.createElement('section'); section.className = heading === 'Music' ? 'music' : '';
        const h = document.createElement('h3'); h.textContent = heading; section.append(h);
        for (const name of names) { const p = document.createElement('p'); p.textContent = name; section.append(p); }
        body.append(section);
      }
    } else {
      scene.innerHTML = `${branches}<div class="tablet last"><i class="meander"></i><span class="kicker">GREECE · SUMMER 2026</span>
        <h1>Ευχαριστώ</h1><h2>Thank you, Greece. Same table next year?</h2>
        <p class="route">${trip.chapters.slice(1).map(c => c.title.toUpperCase()).join('  ·  ')}</p>
        <button class="again" type="button">PLAY AGAIN ↺</button><i class="meander"></i></div>`;
      scene.querySelector('.again').addEventListener('click', event => { event.stopPropagation(); returnToStart(); play(); });
    }
    return scene;
  }

  // Relief maps (make_map.py). The road draws itself along the real route while
  // a marker travels it; SMIL animations pause and resume with the show.
  const LABEL_LEFT = new Set(['overview:sivota', 'overview:lefkada', 'overview:parga', 'overview:ioannina', 'leg4:parga', 'leg6:parga', 'leg6:lefkada', 'leg5:sivota']);
  const LABEL_UP = new Set(['overview:sivota', 'overview:metsovo']);
  function routeScene(slide) {
    const map = trip.route.maps[slide.map], W = trip.route.width, H = trip.route.height;
    const scene = document.createElement('div'); scene.className = 'map-scene';
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    svg.setAttribute('class', 'route-map'); svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', `Map: ${Object.values(map.places).map(p => p.name).join(', ')}`);
    const start = 0.6, overview = slide.map === 'overview';
    const room = slide.duration - start - (overview ? 1.5 : 1.7);
    const weights = map.legs.map(leg => Math.sqrt(leg.km || 40)), sum = weights.reduce((a, b) => a + b, 0);
    const pop = { [map.legs[0].from]: 0.3 };
    let clock = start, masks = '', paths = '', movers = '';
    map.legs.forEach((leg, i) => {
      const dur = room * weights[i] / sum, begin = clock.toFixed(2), id = `${slide.id}-${i}`; clock += dur;
      masks += `<mask id="m-${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><path d="${leg.d}" fill="none" stroke="#fff" stroke-width="60" stroke-linejoin="round" pathLength="100" stroke-dasharray="100 100" stroke-dashoffset="100">
        <animate attributeName="stroke-dashoffset" from="100" to="0" begin="${begin}s" dur="${dur.toFixed(2)}s" fill="freeze"/></path></mask>`;
      paths += `<g mask="url(#m-${id})"><path class="casing" d="${leg.d}"/><path class="leg ${leg.mode}" d="${leg.d}"/></g>`;
      movers += `<g opacity="0">${leg.mode === 'boat' ? '<path class="boat" d="M-34 6H34L22 26H-22zM-3 0V-44L26 0zM-8 0V-32L-26 0z"/>' : '<circle class="pulse" r="30"/><circle class="mover" r="15"/>'}
        <animateMotion path="${leg.d}" begin="${begin}s" dur="${dur.toFixed(2)}s" fill="freeze"/>
        <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.06;.94;1" begin="${begin}s" dur="${dur.toFixed(2)}s" fill="freeze"/></g>`;
      pop[leg.to] ??= clock;
    });
    let places = '';
    Object.entries(map.places).forEach(([key, place]) => {
      const [x, y] = place.xy, left = LABEL_LEFT.has(`${slide.map}:${key}`), up = LABEL_UP.has(`${slide.map}:${key}`);
      places += `<g class="place" opacity="0" transform="translate(${x} ${y})"><circle class="halo" r="34"/><circle class="dot" r="17"/>
        <text x="${left ? -46 : 46}" y="${up ? -22 : 24}" text-anchor="${left ? 'end' : 'start'}">${place.name}</text>
        <animate attributeName="opacity" from="0" to="1" begin="${(pop[key] ?? 0.3).toFixed(2)}s" dur="0.5s" fill="freeze"/></g>`;
    });
    svg.innerHTML = `<defs>${masks}</defs>${paths}${movers}${places}`;
    const image = photoImage(map.src, ''); image.className = 'relief';
    scene.append(image, svg);
    if (overview) {
      const legend = document.createElement('div'); legend.className = 'map-legend';
      legend.innerHTML = `<span class="kicker">THE ROUTE · JUNE–JULY 2026</span><h2>From Athens<br>to the Ionian Sea</h2>`;
      scene.append(legend);
    }
    scene._svg = svg;
    return scene;
  }

  // ---------- Video pool ----------
  // Safari (macOS and iOS) only lets a video play with sound, unattended, if
  // that same element was once played inside a user gesture. Two elements are
  // unlocked by the Play tap and then reused for every clip: one plays while
  // the other preloads the next clip or holds the outgoing frame.
  const videoPool = [0, 1].map(() => {
    const video = document.createElement('video');
    video.preload = 'auto'; video.playsInline = true;
    video.setAttribute('playsinline', ''); video.setAttribute('webkit-playsinline', '');
    return video;
  });
  // iOS ignores element volume: under music, only clips whose sound leads keep it.
  const clipHasSound = slide => !state.muted && slide.clipVolume !== 0 && (!hasMusic || !isIOS || slide.soundLeads);
  const isMutedClip = slide => !clipHasSound(slide);
  const clipVolume = slide => slide.clipVolume ?? (!hasMusic || slide.soundLeads ? 1 : 0.3);
  function unlockVideoPool() {
    for (const video of videoPool) {
      if (video === state.video) continue;
      video.play().catch(() => {});
      video.pause();
    }
  }
  function loadVideo(video, slide) {
    if (video._source === slide.src) return;
    video._source = slide.src; video.src = slide.src; video.load();
  }
  function acquireVideo(slide) {
    const free = videoPool.filter(video => video !== state.video);
    const video = free.find(item => item._source === slide.src && !item._layer) ||
      free.find(item => !item._layer) || free[0];
    if (video._layer) discardLayer(video._layer);
    video._listeners?.abort(); video._listeners = new AbortController();
    clearVideoWatchdog(video);
    loadVideo(video, slide);
    video.poster = slide.poster;
    video.muted = !clipHasSound(slide); video.volume = clipVolume(slide);
    video.setAttribute('aria-label', `Trip video, ${chapterOf(slide).title}`);
    return video;
  }
  function releaseVideo(video) {
    clearVideoWatchdog(video);
    video._listeners?.abort(); video._listeners = null;
    video._layer = null; video._source = null; video._starting = false;
    video.pause(); video.removeAttribute('src'); video.removeAttribute('poster'); video.load();
    video.remove();
  }
  function clearVideoWatchdog(video) { clearTimeout(video._watchdog); video._watchdog = null; }
  function watchVideo(video, milliseconds) {
    // Never leave the show frozen on a still frame if a clip will not start.
    clearVideoWatchdog(video);
    video._watchdog = setTimeout(() => {
      video._watchdog = null;
      if (state.video !== video || !state.playing) return;
      video._starting = false;
      console.warn('Video did not start in time; continuing:', video._source);
      state.ducked = false; adjustMusic();
      ui.loading.textContent = 'This clip could not play; continuing shortly';
      ui.loading.hidden = false;
      schedule(2500);
    }, milliseconds);
  }

  // ---------- Labels ----------
  const MONTHS = { '06': 'JUNE', '07': 'JULY' };
  function formatDate(value) {
    if (!value) return 'JUNE – JULY 2026';
    const [year, month, day] = value.slice(0, 10).split('-');
    return `${Number(day)} ${MONTHS[month] || month} ${year}`;
  }
  function durationLabel(seconds) { return `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')}`; }
  function chapterOf(slide) { return trip.chapters[slide.chapter] || trip.chapters[0]; }
  const two = n => String(n).padStart(2, '0');
  ui.quickSummary.textContent = `${quickPlan.slides.length} frames · about ${durationLabel(quickPlan.duration)}`;
  ui.fullSummary.textContent = `${fullPlan.slides.length} frames · about ${durationLabel(fullPlan.duration)}`;
  function updateModeUi() {
    ui.total.textContent = String(playlist.slides.length).padStart(3, '0');
    ui.mode.textContent = playlist.mode.toUpperCase();
    ui.mode.setAttribute('aria-label', `Switch to ${playlist.mode === 'quick' ? 'full' : 'quick'} slideshow`);
    ui.quick.setAttribute('aria-pressed', String(playlist.mode === 'quick'));
    ui.full.setAttribute('aria-pressed', String(playlist.mode === 'full'));
  }
  updateModeUi();
  if (!hasMusic) ui.credit.textContent = 'GREECE · SUMMER 2026';

  // ---------- Building a slide ----------
  function photoImage(src, alt) {
    const img = document.createElement('img');
    img.src = src; img.alt = alt; img.decoding = 'async'; img.draggable = false;
    return img;
  }
  function applyPhotoMotion(img, slide, frame) {
    const cue = slide.motion || { mode: 'zoom-in', scale: 1.025 };
    if (reducedMotion || cue.mode === 'hold') return null;
    img.classList.add('photo-motion', `motion-${cue.mode}`);
    if (cue.mode === 'pan') img.classList.add(`pan-${cue.direction}`);
    img.style.setProperty('--motion-duration', `${slide.duration}s`);
    // The plan's gentle amounts, made clearly visible on short holds.
    const MOTION_STRENGTH = 1.75;
    const scale = 1 + ((cue.scale || 1.025) - 1) * MOTION_STRENGTH;
    img.style.setProperty('--motion-min-scale', String(1 / scale));
    if (!cue.focus) return null;
    // Map a face in source-image coordinates into the letterboxed display box.
    const updateFocus = () => {
      const width = frame.clientWidth, height = frame.clientHeight;
      if (!img.naturalWidth || !width || !height) return;
      const fit = Math.min(width / img.naturalWidth, height / img.naturalHeight);
      const shownWidth = img.naturalWidth * fit, shownHeight = img.naturalHeight * fit;
      img.style.setProperty('--focus-x', `${((width - shownWidth) / 2 + cue.focus[0] * shownWidth) / width * 100}%`);
      img.style.setProperty('--focus-y', `${((height - shownHeight) / 2 + cue.focus[1] * shownHeight) / height * 100}%`);
    };
    img.addEventListener('load', updateFocus);
    const observer = new ResizeObserver(updateFocus);
    observer.observe(frame);
    if (img.complete) requestAnimationFrame(updateFocus);
    return () => { observer.disconnect(); img.removeEventListener('load', updateFocus); };
  }
  function dropLetters(title) {
    let n = 0;
    return title.split(' ').map(word => `<span class="word">${[...word].map(ch => {
      const d = 1.6 + n++ * .09; return `<b style="animation-delay:${d.toFixed(2)}s,${(d + 1.4).toFixed(2)}s">${ch}</b>`; }).join('')}</span>`).join(' ');
  }

  // The birthday dinner: gold 8 and 0 balloons on either side of the photo,
  // string lights, rising balloons, confetti, and one candle per decade.
  function partyScene({ kicker, title, line }) {
    const el = document.createElement('div'); el.className = 'fiesta party';
    const range = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
    const foil = shape => `${shape('#9a6a10', 50)}${shape('#f2bd3c', 42)}${shape('#ffdf80', 22)}${shape('#fff6d2', 5)}`;
    const eight = foil((c, w) => `<g fill="none" stroke="${c}" stroke-width="${w}"><circle cx="90" cy="80" r="40"/><circle cx="90" cy="176" r="52"/></g>`);
    const zero = foil((c, w) => `<ellipse cx="90" cy="134" rx="50" ry="94" fill="none" stroke="${c}" stroke-width="${w}"/>`);
    const shine = '<g fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".9"><path class="glint" d="M28 104q4-40 32-58"/><path class="glint" d="M150 178q2 24-14 42"/></g>';
    const number = (cls, body) => `<svg class="foil ${cls}" viewBox="0 0 180 420" aria-hidden="true"><path d="M90 252q-14 44 4 84t-6 84" fill="none" stroke="#fff4dc" stroke-width="2.5"/>${body}${shine}</svg>`;
    const bulbs = range(17, i => { const x = 25 + i * 59.4, t = (x % 500) / 500, y = 8 + 170 * t * (1 - t);
      return `<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)})"><path d="M0-4v9" stroke="#222" stroke-width="5"/><circle class="glow" style="animation-delay:-${(i * .43 % 1.8).toFixed(2)}s" cy="15" r="20" fill="url(#ptGlow)"/><circle cy="15" r="7.5" fill="${['#ffe9a8', '#ffc65c', '#fff4d0'][i % 3]}"/></g>`; });
    const colors = ['#1d5fae', '#ffffff', '#f2bd3c', '#7fc4ff', '#e8455a'];
    const lane = i => i % 2 ? 87 + (i * 37 % 12) : (i * 29 % 12);
    const balloons = range(8, i => `<svg class="balloon" viewBox="0 0 60 130" aria-hidden="true" style="left:${lane(i)}%;animation-delay:${(.6 + i * .95).toFixed(2)}s"><path d="M30 72q-7 26 2 56" fill="none" stroke="#fff9" stroke-width="1.6"/><ellipse cx="30" cy="36" rx="25" ry="32" fill="${colors[i % 5]}"/><path d="M30 66l-6 9h12z" fill="${colors[i % 5]}"/><path d="M15 32q1-14 11-19" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".7"/></svg>`);
    const confetti = range(46, i => `<i style="left:${(i % 2 ? 85 + (i * 31 % 150) / 10 : (i * 47 % 150) / 10).toFixed(1)}%;background:${colors[i % 5]};--spin:${360 + i * 53 % 720}deg;animation-duration:${(3 + i * 7 % 20 / 10).toFixed(1)}s;animation-delay:${(1.2 + i * 13 % 60 / 10).toFixed(1)}s"></i>`);
    const candles = range(8, i => `<g transform="translate(${20 + i * 40} 0)"><rect x="-6" y="26" width="12" height="34" rx="2" fill="${i % 2 ? '#fff' : '#2f7fd0'}"/><path d="M-6 38l12-7v8l-12 7zM-6 53l12-7v8l-12 6z" fill="${i % 2 ? '#2f7fd0' : '#fff'}"/><g class="flame" style="animation-delay:-${(i * .17).toFixed(2)}s"><path d="M0 1c7 9 8 13 8 16a8 8 0 0 1-16 0c0-3 1-7 8-16z" fill="#ff9a2e"/><path d="M0 10c3 5 4 6 4 9a4 4 0 0 1-8 0c0-3 1-4 4-9z" fill="#fff3a8"/></g></g>`);
    el.innerHTML = `<svg class="lights" viewBox="0 0 1000 90" aria-hidden="true"><defs><radialGradient id="ptGlow"><stop offset="0" stop-color="#ffe9a8"/><stop offset="1" stop-color="#ffc65c" stop-opacity="0"/></radialGradient></defs><path d="M0 4Q250 90 500 4Q750 90 1000 4" fill="none" stroke="#1b1b1b" stroke-width="3"/>${bulbs}</svg>
      <div class="confetti">${confetti}</div>${balloons}${number('eight', eight)}${number('zero', zero)}
      <div class="fiesta-words"><p class="kicker"></p><h1>${dropLetters(title)}</h1><svg class="candles" viewBox="0 0 320 62" aria-hidden="true">${candles}</svg></div><p class="line"></p>`;
    el.querySelector('h1').setAttribute('aria-label', title);
    el.querySelector('.kicker').textContent = kicker; el.querySelector('.line').textContent = line;
    return el;
  }

  // The big family arrives: Greek bunting swings down, the letters drop in one
  // by one and keep dancing, and fireworks go off around them.
  function fiestaScene({ kicker, title, line }) {
    const el = document.createElement('div'); el.className = 'fiesta';
    const flags = Array.from({ length: 16 }, (_, i) => {
      const x = 14 + i * 49.5, t = (x + 22) / 800, y = 6 + 150 * t * (1 - t);
      const body = i % 2 ? '<path d="M0 0h44L22 54z" fill="#1d5fae"/><path d="M18.5 0h7v36h-7zM5 9h34l-4 7H9z" fill="#fff"/>'
        : '<path d="M0 0h44L22 54z" fill="#fff"/><path d="M3.3 8h37.4l-3.200 8H6.500zM9.800 24h24.400l-3.200 8H13zM16.300 40h11.400l-3.200 8h-5z" fill="#2f7fd0"/>';
      return `<g transform="translate(${x} ${y.toFixed(1)})"><g class="pennant" style="animation-delay:-${(i * .37).toFixed(2)}s">${body}</g></g>`;
    }).join('');
    const bunting = side => `<svg class="bunting ${side}" viewBox="0 0 800 110" aria-hidden="true"><path d="M0 4Q400 84 800 4" fill="none" stroke="#fff4dc" stroke-width="3"/>${flags}</svg>`;
    const colors = ['#ffdc7d', '#ffffff', '#ff8a5c', '#7fc4ff'];
    const burst = (x, y, size, delay, c) => `<svg class="burst" viewBox="-100 -100 200 200" aria-hidden="true" style="left:${x}%;top:${y}%;width:${size}cqmin;animation-delay:${delay}s">${Array.from({ length: 18 }, (_, k) => {
      const a = k * 20, far = k % 2 ? 94 : 68;
      return `<g transform="rotate(${a})"><path d="M${far * .45} 0H${far - 6}" stroke="${colors[c]}" stroke-width="2.4" stroke-linecap="round"/><circle cx="${far}" r="${k % 2 ? 3.6 : 2.8}" fill="${colors[(c + k % 2) % 4]}"/></g>`; }).join('')}</svg>`;
    const letters = dropLetters(title);
    el.innerHTML = `${bunting('left')}${bunting('right')}
      ${burst(7, 26, 34, 2.6, 0)}${burst(93, 22, 36, 3.3, 2)}${burst(50, 14, 26, 4.2, 3)}${burst(8, 58, 34, 5.2, 1)}${burst(93, 60, 36, 6, 0)}${burst(24, 14, 24, 6.7, 2)}${burst(7, 34, 38, 7.4, 3)}${burst(93, 34, 40, 8.2, 0)}${burst(50, 14, 28, 9, 1)}
      <div class="fiesta-words"><p class="kicker"></p><h1>${letters}</h1><i class="meander"></i></div><p class="line"></p>`;
    el.querySelector('h1').setAttribute('aria-label', title);
    el.querySelector('.kicker').textContent = kicker; el.querySelector('.line').textContent = line;
    return el;
  }

  // One huge line: the Sultan gets a crown, the suite gets a beating heart.
  const CROWN = '<svg class="crest crown" viewBox="0 0 120 80" aria-hidden="true"><path d="M8 66 2 18l28 22L60 4l30 36 28-22-6 48z" fill="#ffd45e" stroke="#8a5f10" stroke-width="3" stroke-linejoin="round"/><path d="M8 66h104v11H8z" fill="#e0a526" stroke="#8a5f10" stroke-width="3"/><g stroke="#8a5f10" stroke-width="2"><circle cx="60" cy="50" r="8" fill="#d8344a"/><circle cx="30" cy="54" r="6" fill="#2f7fd0"/><circle cx="90" cy="54" r="6" fill="#2f7fd0"/></g></svg>';
  const HEART = '<svg class="crest heart" viewBox="0 0 100 90" aria-hidden="true"><path d="M50 86C16 60 4 44 4 27 4 12 15 4 27 4c10 0 18 6 23 15C55 10 63 4 73 4c12 0 23 8 23 23 0 17-12 33-46 59Z" fill="#e8455a" stroke="#fff" stroke-width="4"/></svg>';
  function bigTitle({ text, look }) {
    const el = document.createElement('div'); el.className = `big-title ${look}`;
    const words = text.split(' ').map((word, i) => `<span class="${word.startsWith('LOVED') ? 'hot' : ''}" style="animation-delay:${(.7 + i * .28).toFixed(2)}s">${word}</span>`).join(' ');
    if (look === 'kiss') {
      // The pumping heart sits in the line; small hearts drift up along the sides.
      const hearts = Array.from({ length: 12 }, (_, i) => `<span class="drift" style="left:${i % 2 ? 86 + i * 29 % 11 : 1 + i * 37 % 11}%;width:${(1.6 + i * 7 % 5 * .5).toFixed(1)}cqw;animation-delay:${(.4 + i * .42).toFixed(2)}s">${HEART}</span>`).join('');
      el.innerHTML = `${hearts}<h1>${words} ${HEART}</h1>`;
      return el;
    }
    if (look === 'rumble') { el.innerHTML = `<h1 dir="rtl" lang="he">${words}</h1>`; return el; }
    el.innerHTML = `${look === 'sultan' ? CROWN : HEART}<h1>${words}</h1>`;
    return el;
  }

  // "We came, we saw, we finished it off": each Hebrew word slams in and jolts
  // the slide; on the last one shrimps burst out from behind it.
  function shrimpScene({ punch }) {
    const el = document.createElement('div'); el.className = 'shrimp-joke'; el.dir = 'rtl'; el.lang = 'he';
    const burst = Array.from({ length: 18 }, (_, i) => {
      const a = Math.PI * (i + .5) / 18, r = 46 + i * 7 % 4 * 7;
      return `<span class="prawn" style="--x:${(Math.cos(a) * r).toFixed(1)}cqw;--y:${(-Math.sin(a) * r * .95).toFixed(1)}cqh;--r:${i % 2 ? 400 : -400}deg;font-size:${(3 + i * 5 % 4 * .5).toFixed(1)}cqw">🦐</span>`; }).join('');
    const words = punch.split(' ').map((word, i, all) => `<b class="${i === all.length - 1 ? 'last' : ''}" style="animation-delay:${[.6, 1.4, 2.4][i]}s"><i>${word}</i></b>`).join(' ');
    el.innerHTML = `${burst}<h1>${words}</h1>`;
    return el;
  }
  // "Mirror, mirror on the wall": cartoon letters bounce in and rattle beside
  // a swinging magic mirror.
  function mirrorScene({ top, below }) {
    const el = document.createElement('div'); el.className = 'mirror-joke';
    let n = 0;
    const block = (lines, start) => lines.map(line => `<span class="row">${line.split(' ').map(word => {
      const d = start + n++ * .2; const letters = [...word].map((ch, k) => `<i style="animation-duration:${(.26 + ((n * 7 + k * 5) % 9) * .02).toFixed(2)}s;animation-delay:-${((n * 3 + k * 7) % 10 / 20).toFixed(2)}s">${ch}</i>`).join('');
      return `<b style="animation-delay:${d.toFixed(2)}s">${letters}</b>`; }).join(' ')}</span>`).join('');
    const star = (x, y, r, d) => `<path class="twinkle" style="animation-delay:${d}s" transform-origin="${x} ${y}" d="M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z" fill="#fff"/>`;
    el.innerHTML = `<p class="upper">${block(top, .5)}</p><p class="lower">${block(below, 1.5)}</p>
      <svg class="magic" viewBox="0 0 200 330" aria-hidden="true"><path d="M88 214h24l7 88a19 19 0 0 1-38 0z" fill="#e0a526" stroke="#7b5a17" stroke-width="4"/><circle cx="100" cy="306" r="10" fill="#e8455a"/>
        <ellipse cx="100" cy="116" rx="88" ry="106" fill="#f0c14b" stroke="#7b5a17" stroke-width="5"/><g fill="#e8455a" stroke="#7b5a17" stroke-width="2"><circle cx="100" cy="20" r="8"/><circle cx="21" cy="116" r="7"/><circle cx="179" cy="116" r="7"/></g>
        <ellipse cx="100" cy="116" rx="68" ry="86" fill="#a9dcf5" stroke="#7b5a17" stroke-width="4"/><path d="M52 120C52 84 70 56 92 46M66 142c-2-34 14-66 36-80" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" opacity=".85"/>
        ${star(134, 78, 24, 0)}${star(118, 150, 18, .6)}${star(150, 124, 13, 1.1)}${star(182, 34, 20, .3)}${star(16, 190, 17, .9)}</svg>`;
    return el;
  }

  function overlays(layer, slide) {
    if (slide.shrimp) layer.append(shrimpScene(slide.shrimp));
    if (slide.mirror) layer.append(mirrorScene(slide.mirror));
    if (slide.bigTitle) layer.append(bigTitle(slide.bigTitle));
    if (slide.fiesta) layer.append(slide.fiesta.look === 'party' ? partyScene(slide.fiesta) : fiestaScene(slide.fiesta));
    if (slide.stamp) {
      // A luggage tag: chapter number, place, a line about it.
      const s = slide.stamp;
      const stamp = document.createElement('div'); stamp.className = `stamp${slide.stampRight ? ' right' : ''}`;
      stamp.style.setProperty('--stamp-time', `${Math.min(slide.duration, 7)}s`);
      stamp.innerHTML = `<span class="tag-num"><i>STOP</i>${two(s.number)}</span><span class="words"><em></em><h1></h1><p></p></span>`;
      stamp.querySelector('em').textContent = s.greek; stamp.querySelector('h1').textContent = s.title;
      stamp.querySelector('p').textContent = s.subtitle;
      layer.append(stamp);
    }
    if (slide.flyer) {
      // A message gliding across the picture, after the stage stamp settles.
      const flyer = document.createElement('div'); flyer.className = 'flyer';
      flyer.textContent = slide.flyer;
      layer.append(flyer);
    }
    if (slide.caption) {
      const caption = document.createElement('div'); caption.className = 'caption';
      caption.textContent = slide.caption;
      caption.style.setProperty('--caption-time', `${slide.duration}s`);
      if (slide.stamp) caption.style.animationDelay = '1.2s';
      layer.append(caption);
    }
  }
  // A person's name, inside the bottom of their own photo. For a single photo
  // the tag is placed within the fitted image box, never over the letterbox.
  function nameTag(name, slide, ratio) {
    const tag = document.createElement('span'); tag.className = 'name-tag';
    tag.textContent = name;
    tag.style.setProperty('--caption-time', `${slide.duration}s`);
    if (ratio) tag.style.setProperty('--fit-h', `min(100cqh, ${(100 / ratio).toFixed(3)}cqw)`);
    return tag;
  }
  // Facts ticker: short lines roll up one by one in the bottom-right corner,
  // starting when the show reaches the ticker's first slide. Jumping out of
  // its range hides it; pausing the show pauses it.
  const ticker = document.createElement('div');
  ticker.className = 'ticker'; ticker.hidden = true; ticker.setAttribute('aria-live', 'polite');
  stage.append(ticker);
  let tickerOn = null;
  function syncTicker(slide) {
    const t = (trip.tickers || []).find(x => slide.originalIndex >= x.start && slide.originalIndex <= x.end);
    if (!t) { ticker.hidden = true; tickerOn = null; return; }
    if (tickerOn === t) return;
    const first = playlist.slides.find(s => s.originalIndex >= t.start);
    if (slide !== first) return; // jumped into the middle: stay quiet
    tickerOn = t;
    ticker.innerHTML = '<span class="ticker-label"></span><div class="ticker-lines"></div>';
    ticker.querySelector('.ticker-label').textContent = t.label;
    const box = ticker.querySelector('.ticker-lines');
    t.lines.forEach((line, i) => {
      const el = document.createElement('p'); el.textContent = line;
      el.style.animationDelay = `${i * 5}s`;
      box.append(el);
    });
    ticker.style.setProperty('--ticker-time', `${t.lines.length * 5}s`);
    ticker.hidden = false;
  }

  function makeLayer(slide) {
    const layer = document.createElement('div');
    layer.className = `slide-layer kind-${slide.kind}`;
    if (slide.kind === 'closing' || slide.kind === 'credits') {
      layer.append(cardScene(slide.kind));
      return layer;
    }
    if (slide.kind === 'map') {
      const scene = routeScene(slide);
      layer.append(scene); layer._map = scene._svg; overlays(layer, slide);
      return layer;
    }
    if (slide.kind === 'opening' || slide.kind === 'tribute') {
      layer.append(slide.kind === 'opening' ? openingScene(slide) : tributeScene(slide));
      return layer;
    }
    const frame = document.createElement('div'); frame.className = 'media-frame';
    let ratio = (slide.w || 16) / (slide.h || 9);
    if (slide.kind === 'video') {
      const video = acquireVideo(slide);
      const poster = photoImage(slide.poster, 'Still frame from the video');
      poster.className = 'video-poster';
      const listen = (type, handler) => video.addEventListener(type, handler, { signal: video._listeners.signal });
      listen('playing', () => {
        poster.hidden = true;
        if (state.video === video && state.playing) {
          clearVideoWatchdog(video);
          ui.loading.hidden = true;
          state.ducked = !video.muted && slide.soundLeads; state.duckLevel = slide.musicLevel ?? 0;
          adjustMusic();
          schedule(Math.max(500, (slide.duration - video.currentTime) * 1000 + 250));
        }
      });
      listen('waiting', () => {
        if (state.video === video && state.playing) {
          clearTimer(); state.ducked = false; adjustMusic(); watchVideo(video, 10000);
        }
      });
      // The clip's end and its timer can both fire; advance only once.
      listen('ended', () => { if (state.playing && state.video === video && state.pendingIndex === null) next(); });
      listen('error', () => {
        poster.hidden = false; releaseVideo(video); layer._video = null;
        if (state.video !== video) return;
        clearTimer(); state.video = null; state.ducked = false; adjustMusic();
        if (state.playing) {
          ui.loading.textContent = 'This clip could not load; continuing shortly';
          ui.loading.hidden = false; schedule(2500);
        }
      });
      frame.append(video, poster); layer._video = video; video._layer = layer;
      if (slide.spoken) {
        // A word said in the clip appears exactly when it is said.
        const spoken = document.createElement('div'); spoken.className = 'spoken';
        spoken.innerHTML = '<span class="en"></span><span class="local"></span>';
        spoken.querySelector('.en').textContent = slide.spoken.text;
        spoken.querySelector('.local').textContent = slide.spoken.local;
        layer.append(spoken);
        const sync = () => spoken.classList.toggle('show', video.currentTime >= slide.spoken.at);
        listen('timeupdate', sync); listen('seeked', sync);
      }
      if (slide.opening) {
        // The landing clip opens the show; the welcome sits beneath it.
        const title = document.createElement('div'); title.className = 'welcome';
        title.innerHTML = '<span class="rule"></span><h1></h1><p></p>';
        title.querySelector('h1').textContent = slide.opening.title;
        title.querySelector('p').textContent = slide.opening.subtitle;
        layer.append(title);
      }
    } else if (slide.kind === 'pair') {
      frame.classList.add('pair');
      ratio = slide.items.reduce((sum, item) => sum + item.w / item.h, 0) * 1.03;
      for (const item of slide.items) {
        const cell = document.createElement('div'); cell.className = 'cell';
        cell.style.setProperty('--cell-ar', `${item.w} / ${item.h}`);
        cell.append(photoImage(item.src, item.name || `Greece trip photograph, ${chapterOf(slide).title}`));
        if (item.name) cell.append(nameTag(item.name, slide));
        frame.append(cell);
      }
    } else {
      const img = photoImage(slide.src, `Greece trip photograph, ${chapterOf(slide).title}`);
      frame.append(img);
      if (slide.kind === 'photo') layer._cleanup = applyPhotoMotion(img, slide, frame);
      if (slide.name) frame.append(nameTag(slide.name, slide, slide.w / slide.h));
    }
    // The manifest marks the few frames that get carved-window side art.
    if (slide.sideArt && ratio < 1.45) layer.append(sideArt(slide, ratio));
    layer.append(frame);
    overlays(layer, slide);
    return layer;
  }

  // ---------- Timing and progress ----------
  function clearTimer() { if (state.timer) clearTimeout(state.timer); state.timer = null; }
  function schedule(milliseconds) {
    clearTimer(); state.remaining = milliseconds; state.slideStarted = performance.now();
    state.timer = setTimeout(next, milliseconds);
  }
  // Dancing photos change on a beat of the song actually playing.
  function holdTime(slide) {
    const beats = slide.onBeat && trip.music[state.track]?.beats;
    if (!beats || audio.paused) return slide.duration;
    const now = audio.currentTime, goal = now + slide.duration;
    const beat = beats.reduce((best, b) => Math.abs(b - goal) < Math.abs(best - goal) ? b : best, beats[0]);
    return beat - now > 0.6 ? beat - now - 0.07 : slide.duration;
  }
  function updateProgress() {
    let fraction = 0;
    if (state.playing) {
      if (state.video && state.video.duration && Number.isFinite(state.video.duration)) {
        fraction = Math.min(1, state.video.currentTime / state.video.duration);
      } else if (state.remaining) fraction = Math.min(1, (performance.now() - state.slideStarted) / state.remaining);
    }
    const position = ((state.index + fraction) / playlist.slides.length) * 100;
    ui.fill.style.width = `${position}%`; ui.marker.style.left = `${position}%`;
    updateMusic();
    if (state.playing) state.raf = requestAnimationFrame(updateProgress);
  }

  // ---------- Music (ready for tracks added to the manifest later) ----------
  const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
  function songUrl(track) {
    const song = trip.music[track];
    return song.file + (song.cacheVersion ? `?v=${encodeURIComponent(song.cacheVersion)}` : '');
  }
  function showTrackCredit(track) {
    const song = trip.music[track];
    ui.credit.textContent = ['NOW PLAYING', song.title.toUpperCase(), song.artist.toUpperCase()].filter(Boolean).join(' · ');
  }
  function cancelIncoming() {
    state.incoming = null;
    standbyAudio.pause(); standbyAudio.removeAttribute('src'); standbyAudio.load();
  }
  // offset: seconds into the track's clip, so a jump lands where the music
  // would be had the show played through to this frame.
  function setTrack(number, playNow = true, offset = 0) {
    if (!hasMusic) return;
    cancelIncoming();
    state.track = number; state.trackReady = false; state.finalLoop = false; state.trackOffset = offset;
    audio.src = songUrl(number); showTrackCredit(number); audio.load();
    if (playNow && state.playing && audio.readyState >= 1) startTrack();
    adjustMusic();
  }
  function startTrack() {
    if (!hasMusic) return;
    const song = trip.music[state.track];
    if (!state.trackReady || audio.currentTime < (song.startAt || 0) - 0.1) {
      const offset = state.trackReady ? 0 : state.trackOffset || 0;
      audio.currentTime = (song.startAt || 0) + offset; state.trackReady = true;
      // Landing mid-song: a short fade-in instead of an abrupt start.
      state.resyncAt = offset > 0 ? performance.now() : 0;
    }
    if (song.maxPlay && audio.currentTime - (song.startAt || 0) >= song.maxPlay) return;
    if (state.playing) audio.play().catch(error => { console.warn('Music playback failed:', error.name, error.message); ui.musicState.textContent = 'TAP'; });
  }
  function slideElapsed() {
    const slide = playlist.slides[state.index];
    if (!slide) return 0;
    if (state.video && Number.isFinite(state.video.currentTime)) return clamp(state.video.currentTime, 0, slide.duration);
    if (!state.remaining) return 0;
    const elapsed = slide.duration - state.remaining / 1000 + (state.playing ? (performance.now() - state.slideStarted) / 1000 : 0);
    return clamp(elapsed, 0, slide.duration);
  }
  function timeToCue(cue) {
    let seconds = -slideElapsed();
    for (let index = state.index; index < cue.index; index++) seconds += playlist.slides[index].duration;
    return Math.max(0, seconds);
  }
  function nextMusicCue() { return playlist.musicCues.find(cue => cue.track > state.track && cue.index > state.index); }
  function prepareIncoming(cue) {
    if (state.incoming?.cue.track === cue.track) return;
    cancelIncoming();
    state.incoming = { cue, started: false, starting: false };
    standbyAudio.volume = 0; standbyAudio.muted = state.muted;
    standbyAudio.src = songUrl(cue.track); standbyAudio.load();
  }
  function startIncoming() {
    const incoming = state.incoming;
    if (!incoming || incoming.started || incoming.starting || !state.playing || standbyAudio.readyState < 1) return;
    incoming.starting = true;
    standbyAudio.currentTime = trip.music[incoming.cue.track].startAt || 0;
    standbyAudio.volume = 0;
    standbyAudio.play().then(() => {
      if (state.incoming !== incoming) return;
      incoming.started = true; incoming.starting = false; adjustMusic();
    }).catch(() => { if (state.incoming === incoming) incoming.starting = false; });
  }
  function syncIncoming() {
    const cue = nextMusicCue();
    if (!cue || state.index < cue.index - (cue.fadeFrames || 2)) return;
    prepareIncoming(cue);
    if (timeToCue(cue) <= 3) startIncoming();
  }
  function commitIncoming(cue) {
    if (!state.incoming?.started || state.incoming.cue.track !== cue.track) return false;
    const outgoing = audio; audio = standbyAudio; standbyAudio = outgoing;
    state.incoming = null; state.track = cue.track; state.trackReady = true; state.finalLoop = false;
    standbyAudio.pause(); standbyAudio.removeAttribute('src'); standbyAudio.load();
    showTrackCredit(cue.track);
    return true;
  }
  function updateMusic() {
    if (!hasMusic) return;
    const song = trip.music[state.track];
    if (!state.trackReady || !state.playing) return;
    syncIncoming();
    const elapsed = Math.max(0, audio.currentTime - (song.startAt || 0));
    if (song.maxPlay && elapsed >= song.maxPlay && !audio.paused) audio.pause();
    adjustMusic();
  }
  function adjustMusic() {
    ui.musicState.textContent = state.muted ? 'OFF' : 'ON';
    ui.music.setAttribute('aria-label', state.muted ? 'Unmute sound' : 'Mute sound');
    if (!hasMusic) return;
    const song = trip.music[state.track];
    const elapsed = Math.max(0, audio.currentTime - (song.startAt || 0));
    let volume = 1, oldGain = 1, newGain = 0;
    const incoming = state.incoming;
    if (incoming) {
      const cue = incoming.cue;
      const fadeStart = Math.max(0, cue.index - (cue.fadeFrames || 2));
      const fadeDuration = playlist.slides.slice(fadeStart, cue.index).reduce((sum, slide) => sum + slide.duration, 0);
      const remaining = timeToCue(cue);
      const lead = Math.min(3, fadeDuration);
      if (remaining > lead) oldGain = 0.65 + 0.35 * clamp((remaining - lead) / Math.max(0.001, fadeDuration - lead));
      else if (incoming.started) {
        const overlap = clamp((lead - remaining) / Math.max(0.001, lead));
        oldGain = 0.65 * Math.cos(overlap * Math.PI / 2); newGain = Math.sin(overlap * Math.PI / 2);
        const combined = Math.max(1, oldGain + newGain); oldGain /= combined; newGain /= combined;
      } else oldGain = 0.65;
    } else if (song.maxPlay) oldGain *= clamp((song.maxPlay - elapsed) / 3);
    if (song.fadeIn) volume *= clamp(elapsed / song.fadeIn);
    if (state.resyncAt) volume *= clamp((performance.now() - state.resyncAt) / 1000);
    if (state.finalLoop) volume *= Math.min(1, elapsed / 3);
    // The music bows out across the closing card instead of stopping dead.
    const current = playlist.slides[state.index];
    if (current?.kind === 'closing') volume *= clamp((current.duration - slideElapsed()) / 5);
    if (state.track === trip.music.length - 1 && Number.isFinite(audio.duration)) volume *= clamp((audio.duration - audio.currentTime) / 3);
    // Music drops (to zero, or the clip's own musicLevel) only while a clip whose sound leads is audibly playing.
    // Eased (about half a second) so the music dips under voices and comes back smoothly.
    // A clip turned down on purpose (wind) leaves the music at full volume.
    const quietClip = (current?.clipVolume ?? 1) < 0.3;
    const target = state.ducked ? state.duckLevel : state.video && !state.video.muted && !state.video.paused && !quietClip ? 0.7 : 1;
    const now = performance.now();
    const step = Math.min(1, (now - (state.gainAt || now)) / 500);
    state.gainAt = now;
    state.videoGain = state.videoGain == null || !state.playing ? target : state.videoGain + (target - state.videoGain) * step;
    const videoFactor = state.videoGain;
    audio.volume = clamp(volume * oldGain * videoFactor);
    standbyAudio.volume = clamp(newGain * videoFactor);
    audio.muted = standbyAudio.muted = state.muted;
  }
  if (hasMusic) {
    for (const element of [audio, standbyAudio]) {
      element.addEventListener('loadedmetadata', () => {
        if (element === audio) startTrack();
        else if (state.incoming && timeToCue(state.incoming.cue) <= 3) startIncoming();
      });
      element.addEventListener('canplay', () => {
        if (element === audio && state.playing && element.paused) startTrack();
        else if (element === standbyAudio && state.incoming && timeToCue(state.incoming.cue) <= 3) startIncoming();
      });
      element.addEventListener('ended', () => {
        if (element !== audio || state.track !== trip.music.length - 1) return;
        state.finalLoop = true; audio.currentTime = trip.music[state.track].startAt || 0;
        if (state.playing) audio.play().catch(() => {});
      });
    }
    setTrack(0, false);
  }

  // The map's flights run with the show: from the start when its slide
  // begins playing, frozen on pause, and complete when reached while paused.
  function syncMap() {
    const svg = state.layer?._map;
    const scene = state.layer?.querySelector('.opening-scene');
    if (scene && state.playing && !reducedMotion) scene.classList.add('run');
    if (!svg || typeof svg.pauseAnimations !== 'function') return;
    if (reducedMotion) { svg.setCurrentTime(30); svg.pauseAnimations(); return; }
    if (!state.playing) {
      if (!svg._started) svg.setCurrentTime(30);
      svg.pauseAnimations(); return;
    }
    if (!svg._started) { svg._started = true; svg.setCurrentTime(0); }
    svg.unpauseAnimations();
  }

  // ---------- Playback ----------
  async function playVideo() {
    const video = state.video;
    if (!video || !state.playing || video._starting || !video.paused) return;
    video._starting = true;
    watchVideo(video, 8000);
    const live = playlist.slides[state.index];
    state.ducked = live.musicLevel === 0 && !video.muted; state.duckLevel = 0; adjustMusic(); // keep music audible while the clip buffers
    try {
      await video.play();
    } catch (error) {
      if (state.video !== video || !state.playing || error.name === 'AbortError') return;
      if (!video.muted) {
        // Still blocked with sound: play silently rather than show a still.
        console.warn('Video sound blocked; playing muted:', error.name, error.message);
        video.muted = true;
        try { await video.play(); } catch (retry) { console.warn('Muted video playback blocked:', retry.name); }
      }
    } finally {
      video._starting = false;
    }
  }
  async function decodeImage(img) {
    try { await img.decode(); } catch (_) { /* A broken asset must not stop navigation. */ }
  }
  function discardLayer(layer) {
    if (layer._discarded) return;
    layer._discarded = true;
    layer._cleanup?.();
    if (layer._video?._layer === layer) releaseVideo(layer._video);
    layer._video = null;
    layer.remove();
  }
  function activateSlide(index, slide, layer, initial) {
    cancelAnimationFrame(state.raf);
    if (state.video) { state.video.pause(); }
    state.video = null; state.ducked = slide.musicLevel === 0 && !isMutedClip(slide); state.duckLevel = 0; state.remaining = 0;
    const old = state.layer;
    const previousIndex = state.index;
    state.index = index; state.layer = layer; state.video = layer._video || null;
    if (hasMusic) {
      const cue = playlist.musicCues.findLast(item => item.index <= index);
      const jumped = !initial && (index < previousIndex || index > previousIndex + 1);
      if (cue && (cue.track !== state.track || jumped || (index === 0 && !initial))) {
        const offset = playlist.slides.slice(cue.index, index).reduce((sum, item) => sum + item.duration, 0);
        if (!jumped && index === cue.index && !commitIncoming(cue)) setTrack(cue.track);
        else if (jumped || index !== cue.index) setTrack(cue.track, true, offset);
      }
    }
    layer.classList.remove('preparing');
    ui.chooser.hidden = state.begun || index > 0;
    theater.classList.toggle('showing-launch', !state.begun && index === 0);
    adjustMusic();
    const placeChange = Boolean(slide.stamp) || ['closing', 'credits', 'tribute', 'map'].includes(slide.kind);
    if (initial) { layer.style.opacity = '1'; if (old && old !== layer) discardLayer(old); }
    else {
      // The outgoing frame stays fully visible underneath until the incoming
      // one is opaque, so a dissolve never shows black. Timers (not only
      // animation frames, which pause in a hidden window) retire old layers,
      // so decoded 4K photos never pile up in memory.
      const enter = () => {
        if (layer._entered) return;
        layer._entered = true;
        layer.classList.add('enter', slide.onBeat ? 'cut' : slide.melt ? 'melt' : placeChange ? 'place' : 'dissolve');
      };
      requestAnimationFrame(enter);
      setTimeout(enter, 60);
      if (old) setTimeout(() => {
        discardLayer(old);
        if (state.layer === layer) prefetchVideo(index + 1);
      }, slide.melt ? 2000 : placeChange ? 1000 : 700);
    }
    const chapter = chapterOf(slide);
    ui.current.textContent = String(index + 1).padStart(3, '0');
    ui.chapter.textContent = slide.kind === 'opening' ? 'Greece' : slide.map === 'overview' ? 'The Route' : slide.kind === 'tribute' ? 'Avi at 80' :
      slide.kind === 'closing' ? 'Ευχαριστώ' : slide.kind === 'credits' ? 'Credits' : chapter.title;
    ui.kicker.textContent = chapter.number ? `STOP ${two(chapter.number)} · ${chapter.subtitle.toUpperCase()}` : 'GREECE · SUMMER 2026';
    syncMap();
    syncTicker(slide);
    ui.date.textContent = formatDate(slide.date);
    ui.loading.hidden = true;
    updateChapterButtons();
    if (state.playing) {
      if (state.video) setTimeout(playVideo, initial ? 0 : 300);
      else schedule(holdTime(slide) * 1000);
    }
    updateProgress();
    prefetch(index + 1);
  }
  function show(index, { initial = false } = {}) {
    if (index < 0 || index >= playlist.slides.length) return;
    const request = ++state.transitionId;
    clearTimer();
    state.ended = false;
    ui.loading.hidden = true;
    if (state.video) state.video.pause();
    if (state.pendingLayer) discardLayer(state.pendingLayer);
    state.pendingLayer = null; state.pendingIndex = null;
    const slide = playlist.slides[index];
    const layer = makeLayer(slide);
    layer.classList.add('preparing');
    stage.append(layer);
    if (initial) { activateSlide(index, slide, layer, true); return; }
    state.pendingLayer = layer; state.pendingIndex = index;
    Promise.all([...layer.querySelectorAll('img')].map(decodeImage)).then(() => {
      if (request !== state.transitionId) return;
      state.pendingLayer = null; state.pendingIndex = null;
      activateSlide(index, slide, layer, false);
    });
  }
  function prefetch(start) {
    // A short rolling window; large decoded photos can exhaust an iPad's memory.
    const keep = new Set();
    for (let offset = 0; offset < 3; offset++) {
      const slide = playlist.slides[start + offset];
      if (!slide) break;
      const sources = slide.kind === 'pair' ? slide.items.map(item => item.src) :
        slide.kind === 'video' ? [slide.poster] : slide.kind === 'map' ? [trip.route.maps[slide.map].src] :
        slide.kind === 'tribute' ? slide.photos.map(photo => photo.src) : slide.src ? [slide.src] : [];
      for (const src of sources) {
        keep.add(src);
        if (!imagePreloads.has(src)) {
          const image = new Image(); image.src = src; imagePreloads.set(src, image);
          if (offset === 0) image.decode().catch(() => {});
        }
      }
    }
    for (const key of imagePreloads.keys()) if (!keep.has(key)) imagePreloads.delete(key);
    prefetchVideo(start);
  }
  function prefetchVideo(start) {
    const slide = playlist.slides.slice(start, start + 3).find(item => item.kind === 'video');
    if (!slide || videoPool.some(video => video._source === slide.src)) return;
    const spare = videoPool.find(video => video !== state.video && !video._layer);
    if (spare) loadVideo(spare, slide);
  }

  function play() {
    if (state.playing) return;
    // Opened from the Home Screen icon: go straight to picture-and-titles only.
    if (standalone && !presentation) setPresentation(true);
    if (state.ended) { returnToStart(); }
    state.playing = true; state.begun = true;
    ui.chooser.hidden = true; ui.mode.hidden = true;
    theater.classList.remove('showing-launch');
    ui.playIcon.textContent = 'Ⅱ'; ui.play.setAttribute('aria-label', 'Pause slideshow');
    shell.classList.remove('is-paused');
    syncMap();
    unlockVideoPool();
    if (hasMusic) {
      if (audio.readyState >= 1) startTrack();
      else audio.play().catch(error => { if (error.name !== 'AbortError') ui.musicState.textContent = 'TAP'; });
      if (!state.incoming && trip.music.length > 1) {
        // Unlock the second audio element inside the same gesture (iOS).
        const unlock = standbyAudio;
        unlock.src = songUrl(1); unlock.volume = 0;
        unlock.play().then(() => { if (!state.incoming && unlock === standbyAudio) { unlock.pause(); unlock.removeAttribute('src'); unlock.load(); } })
          .catch(() => { if (!state.incoming && unlock === standbyAudio) { unlock.removeAttribute('src'); unlock.load(); } });
      }
      if (state.incoming?.started) standbyAudio.play().catch(() => {});
    }
    if (state.pendingLayer) { /* The outgoing frame stays up until the next one is decoded. */ }
    else if (state.video) {
      // A tap may lift a mute that Safari forced on an earlier attempt.
      state.video.muted = !clipHasSound(playlist.slides[state.index]);
      playVideo();
    } else schedule(state.remaining || playlist.slides[state.index].duration * 1000);
    updateProgress();
  }
  function pause() {
    if (!state.playing) return;
    if (state.timer) state.remaining = Math.max(100, state.remaining - (performance.now() - state.slideStarted));
    clearTimer(); state.playing = false; cancelAnimationFrame(state.raf);
    if (state.video) { clearVideoWatchdog(state.video); state.video.pause(); }
    audio.pause(); standbyAudio.pause();
    shell.classList.add('is-paused');
    syncMap();
    ui.mode.hidden = false;
    ui.playIcon.textContent = '▶'; ui.play.setAttribute('aria-label', 'Play slideshow');
  }
  function togglePlay() { state.playing ? pause() : play(); }
  function endRide() {
    // The closing card stays up, with its own "ride it again" button.
    pause(); state.ended = true;
    ui.fill.style.width = '100%'; ui.marker.style.left = '100%';
  }
  function next() {
    const index = state.pendingIndex ?? state.index;
    if (index + 1 >= playlist.slides.length) endRide(); else show(index + 1);
  }
  function returnToStart() {
    pause(); audio.pause(); standbyAudio.pause(); cancelIncoming();
    state.begun = false; state.remaining = 0;
    if (hasMusic) setTrack(0, false);
    show(0, { initial: false });
  }
  function previous() {
    const index = Math.max(0, (state.pendingIndex ?? state.index) - 1);
    if (index === 0) returnToStart(); else show(index);
  }
  function jump(index) {
    if (index === 0) returnToStart(); else show(index);
  }

  // ---------- Chapter menu (top bar) ----------
  // One button per place; jumps to that chapter's first frame in the current show.
  function updateChapterButtons() {
    const current = playlist.slides[state.pendingIndex ?? state.index]?.chapter ?? 0;
    ui.nav.querySelectorAll('button').forEach(button => {
      const active = Number(button.dataset.chapter) === current;
      button.classList.toggle('active', active);
      if (active) button.setAttribute('aria-current', 'true'); else button.removeAttribute('aria-current');
    });
  }
  function buildChapterButtons() {
    ui.nav.replaceChildren();
    playlist.chapters.forEach(chapter => {
      const button = document.createElement('button'); button.type = 'button'; button.dataset.chapter = chapter.number;
      button.title = chapter.subtitle;
      button.innerHTML = `<span class="chapter-num">${chapter.number ? two(chapter.number) : '◆'}</span><strong></strong>`;
      button.querySelector('strong').textContent = chapter.number ? chapter.title : 'Route';
      button.addEventListener('click', () => {
        if (chapter.index === 0) { returnToStart(); return; }
        state.begun = true; ui.chooser.hidden = true; theater.classList.remove('showing-launch');
        show(chapter.index);
      });
      ui.nav.append(button);
    });
    updateChapterButtons();
  }
  buildChapterButtons();

  function switchMode(mode) {
    if (state.playing || mode === playlist.mode) return;
    state.transitionId++;
    clearTimer(); cancelAnimationFrame(state.raf); audio.pause(); standbyAudio.pause();
    if (state.pendingLayer) discardLayer(state.pendingLayer);
    if (state.layer) discardLayer(state.layer);
    state.pendingLayer = null; state.pendingIndex = null; state.layer = null; state.video = null;
    imagePreloads.clear();
    videoPool.forEach(releaseVideo);
    playlist = mode === 'full' ? fullPlan : quickPlan;
    state.begun = false; state.index = 0; state.remaining = 0; state.ended = false;
    if (hasMusic) setTrack(0, false);
    updateModeUi(); buildChapterButtons();
    show(0, { initial: true });
  }

  // ---------- Album ----------
  const album = {
    root: $('album'), rail: $('albumChapters'), grid: $('albumGrid'), title: $('albumTitle'), all: $('albumAll'),
    lightbox: $('lightbox'), media: $('lightboxMedia'), label: $('lbLabel'), chapter: 0, items: [], at: 0
  };
  // One entry per photo or clip, in show order, with its original slide index.
  const albumEntries = trip.slides.flatMap((slide, originalIndex) => {
    if (['opening', 'closing', 'credits', 'map', 'tribute'].includes(slide.kind)) return [];
    const base = { originalIndex, chapter: slide.chapter, kind: slide.kind === 'video' ? 'video' : 'photo' };
    if (slide.kind === 'pair') return slide.items.map(item => ({ ...base, ...item, kind: 'photo' }));
    return [{ ...base, id: slide.id, src: slide.src, thumb: slide.thumb, poster: slide.poster, w: slide.w, h: slide.h, name: slide.name,
      rating: slide.rating, date: slide.date, duration: slide.duration, caption: slide.caption, fullOnly: slide.fullOnly }];
  });
  function albumVisible() {
    const showAll = album.all.checked;
    return albumEntries.filter(entry => entry.chapter === album.chapter && (showAll || ((entry.rating ?? 3) >= 3 && !entry.fullOnly)));
  }
  function renderAlbum() {
    album.rail.querySelectorAll('button').forEach(b => b.classList.toggle('active', Number(b.dataset.chapter) === album.chapter));
    const chapter = trip.chapters[album.chapter];
    album.items = albumVisible();
    const dates = album.items.map(entry => entry.date).filter(Boolean).sort();
    const when = dates.length ? (formatDate(dates[0]).slice(0, 6) === formatDate(dates.at(-1)).slice(0, 6) ? formatDate(dates[0]) :
      `${formatDate(dates[0])} – ${formatDate(dates.at(-1))}`) : '';
    album.title.innerHTML = `<span class="k">${chapter.number ? `STOP ${two(chapter.number)}` : 'THE ROUTE'}</span><h2></h2><p></p>`;
    album.title.querySelector('h2').textContent = chapter.title;
    album.title.querySelector('p').textContent = [chapter.subtitle, when, `${album.items.length} frames`].filter(Boolean).join(' · ');
    album.grid.replaceChildren();
    album.items.forEach((entry, i) => {
      const button = document.createElement('button'); button.type = 'button';
      button.className = `thumb${(entry.rating ?? 3) < 3 ? ' low' : ''}`;
      const ratio = entry.w / entry.h;
      button.style.width = `${Math.round(170 * ratio)}px`; button.style.flexGrow = String(ratio);
      const img = document.createElement('img'); img.loading = 'lazy'; img.src = entry.thumb; img.alt = entry.caption || chapter.title;
      button.append(img);
      if (entry.kind === 'video') {
        const badge = document.createElement('span'); badge.className = 'badge'; badge.textContent = `▶ ${durationLabel(entry.duration)}`;
        button.append(badge);
      }
      button.addEventListener('click', () => openLightbox(i));
      album.grid.append(button);
    });
    $('albumMain').scrollTop = 0;
  }
  function buildAlbumRail() {
    album.rail.replaceChildren();
    trip.chapters.forEach((chapter, number) => {
      const button = document.createElement('button'); button.type = 'button'; button.dataset.chapter = number;
      button.innerHTML = `<span class="num">${chapter.number ? two(chapter.number) : '◆'}</span><span><strong></strong><small></small></span>`;
      button.querySelector('small').textContent = chapter.subtitle;
      button.querySelector('strong').textContent = chapter.title;
      button.addEventListener('click', () => { album.chapter = number; renderAlbum(); });
      album.rail.append(button);
    });
  }
  buildAlbumRail();
  function openAlbum() {
    pause();
    album.chapter = playlist.slides[state.index]?.chapter ?? 0;
    album.all.checked = playlist.mode === 'full';
    album.root.hidden = false; renderAlbum();
  }
  function closeAlbum() { closeLightbox(); album.root.hidden = true; }
  function openLightbox(i) {
    album.at = (i + album.items.length) % album.items.length;
    const entry = album.items[album.at];
    album.media.querySelector('video')?.pause();
    album.media.replaceChildren();
    if (entry.kind === 'video') {
      const video = document.createElement('video');
      video.src = entry.src; video.poster = entry.poster; video.controls = true; video.playsInline = true; video.autoplay = true;
      album.media.append(video);
    } else album.media.append(photoImage(entry.src, entry.caption || 'Trip photograph'));
    album.label.textContent = [entry.name, entry.caption, formatDate(entry.date), `${album.at + 1} / ${album.items.length}`].filter(Boolean).join(' · ');
    album.lightbox.hidden = false;
  }
  function closeLightbox() {
    album.media.querySelector('video')?.pause();
    album.media.replaceChildren(); album.lightbox.hidden = true;
  }
  function playFromAlbum() {
    const entry = album.items[album.at];
    let index = playlist.slides.findIndex(slide => slide.originalIndex === entry.originalIndex);
    if (index < 0) index = playlist.slides.findIndex(slide => slide.originalIndex > entry.originalIndex);
    if (index < 0) index = playlist.slides.length - 1;
    closeAlbum();
    state.begun = true; ui.chooser.hidden = true; theater.classList.remove('showing-launch');
    show(index);
    play();
  }
  ui.albumBtn.addEventListener('click', openAlbum);
  $('albumClose').addEventListener('click', closeAlbum);
  album.all.addEventListener('change', renderAlbum);
  $('lbPrev').addEventListener('click', () => openLightbox(album.at - 1));
  $('lbNext').addEventListener('click', () => openLightbox(album.at + 1));
  $('lbClose').addEventListener('click', closeLightbox);
  $('lbPlay').addEventListener('click', playFromAlbum);

  // ---------- Controls ----------
  ui.quick.addEventListener('click', () => switchMode('quick'));
  ui.full.addEventListener('click', () => switchMode('full'));
  ui.mode.addEventListener('click', () => switchMode(playlist.mode === 'quick' ? 'full' : 'quick'));
  ui.play.addEventListener('click', togglePlay);
  ui.next.addEventListener('click', next);
  ui.prev.addEventListener('click', previous);
  ui.progress.addEventListener('click', event => {
    const box = ui.progress.getBoundingClientRect();
    const fraction = clamp((event.clientX - box.left) / box.width);
    jump(Math.min(playlist.slides.length - 1, Math.floor(fraction * playlist.slides.length)));
  });
  ui.music.addEventListener('click', () => {
    state.muted = !state.muted;
    if (state.video) {
      // Unmuting here is inside a tap, which Safari allows.
      state.video.muted = !clipHasSound(playlist.slides[state.index]);
    }
    adjustMusic();
    if (hasMusic && !state.muted && state.playing && audio.paused) audio.play().catch(() => {});
  });
  let presentation = false;
  const standalone = navigator.standalone === true ||
    window.matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
  // iPhone/iPad Safari cannot hide its own bars for a web page; a Home Screen
  // web app can. Offer that once, in Safari only.
  if (isIOS && !standalone) {
    let dismissed = false;
    try { dismissed = localStorage.getItem('greece-home-hint') === 'dismissed'; } catch (_) { /* storage may be blocked */ }
    if (!dismissed) {
      const hint = document.createElement('div'); hint.className = 'home-hint';
      hint.innerHTML = '<span>For true full screen: tap <b>Share</b> <span aria-hidden="true">⬆︎</span> then <b>Add to Home Screen</b>, and open the show from its icon.</span><button type="button" aria-label="Dismiss">×</button>';
      hint.querySelector('button').addEventListener('click', () => {
        hint.remove();
        try { localStorage.setItem('greece-home-hint', 'dismissed'); } catch (_) { /* fine */ }
      });
      theater.append(hint);
    }
  }
  function setPresentation(active) {
    presentation = active;
    document.documentElement.classList.toggle('presentation', active);
    resumeAfterPresentationChange();
  }
  function resumeAfterPresentationChange() {
    setTimeout(() => { if (state.playing && !state.pendingLayer && state.video?.paused) playVideo(); }, 200);
  }
  // While the show plays (or in fullscreen) the pointer hides after 2 s without movement.
  let cursorTimer = 0;
  const immersive = () => state.playing || Boolean(document.fullscreenElement || document.webkitFullscreenElement) ||
    document.documentElement.classList.contains('presentation');
  function wakeCursor() {
    document.documentElement.classList.remove('cursor-hidden');
    clearTimeout(cursorTimer);
    cursorTimer = setTimeout(() => {
      if (immersive() && $('album').hidden) document.documentElement.classList.add('cursor-hidden');
    }, 2000);
  }
  ['mousemove', 'mousedown', 'keydown'].forEach(type => document.addEventListener(type, wakeCursor, { passive: true }));
  document.addEventListener('fullscreenchange', wakeCursor);
  document.addEventListener('webkitfullscreenchange', wakeCursor);
  document.addEventListener('fullscreenchange', resumeAfterPresentationChange);
  document.addEventListener('webkitfullscreenchange', resumeAfterPresentationChange);
  ui.fullscreen.addEventListener('click', async () => {
    if (presentation) { setPresentation(false); return; }
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (exit) await exit.call(document);
      return;
    }
    const root = document.documentElement;
    const request = root.requestFullscreen || root.webkitRequestFullscreen;
    if (request) { try { await request.call(root); return; } catch (_) { /* iPhone: fall back below. */ } }
    setPresentation(true);
  });
  stage.addEventListener('click', () => { if (presentation) setPresentation(false); });
  document.addEventListener('keydown', event => {
    if (event.target instanceof HTMLButtonElement && event.code === 'Space') return;
    if (!album.root.hidden) {
      if (event.code === 'Escape') album.lightbox.hidden ? closeAlbum() : closeLightbox();
      if (!album.lightbox.hidden && event.code === 'ArrowRight') openLightbox(album.at + 1);
      if (!album.lightbox.hidden && event.code === 'ArrowLeft') openLightbox(album.at - 1);
      if (event.code === 'KeyA') closeAlbum();
      return;
    }
    if (['ArrowRight', 'ArrowLeft', 'Space', 'KeyF', 'KeyM', 'KeyA', 'Escape'].includes(event.code)) event.preventDefault();
    if (event.code === 'ArrowRight') next();
    if (event.code === 'ArrowLeft') previous();
    if (event.code === 'Space') togglePlay();
    if (event.code === 'KeyF') ui.fullscreen.click();
    if (event.code === 'KeyM') ui.music.click();
    if (event.code === 'KeyA') openAlbum();
  });
  // Test hook for automated Safari checks.
  window.__show = { state, get playlist() { return playlist; }, show, next, play, pause, switchMode };
  // ?mode=quick|full&frame=N opens paused on a given frame (review and testing).
  const params = new URLSearchParams(location.search);
  if (params.get('mode') === 'quick') switchMode('quick');
  const startFrame = Math.min(playlist.slides.length - 1, Math.max(0, Number(params.get('frame')) || 0));
  if (startFrame) { state.begun = true; ui.chooser.hidden = true; }
  show(startFrame, { initial: true });
})();
