'use strict';

const pick = selector => document.querySelector(selector);
const all = selector => Array.from(document.querySelectorAll(selector));
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const player = pick('#player');
const play = pick('#play');
const comparison = pick('.paperComparison');
const showFigure = pick('#showFigure');

function showCover(visible) {
  player.hidden = visible;
  player.controls = !visible;
  play.hidden = comparison.hidden = !visible;
  pick('#returnControls').hidden = visible;
}

function watch() {
  showCover(false);
  if (player.currentTime) player.currentTime = 0;
  player.focus({ preventScroll: true });
  const bounds = player.getBoundingClientRect();
  if (bounds.top < 0 || bounds.bottom > innerHeight - 60) {
    pick('.screen').scrollIntoView({block: 'center', behavior: motion.matches ? 'instant' : 'smooth'});
  }
  player.play().catch(error => {
    if (error.name !== 'AbortError') player.controls = true;
  });
}

function restoreFigure() {
  const hadFocus = player === document.activeElement || showFigure === document.activeElement;
  player.pause();
  showCover(true);
  if (hadFocus) play.focus({preventScroll: true});
}

showCover(true);
play.onclick = watch;
showFigure.onclick = () => {
  restoreFigure();
  comparison.scrollIntoView({block: 'nearest', behavior: motion.matches ? 'instant' : 'smooth'});
};
player.addEventListener('ended', restoreFigure);

const expand = pick('#expand');
function showAbstract(full) {
  expand.setAttribute('aria-expanded', String(full));
  expand.textContent = full ? 'Short version' : 'Full abstract';
  pick('#paper-abstract').hidden = !full;
  pick('#summary').hidden = full;
}
expand.hidden = false;
showAbstract(false);
expand.onclick = () => showAbstract(expand.getAttribute('aria-expanded') !== 'true');

const copy = pick('#copy');
copy.hidden = false;
let reset;
copy.onclick = async () => {
  const code = pick('#citation');
  clearTimeout(reset);
  try {
    await navigator.clipboard.writeText(code.textContent.trim());
    copy.textContent = 'Copied';
  } catch {
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(code);
    selection.removeAllRanges();
    selection.addRange(range);
    copy.textContent = 'Selected for copying';
  }
  reset = setTimeout(() => { copy.textContent = 'Copy BibTeX'; }, 2400);
};

all('.views').forEach(group => {
  const buttons = Array.from(group.querySelectorAll('button'));
  const captions = Array.from(group.parentElement.querySelectorAll(':scope > span'));
  const views = buttons.map(button => document.getElementById(button.getAttribute('aria-controls')));
  buttons.forEach((button, selected) => {
    button.onclick = () => {
      if (button.getAttribute('aria-pressed') === 'true') return;
      const before = group.getBoundingClientRect().top;
      views.forEach((view, index) => {
        view.hidden = captions[index].hidden = index !== selected;
        buttons[index].setAttribute('aria-pressed', String(index === selected));
      });
      const delta = group.getBoundingClientRect().top - before;
      if (delta) window.scrollBy(0, delta);
    };
  });
  group.hidden = false;
});

const loops = all('video[loop]');
function addPlaybackControls(video) {
  const wrapper = document.createElement('div');
  wrapper.className = 'loop-player';
  const label = video.closest('.topic')?.querySelector('h2, h3').textContent ||
    video.closest('figure').querySelector('figcaption').firstChild.textContent;
  wrapper.innerHTML = `
    <button type="button" class="toggle">
      <span class="icon"><svg viewBox="0 0 20 20" aria-hidden="true">
        <path class="play-icon" d="M5 2L18 10 5 18Z"/>
        <path class="pause-icon" d="M4 3h4v14H4zM12 3h4v14h-4z"/>
      </svg></span>
    </button>
    <input class="seek" type="range" min="0" max="100" value="0" step="0.1">
    <button type="button" class="enlarge">
      <svg viewBox="0 0 20 20" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" d="M2 8V2h6m4 0h6v6m0 4v6h-6m-4 0H2v-6"/></svg>
    </button>`;
  const toggle = wrapper.querySelector('.toggle');
  const seek = wrapper.querySelector('.seek');
  const large = wrapper.querySelector('.enlarge');
  function draw() {
    wrapper.classList.toggle('running', !video.paused);
    toggle.setAttribute('aria-label', (video.paused ? 'Play ' : 'Pause ') + label);
  }
  function update() {
    const percent = 100 * video.currentTime / video.duration || 0;
    seek.value = percent;
    seek.style.setProperty('--played', percent + '%');
    seek.setAttribute('aria-valuetext', Math.round(percent) + '%');
  }
  seek.setAttribute('aria-label', 'Seek within ' + label);
  large.setAttribute('aria-label', 'Full screen for ' + label);
  toggle.onclick = () => {
    if (video.paused) video.play().catch(() => { video.controls = true; wrapper.replaceWith(video); });
    else video.pause();
  };
  seek.oninput = () => {
    if (Number.isFinite(video.duration)) {
      video.currentTime = video.duration * seek.valueAsNumber / 100;
      update();
    }
  };
  seek.disabled = video.readyState < 1;
  video.addEventListener('loadedmetadata', () => { seek.disabled = false; });
  large.hidden = !(document.fullscreenEnabled || video.webkitEnterFullscreen);
  large.onclick = async () => {
    try {
      if (document.fullscreenEnabled) await video.requestFullscreen();
      else video.webkitEnterFullscreen();
    } catch { large.hidden = true; }
  };
  video.addEventListener('fullscreenchange', () => {
    video.controls = document.fullscreenElement === video;
  });
  video.addEventListener('play', draw);
  video.addEventListener('pause', draw);
  video.addEventListener('timeupdate', update);
  video.controls = false;
  video.before(wrapper);
  wrapper.prepend(video);
  draw();
}
loops.forEach(addPlaybackControls);

const visible = new Set();
const manualPause = new WeakSet();
const automaticPause = new WeakSet();
const blocked = new WeakSet();
const saveData = navigator.connection?.saveData;

function stop(video) {
  if (video.paused) return;
  automaticPause.add(video);
  video.pause();
}

function sync(video) {
  if ((document.fullscreenElement !== video && !visible.has(video)) || document.hidden || !player.paused) {
    stop(video);
  } else if (!motion.matches && !saveData && !manualPause.has(video) && !blocked.has(video) && video.paused) {
    video.play().catch(error => {
      if (error.name !== 'AbortError') blocked.add(video);
    });
  }
}
function refresh() { loops.forEach(sync); }
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const video = entry.target;
      if (entry.isIntersecting && entry.intersectionRatio >= .35) visible.add(video);
      else visible.delete(video);
      sync(video);
    }
  }, {threshold: [0, .35]});

  for (const video of loops) {
    video.addEventListener('pause', () => {
      if (!automaticPause.delete(video)) manualPause.add(video);
    });
    video.addEventListener('play', () => {
      manualPause.delete(video);
      blocked.delete(video);
      if (!player.paused) player.pause();
    });
    observer.observe(video);
  }
  player.addEventListener('play', refresh);
  player.addEventListener('pause', refresh);
  document.addEventListener('visibilitychange', refresh);
  motion.addEventListener('change', () => {
    if (motion.matches) loops.forEach(stop);
    else refresh();
  });
}
