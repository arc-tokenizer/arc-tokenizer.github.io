'use strict';

const pick = selector => document.querySelector(selector);
const all = selector => Array.from(document.querySelectorAll(selector));
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const player = pick('#player');
const play = pick('#play');
const chapters = all('.chapters button');

function showCover(visible) {
  player.controls = !visible;
  play.hidden = !visible;
  if (visible) chapters.forEach(button => button.removeAttribute('aria-current'));
}

function watch(button) {
  const start = Number(button.dataset.start);
  showCover(false);
  player.onloadedmetadata = null;
  if (player.readyState >= 1) player.currentTime = start;
  else player.onloadedmetadata = () => { player.currentTime = start; };
  if (button === play) player.focus({ preventScroll: true });
  if (player.getBoundingClientRect().top < 60) {
    player.scrollIntoView({block: 'center', behavior: motion.matches ? 'instant' : 'smooth'});
  }
  player.play().catch(error => {
    if (error.name !== 'AbortError') player.controls = true;
  });
}

showCover(true);
pick('.chapters').hidden = false;
all('[data-start]').forEach(button => button.onclick = () => watch(button));
player.addEventListener('ended', () => {
  // Reload the poster and let a new play start from the beginning.
  player.onloadedmetadata = null;
  player.load();
  showCover(true);
});
player.ontimeupdate = () => {
  if (!play.hidden) return;
  const active = chapters.filter(button => player.currentTime >= Number(button.dataset.start) - 0.05).pop();
  chapters.forEach(button => {
    if (button === active) button.setAttribute('aria-current', 'true');
    else button.removeAttribute('aria-current');
  });
};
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

// Illustrative 10 cm path. The slow reach takes twice as long per waypoint in ARC.
const tracks = all('.route svg').map(svg => {
  const path = svg.querySelector('path');
  const dots = Array.from(svg.querySelectorAll('g'), group => ({
    dot: group.querySelector('circle'), bar: group.querySelector('rect')
  }));
  return {path, pathLen: path.getTotalLength(), dots};
});
let value=1,raf=0;
function drawMotion(f){
  tracks.forEach(({path,pathLen,dots},line)=>{
    const part=line===0?(1+f)/8:1/4;
    dots.forEach(({dot,bar},j)=>{
      const point=path.getPointAtLength(pathLen*part*(1+j));
      dot.setAttribute('cx',point.x); dot.setAttribute('cy',point.y);
      const width=24*(line===0?1+f:1);
      bar.setAttribute('width',width);bar.setAttribute('x',point.x-width/2);
    });
  });
}
function spacing(button){
  const target=Number(button.dataset.mode==='arc'), last=value, started=performance.now();
  all('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b===button));
  pick('#explain').textContent=target?
    'Both reaches have a waypoint every 2.5 cm. At 10 cm/s, each step takes twice as long.':
    'With a target every 0.125 seconds, four steps cover 5 cm in the slower reach and 10 cm in the faster one.';
  cancelAnimationFrame(raf);
  function tick(t){
    const u=motion.matches?1:Math.max(0,Math.min(1,(t-started)/760));
    value=last+(target-last)*u*u*(3-2*u);drawMotion(value);
    if(u<1)raf=requestAnimationFrame(tick);
  }
  tick(started)
}
all('[data-mode]').forEach(b=>b.onclick=()=>spacing(b));
drawMotion(1);

// Each gallery clip can run on its own or alongside the other two.
const demos = all('.task video');
const galleryToggle = pick('#galleryToggle');
galleryToggle.hidden = false;
function galleryState() {
  galleryToggle.textContent = demos.every(v => !v.paused) ? 'Pause all three' : 'Play all three';
}
all('video').forEach(video => video.addEventListener('play', () => {
  for (const other of all('video')) {
    if (video === other || (demos.includes(video) && demos.includes(other))) continue;
    other.pause();
  }
}));
demos.forEach(video => {
  video.addEventListener('play', galleryState);
  video.addEventListener('pause', galleryState);
});
galleryToggle.onclick = () => {
  const pause = demos.every(v => !v.paused);
  for (const v of demos) {
    if (pause) v.pause();
    else v.play().catch(() => { v.controls = true; galleryState(); });
  }
};

const trialCounts = {
  single: [[12, 18, 36], [17, 43, 72], [5, 16, 36]],
  multi: [[0, 6, 12], [4, 7, 12], [1, 6, 12]]
};
const singleNote = pick('#setupNote').textContent;
function selectButton(selector, selected) {
  all(selector).forEach(button => button.setAttribute('aria-pressed', button === selected));
}
all('[data-setup]').forEach(button => button.onclick = () => {
  const setup = button.dataset.setup;
  selectButton('[data-setup]', button);
  all('.task').forEach(task => {
    const counts = trialCounts[setup][task.dataset.task];
    task.querySelectorAll('.barrow').forEach((row, i) => {
      row.querySelector('b').textContent = counts[i] + '/' + counts[2];
      row.querySelector('i i').style.width = (100 * counts[i] / counts[2]) + '%';
    });
  });
  pick('#setupNote').textContent = setup === 'multi'
    ? 'One policy per method trained on all three tasks. Each bar shows full successes in 12 trials per task.'
    : singleNote;
});

// Keep the physical paths fixed while changing how we index the recordings.
const slider = pick('#elapsed');
let clock = 'time';
const project = (row, offset) => [98 + 9 * row[offset], 204 - 9 * row[offset + 1]];
for (const [id, offset] of [['#pathA', 0], ['#pathB', 4]]) {
  const points = reaches.time.map(row => project(row, offset).map(n => n.toFixed(2)).join(','));
  pick(id).setAttribute('d', 'M' + points.join('L'));
}
function updateSample() {
  const n = Number(slider.value);
  const row = reaches[clock][n];
  for (const [i, name] of ['a', 'b'].entries()) {
    const [x,y] = project(row, i * 4);
    pick('#' + name + 'Dot').setAttribute('cx', x);
    pick('#' + name + 'Dot').setAttribute('cy', y);
    pick('#gap').setAttribute('x' + (i + 1), x);
    pick('#gap').setAttribute('y' + (i + 1), y);
    pick('#' + name + 'Travel').textContent = row[i * 4 + 2].toFixed(1) + ' cm';
    pick('#' + name + 'Time').textContent = row[i * 4 + 3].toFixed(2) + ' s';
  }
  const gap = row[8].toFixed(1) + ' cm';
  pick('#gapOut').textContent = gap;
  pick('#readout').textContent = n + '%';
  const label = clock === 'time' ? 'Elapsed time' : 'Distance traveled';
  pick('#axis').textContent = label;
  slider.setAttribute('aria-valuetext', n + '% of ' + label.toLowerCase() + ', wrist separation ' + gap);
  selectButton('[data-pct]', pick('[data-pct="' + n + '"]'));
}
all('[data-pct]').forEach(button => button.onclick = () => {
  slider.value = button.dataset.pct;
  updateSample();
});
all('[data-clock]').forEach(button => button.onclick = () => {
  selectButton('[data-clock]', button);
  clock = button.dataset.clock;
  updateSample();
});
slider.oninput = updateSample;
updateSample();

const comparisons={
  coverage:{
    description:'A demonstration frame counts as covered if the robot brings both wrists within 2 cm of their demonstrated positions at the same time. Higher coverage is better.',
    values:[['13.0%','15.6%'],['40.5%','45.7%']],
    detail:'Both policies covered about 18% of the pooled stationery demonstrations. This comparison used 25 trials per policy with different mixes of narrow and wide training speeds.'
  },
  energy:{
    description:'Energy distance measures how well the distribution of wrist positions matches the demonstrations, including how often the robot visits each position. Lower is better.',
    values:[['16.62 mm','11.05 mm'],['22.92 mm','14.04 mm']],
    detail:'On pooled stationery trials, ACT-style chunking had the lower energy distance, 7.45 mm versus 9.03 mm for ARC. The two groups had different mixes of training speeds.'
  }
};
function metric(button){
  const mode=button.dataset.metric, desc=comparisons[mode];
  all('[data-metric]').forEach(b=>b.setAttribute('aria-pressed',b===button));
  pick('#definition').textContent=desc.description;
  pick('#detail').textContent='Maps show local differences by wrist position across 36 rollouts per policy on each task. '+desc.detail;
  all('.figures>div').forEach((fig,i)=>{
    const key=i?'towels':'earbuds';
    fig.querySelector('img').src='assets/'+key+'-'+mode+'.svg';
    fig.querySelector('.readings').innerHTML='<span>ACT-style <b>'+desc.values[i][0]+'</b></span><span>ARC <b>'+desc.values[i][1]+'</b></span>';
  })
}
all('[data-metric]').forEach(button=>button.onclick=()=>metric(button));
metric(pick('[data-metric=coverage]'));

const menu = pick('.menu');
const nav = pick('.nav');
menu.hidden = false;
function menuState(open) {
  menu.setAttribute('aria-expanded', open);
  nav.classList.toggle('expanded', open);
}
menu.onclick = () => menuState(!nav.classList.contains('expanded'));
document.addEventListener('click', event => {
  if (!menu.contains(event.target)) menuState(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && nav.classList.contains('expanded')) {
    menuState(false);
    menu.focus();
  }
});
nav.addEventListener('focusout', event => {
  if (!nav.contains(event.relatedTarget)) menuState(false);
});
const links = all('.links a');
const sections = links.map(link => pick(link.hash));
let navTick = 0;
function markSection() {
  navTick = 0;
  const index = sections.reduce((result, section, i) =>
    section.getBoundingClientRect().top <= 100 ? i : result, -1);
  links.forEach((link, i) => {
    if (i === index) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
}
function refreshNav() {
  if (!navTick) navTick = requestAnimationFrame(markSection);
}
addEventListener('scroll', refreshNav, { passive: true });
addEventListener('resize', refreshNav);
markSection();
