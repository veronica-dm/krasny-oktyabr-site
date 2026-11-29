const motionAllowed = matchMedia('(prefers-reduced-motion: no-preference)');
const hoverAvailable = matchMedia('(hover: hover)');
const viewer = document.querySelector('#tour-films');
const filmPixelsPerSecond = 100;

function animateStrip(strip, direction) {
  let touching = false;
  let resumeTimer = 0;
  let inView = false;
  const frames = [...strip.children];
  const copies = [];
  let animation = 0;



  function updateStrip() {
    cancelAnimationFrame(animation);
    const widths = frames.map(frame => frame.getBoundingClientRect().width);
    const gap = parseFloat(getComputedStyle(strip).columnGap);
    const cycleWidth = widths.reduce((total, width) => total + width + gap, 0);
    if (!cycleWidth) return;
    const needed = motionAllowed.matches ? Math.ceil(strip.clientWidth / cycleWidth) * frames.length : 0;
    while (copies.length < needed) {
      const copy = frames[copies.length % frames.length].cloneNode(true);
      copy.setAttribute('aria-hidden', 'true');
      if (copy.matches('button')) copy.tabIndex = -1;
      strip.append(copy);
      copies.push(copy);
    }
    for (const [index, copy] of copies.entries()) copy.hidden = index >= needed;
    const hovering = hoverAvailable.matches && strip.matches(':hover');
    if (!motionAllowed.matches || !inView || viewer.open || document.hidden || touching || resumeTimer || hovering || (strip.matches(':focus-visible') || strip.querySelector(':focus-visible')) || strip.scrollWidth <= strip.clientWidth) return;

    let position = strip.scrollLeft;
    let lastTime;
    function advance(time) {
      const distance = Math.min(time - (lastTime ?? time), 64) * filmPixelsPerSecond / 1000;
      position = (position + direction * distance + cycleWidth) % cycleWidth;
      strip.scrollLeft = position;
      lastTime = time;
      animation = requestAnimationFrame(advance);
    }
    animation = requestAnimationFrame(advance);
  }

  for (const event of ['pointerenter', 'pointerleave', 'focusin', 'focusout']) {
    strip.addEventListener(event, () => requestAnimationFrame(updateStrip));
  }
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    updateStrip();
  }).observe(strip);
  // Дождаться окончания инерции нативного свайпа перед возвратом к автопрокрутке.
  function resumeAfterSwipe() {
    clearTimeout(resumeTimer);
    resumeTimer = setTimeout(() => {
      resumeTimer = 0;
      updateStrip();
    }, 400);
  }
  strip.addEventListener('touchstart', () => {
    touching = true;
    clearTimeout(resumeTimer);
    resumeTimer = 0;
    cancelAnimationFrame(animation);
  }, {passive:true});
  for (const event of ['touchend', 'touchcancel']) {
    strip.addEventListener(event, e => {
      touching = e.touches.length > 0;
      if (!touching) resumeAfterSwipe();
    }, {passive:true});
  }
  strip.addEventListener('scroll', () => {
    if (resumeTimer) resumeAfterSwipe();
  }, {passive:true});
  motionAllowed.addEventListener('change', updateStrip);
  hoverAvailable.addEventListener('change', updateStrip);
  window.addEventListener('resize', updateStrip);
  document.addEventListener('visibilitychange', updateStrip);

  viewer.addEventListener('close', updateStrip);
  viewer.addEventListener('galleryopen', updateStrip);
}

const videoStrip = document.querySelector('.video-strip');
const clips = [...videoStrip.children];
const player = viewer.querySelector('video');
const caption = viewer.querySelector('.gallery-caption');
const soundButton = viewer.querySelector('.gallery-sound');
function updateSoundButton() {
  const silent = player.muted || player.volume === 0;
  soundButton.dataset.silent = String(silent);
  soundButton.querySelector('span').textContent = silent ? 'Включить звук' : 'Выключить звук';
}
soundButton.addEventListener('click', () => {
  const enable = player.muted || player.volume === 0;
  if (enable && player.volume === 0) player.volume = 1;
  player.muted = !enable;
  updateSoundButton();
});
player.addEventListener('volumechange', updateSoundButton);
let activeClip = 0;

function playClip(index) {
  activeClip = (index + clips.length) % clips.length;
  const clip = clips[activeClip];
  caption.textContent = clip.dataset.title;
  player.poster = clip.querySelector('img').src;
  player.src = clip.dataset.src;
  player.play().catch(() => {}); // Нативная кнопка доступна при запрете автовоспроизведения.
}

videoStrip.addEventListener('click', event => {
  const clip = event.target.closest('[data-clip]');
  if (!clip) return;
  player.muted = true;
  updateSoundButton();
  viewer.showModal();
  viewer.dispatchEvent(new Event('galleryopen'));
  playClip(Number(clip.dataset.clip));
});
viewer.querySelector('.gallery-prev').addEventListener('click', () => playClip(activeClip - 1));
viewer.querySelector('.gallery-next').addEventListener('click', () => playClip(activeClip + 1));
viewer.addEventListener('keydown', event => {
  if (event.target === player) return;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    playClip(activeClip + (event.key === 'ArrowLeft' ? -1 : 1));
  }
});
viewer.addEventListener('close', () => {
  player.pause();
  player.removeAttribute('src');
  player.load();
});
animateStrip(document.querySelector('.photo-strip'), 1);
animateStrip(videoStrip, -1);

// Высокий лист сначала прокручивается до нижнего края и только затем закрепляется.
const stack = document.querySelector('.stops');
const sheets = stack.querySelectorAll('li');
stack.style.setProperty('--step-count', sheets.length);
const page = document.querySelector("main");
function measureSheets() {
  if (getComputedStyle(sheets[0]).position !== 'sticky') return;
  const visibleHeight = Math.min(window.innerHeight, page.clientHeight);
  const headerHeight = document.querySelector('.masthead').offsetHeight;
  const height = Math.max(...Array.from(sheets, sheet => sheet.offsetHeight));
  const lastInset = parseFloat(getComputedStyle(sheets[sheets.length - 1]).getPropertyValue('--sheet-top'));
  const firstInset = parseFloat(getComputedStyle(sheets[0]).getPropertyValue('--sheet-top'));
  const top = Math.min(headerHeight + firstInset, visibleHeight - height - (lastInset - firstInset) - 4);
  stack.style.setProperty('--stack-top', top + 'px');
}
const sheetSizes = new ResizeObserver(measureSheets);
for (const sheet of sheets) sheetSizes.observe(sheet);
window.addEventListener('resize', measureSheets);

sheetSizes.observe(page);
sheetSizes.observe(document.querySelector('.masthead'));

// Один оттиск на заголовок раздела. На телефонах наблюдатель не запускается.
const printMotion = matchMedia('(min-width:761px) and (hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)');
if ('IntersectionObserver' in window) {
  const titles = document.querySelectorAll('#cover-title .name, main h2');
  const printed = new WeakSet();
  const observer = new IntersectionObserver(entries => {
    if (!printMotion.matches) return;
    for (const entry of entries) {
      if (!entry.isIntersecting || printed.has(entry.target)) continue;
      printed.add(entry.target);
      observer.unobserve(entry.target);
      entry.target.classList.add('press-impression');
    }
  }, {threshold:0.35});
  function updatePrintMotion() {
    observer.disconnect();
    for (const title of titles) {
      title.classList.remove('press-impression');
      if (printMotion.matches && !printed.has(title)) observer.observe(title);
    }
  }
  document.addEventListener('animationend', event => {
    if (event.animationName === 'ink-pressure') event.target.parentElement.classList.remove('press-impression');
  });
  printMotion.addEventListener('change', updatePrintMotion);
  updatePrintMotion();
}
