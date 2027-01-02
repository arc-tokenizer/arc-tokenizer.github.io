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

;(() => {
  const root = document.getElementById('walkthrough');
  const select = s => root.querySelector(s);
  const track = select('.scroll-run');
  const stage = select('.story-stage');
  const clips = select('.clip-mode');
  const canvas = select('.story-frame');
  const context = canvas.getContext('2d', {alpha:false});
  if (!context || !CSS.supports('position', 'sticky')) return;
  const plot = select('.story-plot');
  const steps = [...root.querySelectorAll('[data-step]')];
  const chapters = [...root.querySelectorAll('[data-start]')];
  const hint = select('.scroll-hint');
  const count = select('.step-count');
  const previous = select('.back-step'), next = select('.next-step');
  const view = select('.watch-clips'), start = select('.start-scroll');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const mounts = [
    {name:'fold', start:0, end:400, poster:'folds-v5-clear-grid',
      map:[[0,0],[78,34],[100,48],[144,74],[173,80],[204,93],[228,101],[248,112],[280,144],[294,152],[338,180],[382,203],[400,219]]},
    {name:'reach', start:400, end:640, poster:'waypoints-v5-timed',
      map:[[400,0],[437,12],[466,20],[495,31],[535,53],[565,60],[617,76],[640,89]]},
    {name:'arms', start:640, end:1000, poster:'streams-v5-photos',
      map:[[640,0],[684,17],[739,37],[782,55],[820,66],[864,81],[888,86],[930,105],[935,107],[995,118],[1000,119]]}
  ];
  function position(scene, progress) {
    const i=scene.map.findIndex(([key])=>key>progress);
    if(i<0)return scene.map.at(-1)[1];
    const [a,first]=scene.map[i-1], [b,last]=scene.map[i];
    return between(first,last,(progress-a)/(b-a));
  }

  // Chart coordinates and labels follow the source time of the tracked demonstrations.
  const corner = [0.0, 0.1939, 0.4066, 0.6385, 0.8879, 1.1547, 1.4377, 1.7362, 2.0493, 2.3758, 2.7147, 3.0654, 3.4263, 3.7969, 4.1755, 4.5619, 4.9664, 5.3989, 5.8584, 6.3433, 6.852, 7.383, 7.9352, 8.5065, 9.096, 9.7022, 10.3239, 10.9596, 11.6077, 12.2678, 12.9378, 13.6297, 14.3539, 15.1088, 15.893, 16.7053, 17.5434, 18.4063, 19.2923, 20.1999, 21.1277, 22.0739, 23.0369, 24.0156, 25.0078, 26.0126, 27.047, 28.1263, 29.2452, 30.3996, 31.5844, 32.795, 34.0266, 35.2743, 36.5337, 37.7998, 39.0679, 40.3332, 41.5912, 42.8368, 44.0655, 45.2974, 46.5527, 47.8262, 49.1126, 50.4064, 51.703, 52.9964, 54.2819, 55.5536, 56.8063, 58.035, 59.234, 60.3983, 61.5221, 62.6007, 63.6441, 64.6669, 65.6703, 66.654, 67.6193, 68.5667, 69.4967, 70.4097, 71.307, 72.1885, 73.0549, 73.9074, 74.7459, 75.5719, 76.385, 77.1889, 77.9852, 78.7727, 79.5505, 80.3177, 81.0735, 81.8162, 82.5457, 83.2608, 83.9602, 84.6431, 85.3083, 85.9554, 86.583, 87.1903, 87.7833, 88.369, 88.9466, 89.5151, 90.0738, 90.6212, 91.1565, 91.6786, 92.1863, 92.6783, 93.1533, 93.6107, 94.0491, 94.468, 94.8667, 95.2516, 95.6302, 96.0022, 96.3686, 96.7291, 97.0837, 97.4326, 97.7756, 98.1128, 98.4437, 98.7682, 99.0865, 99.398, 99.7027, 100.0];
  const reach = [0.0, 0.00581, 0.01335, 0.02288, 0.03456, 0.04845, 0.06447, 0.08246, 0.10216, 0.12329, 0.14551, 0.16852, 0.19197, 0.21561, 0.2392, 0.2626, 0.28573, 0.30859, 0.33121, 0.35365, 0.376, 0.39835, 0.42078, 0.44333, 0.46597, 0.48861, 0.51112, 0.53329, 0.55493, 0.57579, 0.59567, 0.61438, 0.63178, 0.64775, 0.66224, 0.67521, 0.68668, 0.69672, 0.70551, 0.71329, 0.72038, 0.72712, 0.73379, 0.74063, 0.74777, 0.75531, 0.76325, 0.77155, 0.78014, 0.78895, 0.7979, 0.80697, 0.8162, 0.82564, 0.8354, 0.84554, 0.85612, 0.86709, 0.87835, 0.88968, 0.90084, 0.91159, 0.92171, 0.93107, 0.93961, 0.94732, 0.95428, 0.96057, 0.96628, 0.97148, 0.97624, 0.98057, 0.9845, 0.988, 0.99108, 0.99372, 0.99592, 0.99766, 0.99893, 0.99972, 1.0];
  const green = '#0B6E4F', pink = '#BE2B60', orange = '#D94700', blue = '#203BEE';
  const pale = '#DDDDE2', ink = '#3F3F46';
  const ramp = (n, start, end) => Math.min(1, Math.max(0, (n - start)/(end - start)));
  const between = (a,b,t) => a + (b-a)*t;
  function sample(seq, x) {
    const i = Math.floor(x);
    return between(seq[i],seq[i+1] ?? seq[i],x-i);
  }
  function text(x,y,value,color=ink,align='start',weight=500) {
    return '<text x="'+x+'" y="'+y+'" fill="'+color+'" text-anchor="'+align+'" font-weight="'+weight+'">'+value+'</text>';
  }
  function stroke(x,y,X,Y,color=pale,w=3) {
    return '<line x1="'+x+'" y1="'+y+'" x2="'+X+'" y2="'+Y+'" stroke="'+color+'" stroke-width="'+w+'" stroke-linecap="round"/>';
  }
  function dot(x,y,color,r=5) {
    return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+color+'" stroke="white" stroke-width="1.5"/>';
  }
  function foldPlot(f) {
    const ticks = f < 130 ? 135*ramp(f,8,98) : 60*ramp(f,146,218) + 75*ramp(f,336,426);
    function delayed(t) {
      const s=ramp(t,60,130);
      return t<=60 ? t+.9*t*(1-t/135) : t+(1-s)*(1-s)*(30+67*s);
    }
    let svg = text(2,15,'Towel corner · path covered')+text(348,15,(ticks/150).toFixed(2)+' s',ink,'end',600);
    [orange,blue].forEach((color,k)=>{
      const y=47+34*k;
      const at = t => sample(corner,k?delayed(t):t);
      const value=at(ticks);
      const x=val=>63+2.26*val;
      svg+=text(2,y+4,k?'Right':'Left')+stroke(x(0),y,x(100),y)+stroke(x(0),y,x(value),y,color,4);
      for (let tick=0;tick<=ticks;tick+=15) svg+=dot(x(at(tick)),y,color,3.7);
      svg+=dot(x(value),y,color,6)+text(348,y+4,Math.round(value)+'%',color,'end',600);
    });
    return svg;
  }
  function montagePlot(f) {
    const t=.4*ramp(f,466,538);
    let svg=text(2,16,'Eight clips on the same clock')+text(348,16,t.toFixed(2)+' s',ink,'end',600);
    svg+=stroke(17,51,333,51)+stroke(17,51,17+790*t,51,ink);
    for(let i=0;i<=4;i++){
      const x=17+79*i,active=i<=10*t;
      svg+=dot(x,51,active?ink:pale,5.5)+text(x,82,(i/10).toFixed(1),active?ink:'#77777D','middle');
    }
    return svg;
  }
  function reachPlot(f) {
    const p=ramp(f,5,158);
    const length=sample(reach,80*p);
    const stamps=[0,.24100751,.42507951,.73835414,4/3];
    const x=u=>22+306*u;
    let svg=stroke(22,28,328,28)+stroke(22,75,328,75);
    for(let i=0;i<5;i++){
      const a=x(i/4),b=x(stamps[i]*.75);
      svg+=stroke(a,28,b,75,i/4<=length?'#9A9AA3':pale,1.2);
    }
    svg+=stroke(x(0),28,x(length),28,green,4)+stroke(x(0),75,x(p),75,pink,4);
    for(let i=0;i<5;i++){
      const a=x(i/4),b=x(stamps[i]*.75),active=i/4<=length;
      svg+=dot(a,28,active?green:pale)+text(a,14,i*25+'%',active?green:ink,'middle');
      svg+=dot(b,75,active?pink:pale)+text(b,99,stamps[i].toFixed(2)+'s',active?pink:ink,'middle');
    }
    return svg+dot(x(length),28,green,6)+dot(x(p),75,pink,6);
  }
  function carryPlot(f) {
    const count=[0,48,110,158].filter(n=>n<=f).length;
    const amount=ramp(f,28,48)+ramp(f,74,110)+ramp(f,136,158);
    let svg=text(2,15,'Waypoints')+text(348,15,'Position + rotation + grip',green,'end');
    svg+=stroke(16,54,334,54)+stroke(16,54,16+106*amount,54,green,4);
    for(let i=0;i<4;i++){
      const x=16+106*i;
      svg+=dot(x,54,i<count?green:pale,i===count-1?8:5)+text(x,85,i+1,i<count?green:ink,'middle',600);
    }
    return svg;
  }
  function armPlot(f) {
    const replay=f>=320;
    const time=replay?ramp(f,320,353):.44*ramp(f,204,240.96)+.56*ramp(f,258.96,306);
    const x=t=>61+244*t;
    let svg=text(2,15,replay?'Rollout · 30 Hz':'Waypoint reached')+text(348,15,time.toFixed(2)+' s',ink,'end',600);
    if(replay)svg+=stroke(x(time),29,x(time),96,ink,1.4);
    [[0,.2023,.3096,.4326,1],[0,.422,.7829,.8789,1]].forEach((times,k)=>{
      const y=46+k*35, color=k?blue:green;
      svg+=text(2,y+4,k?'Right':'Left')+stroke(x(0),y,x(1),y)+stroke(x(0),y,x(time),y,color,4);
      for(const t of times)svg+=dot(x(t),y,replay||time>=t?color:pale,5.8);
      svg+=dot(x(time),y,color,5)+text(348,y+4,times.filter(t=>t<=time).length,color,'end',600);
    });
    return svg;
  }
  function drawPlot(clip,frame) {
    const f=3*frame;
    if(clip==='fold')return f<456?foldPlot(f):montagePlot(f);
    if(clip==='reach')return reachPlot(f);
    return f<198?carryPlot(f):armPlot(f);
  }

  // Only the current sheet and its neighbors need to stay decoded.
  const sheets = mounts.flatMap(scene => Array.from(
    {length:Math.ceil((scene.map.at(-1)[1]+1)/12)},
    (_,i)=>scene.name+'-'+String(i).padStart(2,'0')
  ));
  const cache = new Map();
  let failed = false, near = false, tick = 0, lastKey = '', active = -1, lastChapter = -1;
  let offset = 0, travel = 0, progress = 0, activeSheet = -1;
  let automatic = !still.matches && !navigator.connection?.saveData;
  function schedule() {
    if (!tick) tick=requestAnimationFrame(render);
  }
  function fetchSheet(index) {
    if (!sheets[index] || cache.has(index)) return;
    const image=new Image();
    const item={image, ready:false};
    cache.set(index,item);
    image.decoding='async';
    image.fetchPriority=index===activeSheet?'high':'low';
    image.src='assets/frames/'+sheets[index]+'.webp';
    image.decode().then(()=>{
      if (cache.get(index)!==item) return;
      item.ready=true;
      if (index===activeSheet) schedule();
    }).catch(()=>{
      if (cache.get(index)!==item) return;
      item.error=true;
      if (index===activeSheet) schedule();
    });
  }
  function prepare(index) {
    const direction=index>=activeSheet?1:-1;
    activeSheet=index;
    for (const key of cache.keys()) if (Math.abs(key-index)>1) cache.delete(key);
    fetchSheet(index);
    fetchSheet(index+direction);
    fetchSheet(index-direction);
  }
  function paint(scene, frame) {
    const key=scene.name+'-'+String(Math.floor(frame/12)).padStart(2,'0');
    const sheet=sheets.indexOf(key);
    if (activeSheet!==sheet) prepare(sheet);
    const item=cache.get(sheet);
    if (item?.error) {
      failed=true;
      mode(false,true);
      return;
    }
    if (!item?.ready) {
      if (canvas.dataset.scene!==scene.name) {
        lastKey='';
        canvas.style.opacity='0';
        plot.style.visibility='hidden';
        canvas.parentElement.style.backgroundImage='url(assets/'+scene.poster+'.jpg)';
      }
      return;
    }
    const cell=frame%12;
    context.drawImage(item.image,cell%4*960,Math.floor(cell/4)*540,960,540,0,0,960,540);
    canvas.style.opacity='1';
    plot.style.visibility='visible';
    plot.innerHTML=drawPlot(scene.name,frame);
    canvas.dataset.scene=scene.name;
    canvas.dataset.frame=frame;
    lastKey=scene.name+frame;
  }
  function render() {
    tick=0;
    if(track.hidden || !travel) return;
    const bounds=track.getBoundingClientRect();
    const inRange=bounds.top<innerHeight*1.75 && bounds.bottom>-innerHeight*.75;
    if(!inRange) {
      if(near) { cache.clear(); activeSheet=-1; lastKey=''; }
      near=false;
      return;
    }
    near=true;
    progress=1000*ramp(offset-bounds.top,0,travel);
    const chapter=progress>=640?2:progress>=400?1:0;
    const scene=mounts[chapter];
    const current=steps.reduce((n,s,i)=>progress>=+s.dataset.step?i:n,0);
    if (active!==current) {
      active=current;
      steps.forEach((el,i)=>{
        el.toggleAttribute('data-current',i===active);
        el.setAttribute('aria-hidden',String(i!==active));
      });
      count.textContent=String(active+1).padStart(2,'0')+' / 09';
      previous.disabled=active===0;
      next.setAttribute('aria-label',active===steps.length-1?'Continue to the path comparison':'Next step');
    }
    if (hint.hasAttribute('data-end')!==(progress>996)) {
      hint.toggleAttribute('data-end',progress>996);
      hint.innerHTML=progress>996?'Continue below <span aria-hidden="true">↓</span>':'<span aria-hidden="true">↓</span> Scroll to animate';
    }
    if(lastChapter!==chapter) {
      lastChapter=chapter;
      chapters.forEach((el,i)=>{
        if(i===chapter) el.setAttribute('aria-current','step');
        else el.removeAttribute('aria-current');
      });
      canvas.setAttribute('aria-label',clips.querySelectorAll('video')[chapter].getAttribute('aria-label'));
    }
    chapters.forEach((el,i)=>el.style.setProperty('--part',ramp(progress,mounts[i].start,mounts[i].end)));
    const target=position(scene,progress);
    const frame=Math.round(target);
    if(lastKey!==scene.name+frame)paint(scene,frame);
    if(track.hidden)return;
    const nextAt=+(steps[active+1]?.dataset.step || 1015);
    const enter=active===0?1:ramp(progress,+steps[active].dataset.step,+steps[active].dataset.step+9);
    const exit=ramp(progress,nextAt-9,nextAt);
    const strength=still.matches?1:Math.min(enter,1-exit);
    steps[active].style.opacity=.84+.16*strength;
    steps[active].style.transform='translateY('+(still.matches?0:7*(1-enter-exit))+'px)';
  }
  function jump(to) {
    const y=window.scrollY+track.getBoundingClientRect().top-offset;
    window.scrollTo({top:Math.ceil(y+travel*to/1000),behavior:'instant'});
    schedule();
  }
  function measure() {
    if(track.hidden)return;
    const h=stage.offsetHeight;
    if(h>innerHeight-8) {
      track.hidden=true;
      clips.hidden=false;
      start.hidden=true;
      return;
    }
    offset=Math.max(4,Math.floor((innerHeight-h)*.48));
    root.style.setProperty('--pin',offset+'px');
    travel=track.offsetHeight-h;
    schedule();
  }
  function mode(on, requested=false) {
    const enabled=on && !failed;
    if(enabled) clips.querySelectorAll('video').forEach(v=>v.pause());
    track.hidden=!enabled;
    clips.hidden=enabled;
    start.hidden=failed;
    if(enabled) {
      measure();
      if(requested&&!track.hidden){
        jump(0);
        chapters[0].focus({preventScroll:true});
      }
    } else {
      cache.clear(); activeSheet=-1; lastKey='';
      if(requested){
        const videos=clips.querySelectorAll('.topic');
        const which=videos[Math.max(lastChapter,0)];
        const target=lastChapter>0?which:clips;
        target.scrollIntoView({block:'start',behavior:'instant'});
        if(!failed) start.focus({preventScroll:true});
      }
    }
  }
  chapters.forEach(button=>button.onclick=()=>jump(+button.dataset.start));
  previous.onclick=()=>jump(+steps[Math.max(0,active-1)].dataset.land);
  next.onclick=()=>{
    if(active===steps.length-1)document.getElementById('pair').scrollIntoView({block:'center'});
    else jump(+steps[active+1].dataset.land);
  };
  view.onclick=()=>{automatic=false;mode(false,true)};
  start.onclick=()=>{automatic=true;mode(true,true)};
  let wide=innerWidth;
  function resize() {
    const wasPinned=!track.hidden && progress>0 && progress<1000;
    if (automatic && track.hidden && !failed)mode(true);
    else measure();
    if(wasPinned && wide!==innerWidth && !track.hidden)jump(progress);
    wide=innerWidth;
  }
  function followHash(){
    if(track.hidden)return;
    if(location.hash==='#walkthrough') {jump(0);return;}
    const target=['#method','#distance','#coordination'].indexOf(location.hash);
    if(target!==-1)jump(mounts[target].start);
  }
  mode(automatic);
  window.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('resize',resize);
  window.addEventListener('pageshow',schedule);
  window.addEventListener('hashchange',followHash);
  still.addEventListener('change',()=>{ automatic=!still.matches && !navigator.connection?.saveData; mode(automatic); });
  if('ResizeObserver' in window) {
    const observer=new ResizeObserver(measure);
    observer.observe(stage);
    observer.observe(document.body);
  }
  if(location.hash) requestAnimationFrame(followHash);
})();

;(() => {
  const host = document.querySelector('#pair > div');
  if (!host || host.querySelector('.pair-motion')) return;

  // The same orthographic view as the earbud figure. The drawing uses
  // projected positions. The distances in the labels come from 3D positions.
  const traces = ["151.1,69.1 151.3,69.1 150.9,68.9 150.8,68.8 150.8,68.8 151.1,68.7 151.4,68.7 152.2,68.5 152.9,68.6 154,69.3 155,71.6 156.3,74.1 158.6,75.7 161.5,76.6 164.7,76.5 167.4,76 171.9,76.4 174.6,76.3 176.3,76.2 178.2,75.5 180.7,74.8 183.9,73.7 187.5,72.2 190.8,70.1 198.7,63.3 201.9,58.5 205.1,52.4 207.5,46.7 208.5,42.2 207.2,38.5 205.5,34.7 204.1,31.1 199.9,24.7 196.5,22.3 191.1,20.4 185.3,18.9 180.3,17.8 175.1,17 162.9,17 156.3,17.9 148.8,18.3 142.6,18.6 137.2,19 130.5,20.3 123.7,21.4 117.7,22.7 108,25.5 103.1,27.7 97,30.8 91.4,34.4 86,38.9 80.5,42.5 75.2,46.4 67,54 63.9,58.1 60.5,61.9 57.4,66.3 55.2,70.7 50.6,74.7 45,79.1 39.2,83.2 35.8,86.5 27.4,93.9 25.1,96.7","162.3,69.6 163.6,69.4 165.4,68.7 167.6,68.3 176.3,65.8 181.5,64.1 187.6,61.8 193.6,59.5 198.5,56 203.2,50 207.6,43.7 211.1,38.3 212.1,30.4 211.4,26.6 209.8,22.3 207.9,18.2 204.4,15.3 198.6,13.3 192.4,11.9 178.2,8.8 171.5,8.7 163.4,8.7 155.1,9.2 146.3,9.7 139,10.3 131.7,10.5 124.9,11 117.6,12.8 105,21.3 100,24.1 95.5,26.6 92,28.7 88.8,31.6 85,34.7 81.4,36.5 78.2,38.2 75.3,40.8 69.8,47.2 68.6,49.9 67.1,53.1 65.9,55.8 64.7,58 62.9,59.9 62,61.6 59.5,63.5 56.4,65.5 52.9,67.6 49.8,69.6 47.6,72 41.9,76.6 39.7,79.1 37.6,80.8 35.4,83.4 33.5,86 30.7,88 27.4,90.1 25.5,92.1 25.5,93.7 24.7,95.1 23.2,95.4 20.2,96.3 16.6,96.4 12.5,96.9 10.7,96.9"];
  // Each row follows one reach, sampled at 1% intervals through halfway.
  const byTime = [
    [[151.1,69.1],[151.2,69.1],[151.2,69],[150.9,68.9],[150.9,68.9],[150.8,68.8],[150.8,68.8],[150.9,68.8],[151.2,68.7],[151.3,68.7],[151.6,68.6],[152.1,68.5],[152.5,68.5],[153,68.7],[153.8,69.1],[154.4,70.2],[155,71.7],[155.9,73.3],[157,74.6],[158.4,75.6],[160.2,76.2],[162,76.6],[164,76.5],[165.8,76.3],[167.6,76.1],[170.5,76.3],[172.7,76.4],[174.4,76.3],[175.6,76.3],[176.7,76.1],[177.8,75.7],[179.3,75.2],[180.9,74.7],[183,74],[185.1,73.2],[187.3,72.2],[189.4,71],[192.4,68.7],[197.4,64.4],[200.2,61.1],[202.2,58],[204.2,54.2],[205.9,50.4],[207.4,46.9],[208.1,44],[208.2,41.4],[207.4,39.1],[206.4,36.7],[205.4,34.3],[204.5,32.1],[202.6,28.9]],
    [[162.3,69.6],[163.1,69.5],[164,69.2],[165.2,68.8],[166.5,68.5],[168.8,67.9],[174.2,66.4],[178.3,65.2],[181.5,64.1],[185.4,62.6],[189.2,61.2],[192.9,59.8],[196.1,57.7],[199.2,55.1],[202.1,51.4],[204.9,47.5],[207.7,43.6],[209.9,40.2],[211.4,36.1],[212,31.2],[211.7,28.4],[211.1,25.9],[210.1,23.2],[209,20.6],[207.8,18.1],[205.6,16.3],[202.7,14.7],[199.1,13.5],[195.3,12.5],[190.1,11.4],[181.1,9.5],[175.4,8.8],[171.2,8.7],[166.1,8.7],[160.9,8.9],[155.7,9.1],[150.2,9.5],[145,9.8],[140.4,10.2],[135.9,10.4],[131.3,10.5],[127.1,10.8],[122.7,11.5],[118.1,12.7],[110.5,17.6],[104.1,21.8],[100.9,23.6],[98,25.2],[95.3,26.8],[93.1,28],[91,29.6]]
  ];
  const byDistance = [
    [[151.1,69.1],[153.1,68.8],[154.8,71.3],[156.4,74.2],[159.1,75.9],[162.1,76.6],[165.3,76.4],[168.5,76.1],[171.7,76.4],[174.9,76.3],[178,75.6],[181.1,74.6],[184.1,73.7],[187,72.4],[189.6,70.8],[192.2,68.9],[194.6,66.8],[197,64.8],[199.3,62.5],[201.1,59.7],[202.8,56.7],[204.4,53.6],[205.9,50.5],[207.2,47.3],[208.1,43.9],[207.9,40.5],[206.7,37.3],[205.3,34.1],[204,31],[202.3,28.3],[200.5,25.7],[198.2,23.6],[195.6,22],[192.6,20.9],[189.6,20],[186.7,19.2],[183.7,18.5],[180.8,17.9],[177.8,17.4],[174.8,17],[171.8,17],[168.7,17],[165.6,17],[162.5,17.1],[159.4,17.5],[156.3,17.9],[153.2,18.1],[150,18.2],[146.9,18.4],[143.8,18.5],[140.7,18.7]],
    [[162.3,69.6],[165.5,68.7],[168.7,68],[171.8,67.1],[174.9,66.2],[177.9,65.3],[180.8,64.3],[183.7,63.2],[186.6,62.1],[189.5,61.1],[192.4,60],[195.1,58.4],[197.6,56.6],[199.9,54.2],[201.9,51.6],[203.9,49],[205.8,46.3],[207.7,43.6],[209.4,40.9],[211.2,38.1],[211.6,34.7],[212,31.3],[211.6,27.8],[210.6,24.5],[209.3,21.3],[207.9,18.2],[205.5,16.2],[202.9,14.8],[200.1,13.8],[197.3,13],[194.5,12.4],[191.7,11.7],[188.7,11.1],[185.8,10.5],[182.9,9.8],[180,9.2],[177,8.8],[174,8.7],[171,8.7],[167.9,8.7],[164.9,8.7],[161.8,8.8],[158.7,9],[155.7,9.1],[152.6,9.3],[149.5,9.5],[146.4,9.7],[143.3,10],[140.2,10.2],[137.2,10.3],[134.1,10.4]]
  ];
  const comparison = document.createElement('div');
  comparison.className = 'pair-motion';
  comparison.setAttribute('role', 'img');
  comparison.setAttribute('aria-label', 'Two measured reaches for an earbud. The dots are 18.7 cm apart at half the recording time and 1.8 cm apart at half the path length.');
  host.append(comparison);

  function panel(key, label, points, value) {
    const part = document.createElement('div');
    part.className = 'pair-' + key;
    part.innerHTML = `
      <svg viewBox="0 0 222 103" aria-hidden="true">
        <g stroke="#d0d0d6" stroke-width="2">
          <polyline points="${traces[0]}"/>
          <polyline points="${traces[1]}" stroke-dasharray="2 4"/>
        </g>
        <g stroke="currentColor" stroke-width="2.8">
          <polyline class="pair-stroke"/>
          <polyline class="pair-stroke" stroke-dasharray="2 4"/>
        </g>
        <line stroke="currentColor" stroke-width="1.4" stroke-dasharray="2 3"/>
        <circle r="5.1" fill="currentColor" stroke="white" stroke-width="1.6"/>
        <circle r="4" fill="white" stroke="currentColor" stroke-width="2.3"/>
      </svg>
      <div class="pair-label">
        <span>${label} <span class="pair-fraction"></span></span>
        <span class="pair-gap">${value} cm</span>
      </div>`;
    comparison.append(part);
    const lines = part.querySelectorAll('.pair-stroke');
    const ends = part.querySelectorAll('circle');
    const gap = part.querySelector('line');
    const fraction = part.querySelector('.pair-fraction');
    const distance = part.querySelector('.pair-gap');

    return percent => {
      const index = Math.min(Math.floor(percent), 49);
      const weight = percent - index;
      points.forEach((path, k) => {
        const [x, y] = path[index].map((start, dim) =>
          start + (path[index + 1][dim] - start) * weight);
        lines[k].setAttribute('points', path.slice(0, index + 1).join(' ') + ' ' + x + ',' + y);
        ends[k].setAttribute('cx', x);
        ends[k].setAttribute('cy', y);
        gap.setAttribute('x' + (k + 1), x);
        gap.setAttribute('y' + (k + 1), y);
      });
      fraction.textContent = Math.floor(percent) + '%';
      distance.style.visibility = percent === 50 ? 'visible' : 'hidden';
    };
  }

  const time = panel('time', 'Time', byTime, '18.7');
  const distance = panel('distance', 'Distance', byDistance, '1.8');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let pending = false;
  let last = -1;
  function update() {
    pending = false;
    const y = comparison.getBoundingClientRect().top;
    const progress = motion.matches ? 1 : Math.min(1, Math.max(0, (0.97 - y / window.innerHeight) / 0.45));
    if (last === progress) return;
    last = progress;
    time(progress * 50);
    distance(progress * 50);
  }
  function queue() {
    if (!pending) {
      pending = true;
      requestAnimationFrame(update);
    }
  }
  update();
  window.addEventListener('scroll', queue, {passive: true});
  window.addEventListener('resize', queue);
  window.addEventListener('pageshow', queue);
  motion.addEventListener('change', queue);
  if ('ResizeObserver' in window) new ResizeObserver(queue).observe(document.body);
})();
