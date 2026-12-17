// Living duet. All landmark coordinates refer to the original 1600 x 900 portrait.
// Each canvas uses an immutable copy of the art. The next frame is never sampled
// from a previously warped image. Joints, cheeks and neck contours stay untouched.
(() => {
  'use strict';
  const stage = document.querySelector('#illustration, #stage');
  const frame = stage.querySelector('.duet');
  const dark = stage.id === 'illustration';
  const hero = document.querySelector(dark ? '#hero' : '#top');
  const root = document.documentElement;
  const clamp = (n, low = 0, high = 1) => Math.max(low, Math.min(n, high));
  const ramp = n => clamp(n) ** 2 * (3 - 2 * clamp(n));
  const gate = (x, a, b) => ramp((x - a) / (b - a));
  const oval = (x, y, cx, cy, w, h) => ramp(1 - ((x-cx)/w) ** 2 - ((y-cy)/h) ** 2);
  const mix = (a, b, t) => a + (b - a) * t;
  const damp = (a, b, rate, dt) => mix(a, b, 1 - Math.exp(-rate * dt));
  const { gsap } = StudioEngines;
  const enabled = () => root.dataset.motionMode !== 'off';
  const full = () => CSPlayback.full;
  const current = () => dark ? hero.dataset.guide : hero.dataset.mode;
  const nameOf = el => el?.closest('[data-select], [data-who], button[data-mode]');
  const clampSide = n => clamp(n, -1, 1);
  const cssPercent = n => n.toFixed(3) + '%';
  const signs = {crystal: -1, both: 0, steed: 1};
  const input = { x: 0, y: 0, hover: 0, held: false, drag: 0, wind: 0 };
  const focus = { x: 0, y: 0, depth: 0, hovered: 0, gust: 0, scroll: 0, enter: 0 };
  const names = ['crystal', 'steed'];
  const tracks = names.map((who, i) => ({
    who, node: frame.querySelector('.duet-' + who), origin: i ? 720 : 256,
    start: -20, length: 2.4, lastPose: -20, rig: null, side: i ? 1 : -1
  }));
  let seconds = 0;
  let timer = 0;
  let lastFrame = 0;
  let inView = false;
  let running = false;
  let mode = '';
  let idleSince = 0;
  let phase = 0;
  let touchReset = 0;

  // Packed RGBA fixed point interpolation. Only the sparse hair, eye, ear and
  // expression regions need resampling, even in a browser without WebGL.
  function blend(p, q, f) {
    const g = 256 - f;
    const rb = (p & 0x00ff00ff) * g + (q & 0x00ff00ff) * f;
    const ga = ((p >>> 8) & 0x00ff00ff) * g + ((q >>> 8) & 0x00ff00ff) * f;
    return ((rb >>> 8) & 0x00ff00ff) | (ga & 0xff00ff00);
  }
  function createRig(track) {
    const img = track.node.querySelector('img');
    const canvas = track.node.querySelector('canvas');
    const ctx = canvas.getContext('2d', { alpha: true, willReadFrequently: true });
    if (!ctx || !img.naturalWidth) return;
    const width = img.naturalWidth;
    const height = img.naturalHeight;
    canvas.width = width;
    canvas.height = height;
    ctx.drawImage(img, 0, 0);
    const pixels = ctx.getImageData(0, 0, width, height);
    const source = new Uint32Array(pixels.data.buffer);
    function field(x0, y0, w, h, define, lateral = false) {
      const left = x0 - track.origin;
      const top = y0 + 32;
      const tile = ctx.getImageData(left, top, w, h);
      const dst = new Uint32Array(tile.data.buffer);
      const indices = new Int32Array(w*h);
      const offsets = new Int32Array(w*h);
      const weights = new Float32Array(w*h*4);
      let count = 0;
      for (let y = 1; y < h-1; y++) {
        for (let x = 1; x < w-1; x++) {
          const matrix = define(x+x0, y+y0);
          if (!matrix) continue;
          const taper = Math.min(1, x/7, y/7, (w-1-x)/7, (h-1-y)/7);
          if ((Math.abs(matrix[0])+Math.abs(matrix[1])+Math.abs(matrix[2])+Math.abs(matrix[3])) * taper < .012) continue;
          indices[count] = y*w+x;
          offsets[count] = (y+top)*width + x+left;
          for (let k = 0; k < 4; k++) weights[count*4+k] = matrix[k] * taper;
          count++;
        }
      }
      let a0 = 100;
      let b0 = 100;
      return function paint(a = 0, b = 0) {
        if (Math.abs(a-a0)+Math.abs(b-b0) < .002) return;
        a0 = a;
        b0 = b;
        for (let i = 0; i < count; i++) {
          const k = i*4;
          const dx = -(a * weights[k] + b * weights[k+1]);
          const ix = Math.floor(dx);
          const fx = ((dx-ix)*256) | 0;
          let addr = offsets[i]+ix;
          if (lateral) {
            dst[indices[i]] = blend(source[addr], source[addr+1], fx);
          } else {
            const dy = -(a * weights[k+2] + b * weights[k+3]);
            const iy = Math.floor(dy);
            const fy = ((dy-iy)*256) | 0;
            addr += iy*width;
            const first = blend(source[addr],source[addr+1],fx);
            const other = blend(source[addr+width],source[addr+width+1],fx);
            dst[indices[i]] = blend(first,other,fy);
          }
        }
        ctx.putImageData(tile, left, top);
      };
    }
    const crystal = track.who === 'crystal';
    const eyeMarks = crystal ? [[605,243,13,6.7,.34],[661,259,16,7.3,.22]] : [[1057,146,14,8,.47]];
    const eyes = field(...(crystal ? [580,225,107,50] : [1030,125,53,44]), (x,y) => {
      for (const [cx,cy,rx,ry,angle] of eyeMarks) {
        const along = (x-cx)*Math.cos(angle)+(y-cy)*Math.sin(angle);
        const up = (y-cy)*Math.cos(angle)-(x-cx)*Math.sin(angle);
        const radius = (along/rx)**2+(up/ry)**2;
        if (radius < 1) {
          const amount = ramp((1-radius)*1.55);
          return [3.6*amount,0,0,1.65*amount];
        }
      }
    });
    track.look = eyes;
    if (crystal) {
      // Pin the roots and jacket. Open strands receive a travelling lateral wave.
      const silk = field(276,157,302,600,(x,y) => {
        const rim = 565 - .24*Math.max(0,y-272) - 60*gate(y,475,593);
        if (x > rim+16) return;
        const free = gate(y,170,394) * gate(x,rim+12,rim-90) * gate(y,752,672);
        const amplitude = (7+9*gate(y,380,620))*free;
        const offset = y*.012 - x*.003;
        return [amplitude*Math.cos(offset), amplitude*Math.sin(offset), 0, 0];
      }, true);
      const shine = field(679,299,38,48,(x,y) => {
        const gem = gate(y,305,328)*gate(y,345,331)*gate(Math.abs(x-698),16,6);
        return [4.6*gem,0,0,0];
      }, true);
      const lips = field(580,276,70,55,(x,y) => {
        const u = .947*(x-614)+.322*(y-301);
        const v = .947*(y-301)-.322*(x-614);
        const corner = oval(Math.abs(u),v,15.5,0,13,13);
        const centre = oval(u,v,0,1,22,15);
        const pull = Math.sign(u)*corner*2.8;
        const rise = -3.3*corner;
        const open = centre*(1.7*Math.tanh((v+.2)*.46)+.6);
        return [.947*pull-.322*rise,-.322*open,.322*pull+.947*rise,.947*open];
      });
      track.rig = (t, cue, presence, eyeX, eyeY, gust) => {
        const rush = .52 + .4*presence + .55*Math.abs(gust) + .19*cue;
        silk(Math.sin(t*1.8)*rush + .25*gust, Math.cos(t*1.8)*rush);
        shine(Math.sin(t*2.8)*.35 + eyeX*.34 + gust*.46);
        eyes(eyeX, eyeY);
        const phrase = .49 + .28*Math.sin(t*19.7) + .22*Math.sin(t*11.6 + .9);
        lips(.12 + .5*presence + .37*cue, cue*phrase);
      };
    } else {
      const mane = field(765,15,235,365,(x,y) => {
        const rootLine = 995 - .47*y;
        const free = gate(x,rootLine+50,rootLine-49) * gate(y,373,286);
        const size = free * (8.5 + gate(y,55,250)*6);
        const phase = y*.019 - (x-900)*.005;
        return [size*Math.cos(phase),size*Math.sin(phase),0,0];
      }, true);
      const ears = field(1000,-14,159,130,(x,y) => {
        const near = gate(y,96,8)*gate(x,1001,1035)*gate(x,1100,1077);
        const far = gate(y,101,31)*gate(x,1092,1124)*gate(x,1157,1143);
        return [-15*near, 11*far, -1.7*near, 4.8*far];
      });
      track.rig = (t, cue, presence, eyeX, eyeY, gust) => {
        const power = .55 + .25*presence + .22*cue + .36*Math.abs(gust);
        mane(Math.sin(t*2.25+.4)*power + gust*.41, Math.cos(t*2.25+.4)*power);
        const since = t-track.start;
        const flick = delay => {
          const local = since-delay;
          if (local < 0 || local > .58) return 0;
          return Math.sin(local*Math.PI/.58)**2;
        };
        const listen = t%6.8;
        const idle = listen < .68 ? .54*Math.sin(listen*Math.PI/.68)**2 : 0;
        ears(idle+flick(.03)*.83-eyeX*.29, .25*presence+flick(.22)*.84+eyeX*.22);
        eyes(eyeX, eyeY);
      };
    }
    track.node.classList.add('duet-ready');
  }

  function lightRig(track) {
    const el = track.node;
    track.signal = el.querySelector('.duet-light');
    track.emblem = el.querySelector('.duet-emblem');
    track.dial = el.querySelector('.duet-dial');
    track.trace = el.querySelector('.duet-trace');
    const passes = el.querySelectorAll('.duet-pass');
    // Accessory accents are short, interruptible performances, never a strobe.
    const timeline = gsap.timeline({paused: true, defaults: {ease:'power2.out'}});
    timeline.fromTo(passes, { strokeDashoffset: 1.13, opacity: 0 }, {
      strokeDashoffset: -.14, opacity: .94, stagger: .11, duration: 1.1, ease: 'sine.inOut'
    }).to(passes, { opacity: 0, duration: .66 }, '>-0.17');
    track.performance = timeline;
    const img = el.querySelector('img');
    const prepare = () => {
      if (track.ready) return;
      track.ready = true;
      createRig(track);
      glance();
    };
    if (img.complete && img.naturalWidth) prepare();
    else img.addEventListener('load',prepare,{once:true});
  }
  function perform(who, duration = 2.1) {
    if (!inView || !full() || document.hidden || phase > .8) return;
    const track = tracks.find(item => item.who === who);
    if (!track || seconds - track.start < .34) return;
    track.start = seconds;
    track.length = clamp(duration,1.2,3.7);
    track.performance.restart();
  }
  // Steed leans in first. Crystal answers, then they settle back into the original pose.
  // Only the camera and the expressions move; a greeting never changes the chosen guide.
  function leadAt(t) {
    if (t < 0) return 0;
    const beat = t % 12.4;
    const steed = gate(beat, .17, 1.16) - gate(beat, 2.18, 3.28);
    const crystal = gate(beat, 3.22, 4.32) - gate(beat, 5.82, 7.22);
    return (.55 * steed - .49 * crystal) * (1 - gate(phase, .08, .55));
  }
  function poseTrack(track) {
    const {node, side} = track;
    const crystal = side < 0;
    const lead = clamp(side * focus.depth);
    const other = clamp(-side * focus.depth);
    const hover = clamp(side * focus.hovered) * (1 - Math.abs(focus.depth)*.94);
    const age = seconds - track.start;
    const reply = gate(age,0,.27) * gate(age,track.length,track.length-.57);
    const present = clamp(lead + .8*hover + .32*reply);
    const easingIn = 1 - focus.enter;
    const breeze = Math.sin(seconds*1.43 + side*.97);
    const pair = 1 - Math.abs(focus.depth);
    const answering = reply*pair*(1-hover);
    const depth = (crystal ? .37 : .275)*lead - .145*other + .07*hover +
                  .085*answering + (crystal ? .049 : .004)*pair - .135*easingIn - .11*focus.scroll;
    // Whole-body perspective, anchored at eye level. Never pivot the head at the neck.
    const lean = (crystal ? 1.46 : 1.14)*focus.x + .42*breeze - side*(lead*1.3 + hover*.55) +
                 side * (3*easingIn + 3.6*focus.scroll);
    const overlap = (crystal ? 3.4 : 3.6)*pair;
    const x = focus.x*(crystal ? 2.8 : 2.15) + side*(11*easingIn + 8.5*focus.scroll +
              (crystal ? 10.6 : 4.9)*other - (crystal ? 10.8 : 11.6)*lead - 1.9*hover - answering - overlap);
    const y = focus.y*1.12 + (crystal ? -2.7 : 4.9)*lead + 6.9*other + 5.2*easingIn + side*5.7*focus.scroll;

    const zoom = 1 + depth + breeze*.009;
    node.style.transform = `translate3d(${cssPercent(x)}, ${cssPercent(y)}, 0) rotate(${lean.toFixed(3)}deg) scale(${zoom.toFixed(4)})`;
    node.style.opacity = (1-.32*other).toFixed(3);
    const exposure = .17+.08*Math.sin(seconds*2.5+side) + present*.39 + reply*.36;
    track.signal.style.opacity = clamp(exposure).toFixed(2);
    if (track.dial) track.dial.setAttribute('transform',`rotate(${(seconds*39 + 82*reply).toFixed(1)} 999 292)`);
    if (track.emblem) track.emblem.style.opacity = (.09+reply*.71+present*.2).toFixed(2);
    if (track.trace) {
      const beam = (seconds*.35 + .1*side) % 1;
      track.trace.style.strokeDashoffset = (1-beam*1.4).toFixed(3);
    }
    const listening = (1 - Math.min(1, Math.abs(focus.x))) * pair;
    const eyeX = clampSide(focus.x*1.25 - side*.19 + listening*.47*Math.sin(seconds*1.9));
    const eyeY = clampSide(focus.y*1.36 + listening*.28*Math.cos(seconds*1.45));
    if (track.rig && seconds-track.lastPose >= 1/32) {
      track.lastPose = seconds;
      track.rig(seconds,reply,present,eyeX,eyeY,focus.gust);
    }
  }
  // Reduced motion: only gaze and light respond to deliberate inputs. No camera
  // travel, looping poses or recurring animation frames while the page is idle.
  function glance() {
    if (!running || full()) return;
    const side = input.hover || signs[current()] || 0;
    for (const track of tracks) {
      const lead = track.side === side;
      const x = clampSide(input.x*1.24 - track.side*.18 + side*.36);
      track.look?.(x, clampSide(input.y*1.28));
      track.signal.style.opacity = lead ? '.87' : '.14';
      if (track.emblem) track.emblem.style.opacity = lead ? '.75' : '.1';
    }
  }
  function draw(now) {
    timer = 0;
    if (!running || !full()) return;
    const dt = clamp((now-lastFrame)/1000,0,.067);
    if (dt > .014) {
      lastFrame = now;
      seconds += dt;
      const selected = signs[current()] || 0;
      if (selected || input.hover || input.held) idleSince = seconds + 2.5;
      const desired = selected || input.hover*.42 || leadAt(seconds-idleSince);
      focus.depth = damp(focus.depth, input.held ? input.drag : desired, input.held ? 17 : 5.8, dt);
      focus.hovered = damp(focus.hovered, input.hover, 8.4, dt);
      focus.x = damp(focus.x,input.x,8.9,dt);
      focus.y = damp(focus.y,input.y,8.9,dt);
      focus.gust = damp(focus.gust,input.wind,9,dt);
      input.wind *= Math.exp(-3.1*dt);
      focus.scroll = damp(focus.scroll,phase,9,dt);
      focus.enter = damp(focus.enter,1,3.65,dt);
      for (const track of tracks) poseTrack(track);
      const front = focus.depth > .19 ? 'steed' : 'crystal';
      if (frame.dataset.front !== front) frame.dataset.front = front;
    }
    timer = requestAnimationFrame(draw);
  }
  function synchronize() {
    const play = enabled() && inView && !document.hidden;
    const next = root.dataset.motionMode;
    frame.classList.toggle('duet-live', play);
    if (play === running && next === mode) return;
    running = play;
    const changed = next !== mode;
    mode = next;
    cancelAnimationFrame(timer);
    timer = 0;
    if (!play || !full()) {
      input.hover = 0;
      frame.dataset.front = 'crystal';
      for (const item of tracks) {
        item.performance.pause(0);
        item.start = -20;
        item.node.style.removeProperty('transform');
        item.node.style.removeProperty('opacity');
        item.signal.style.removeProperty('opacity');
        if (item.emblem) item.emblem.style.removeProperty('opacity');
        if (item.dial) item.dial.removeAttribute('transform');
        if (changed && item.rig) {
          const canvas = item.node.querySelector('canvas');
          const ctx = canvas.getContext('2d');
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(item.node.querySelector('img'), 0, 0);
        }
      }
      glance();
      return;
    }
    if (changed || !seconds) {
      idleSince = seconds;
      focus.enter = 0;
      focus.depth = signs[current()] || 0;
    }
    lastFrame = performance.now()-17;
    timer = requestAnimationFrame(draw);
  }
  tracks.forEach(lightRig);
  new IntersectionObserver(entries => {
    inView = entries[0].isIntersecting;
    synchronize();
  }, {rootMargin:'60px'}).observe(stage);
  document.addEventListener('cs-motion-change',synchronize);
  document.addEventListener('visibilitychange',synchronize);
  document.addEventListener('duet-greet', e => perform(e.detail.who,e.detail.duration));
  document.addEventListener('duet-scroll', e => { phase = e.detail; });
  new MutationObserver(() => {
    const name = current();
    glance();
    if (name !== 'both') perform(name);
    else for (const track of tracks) track.start = -20;
  }).observe(hero,{attributes:true,attributeFilter:[dark ? 'data-guide' : 'data-mode']});

  // Hit regions stay fixed, so leaning in response to hover cannot cause a loop.
  const choose = who => {
    const selector = dark ? (who === 'both' ? '#reset-guide' : '.tag-'+who) : `.switch [data-mode="${who}"]`;
    hero.querySelector(selector)?.click();
  };
  function identify(target) {
    const hit = nameOf(target);
    return hit?.dataset.select || hit?.dataset.who || hit?.dataset.mode || 'both';
  }
  let dwell = 0;
  function hoverSubject(who) {
    const sign = signs[who] || 0;
    if (input.hover === sign) return;
    clearTimeout(dwell);
    input.hover = sign;
    glance();
    if (sign && !dark) dwell = setTimeout(() => perform(who,1.6),150);
  }
  hero.addEventListener('pointerover', e => {
    if (e.pointerType !== 'touch' && !input.held) hoverSubject(identify(e.target));
  });
  function centre() {
    hoverSubject('both');
    input.x = 0;
    input.y = 0;
    glance();
  }
  hero.addEventListener('pointerleave', () => { if (!input.held) centre(); });
  hero.addEventListener('focusin', e => {
    if (e.target.matches(':focus-visible')) hoverSubject(identify(e.target));
  });
  hero.addEventListener('focusout', centre);
  document.addEventListener('keydown', e => {
    if (!inView || e.defaultPrevented || e.target.closest('input, textarea, select, [contenteditable], header')) return;
    if (e.key === 'Escape' && current() !== 'both') {
      centre();
      choose('both');
    }
  });
  hero.addEventListener('keydown', e => {
    if (!e.target.closest('.person-tag,.switch button')) return;
    if (!['ArrowLeft','ArrowRight'].includes(e.key)) return;
    const who = e.key === 'ArrowLeft' ? 'crystal' : 'steed';
    e.preventDefault();
    choose(who);
    hero.querySelector(dark ? '.tag-'+who : `.switch button[data-mode="${who}"]`).focus({preventScroll:true});
  });
  function follow(e) {
    if (!running || (e.pointerType === 'touch' && !touch)) return;
    const box = stage.getBoundingClientRect();
    const x = clampSide((e.clientX-box.left)/box.width*2-1);
    const y = clampSide((e.clientY-box.top)/box.height*2-1);
    input.wind = clampSide(input.wind + (x-input.x)*1.95);
    input.x = x;
    input.y = y;
    glance();
  }
  hero.addEventListener('pointermove',follow,{passive:true});
  window.addEventListener('blur',centre);
  let touch = null;
  let suppressClick = false;
  stage.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !e.isPrimary || !enabled() || e.target.closest('.guide-note, .person-tag, .tag-layer')) return;
    clearTimeout(touchReset);
    suppressClick = false;
    touch = { x:e.clientX, y:e.clientY, id:e.pointerId, w:stage.clientWidth, initial:signs[current()] || 0 };
    follow(e);
  },{passive:true});
  stage.addEventListener('pointermove',e => {
    if (!touch || e.pointerId !== touch.id) return;
    const dx = e.clientX - touch.x;
    const dy = e.clientY - touch.y;
    if (!input.held) {
      if (Math.abs(dy)>9 && Math.abs(dy)>Math.abs(dx)) { touch=null; return; }
      if (Math.abs(dx)<9 || Math.abs(dx)<1.3*Math.abs(dy)) return;
      stage.setPointerCapture(e.pointerId);
      stage.classList.add('duet-grab');
      input.held = true;
      hoverSubject('both');
    }
    input.drag = clampSide(touch.initial - dx/(touch.w*.27));
  },{passive:true});
  function finish(e) {
    if (!touch || e.pointerId !== touch.id) return;
    if (input.held) {
      input.held = false;
      suppressClick = true;
      stage.classList.remove('duet-grab');
      if (stage.hasPointerCapture(e.pointerId)) stage.releasePointerCapture(e.pointerId);
      if (e.type === 'pointerup') choose(input.drag < -.36 ? 'crystal' : input.drag > .36 ? 'steed' : 'both');
      setTimeout(() => { suppressClick=false; },390);
    }
    if (e.pointerType === 'touch') touchReset = setTimeout(centre,1400);
    touch = null;
  }
  window.addEventListener('pointerup',finish);
  window.addEventListener('pointercancel',finish);
  stage.addEventListener('lostpointercapture',e => {
    if (e.target === stage) finish(e);
  });
  stage.addEventListener('click',e => {
    if (suppressClick && e.isTrusted && e.detail !== 0) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);
  if (!dark) {
    for (const tag of stage.querySelectorAll('.tag[data-who]')) {
      tag.addEventListener('click',() => choose(tag.dataset.who));
    }
  }
})();
