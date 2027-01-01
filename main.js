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

all('.clip').forEach(clip => {
  const button = clip.querySelector('button');
  const video = clip.querySelector('video');
  function showPoster(visible) {
    button.hidden = !visible;
    video.controls = !visible;
  }
  showPoster(true);
  button.onclick = () => {
    showPoster(false);
    video.focus({preventScroll: true});
    video.play().catch(() => { video.controls = true; });
  };
  video.onplay = () => showPoster(false);
  video.onended = () => {
    video.load();
    showPoster(true);
  };
});
const videos = all('video');
for (const active of videos) {
  active.addEventListener('play', () => {
    for (const other of videos) if (other !== active && !other.paused) other.pause();
  });
}

all('.views').forEach(group => {
  const buttons = Array.from(group.querySelectorAll('button'));
  const captions = Array.from(group.parentElement.querySelectorAll(':scope > span'));
  const views = buttons.map(button => document.getElementById(button.getAttribute('aria-controls')));
  buttons.forEach((button, selected) => {
    button.onclick = () => {
      if (button.getAttribute('aria-pressed') === 'true') return;
      const before = group.getBoundingClientRect().top;
      views.forEach((view, index) => {
        const hide = index !== selected;
        if (hide) view.querySelector('video')?.pause();
        view.hidden = captions[index].hidden = hide;
        buttons[index].setAttribute('aria-pressed', String(!hide));
      });
      const delta = group.getBoundingClientRect().top - before;
      if (delta) window.scrollBy(0, delta);
    };
  });
  group.hidden = false;
});
