import { $, root, clamp, mix, plain, el, t, say, visible, number, image, links, contacts, start, loop, onResize, pointer, view, wake, site } from './shell.js';
import { contactUrl } from './model.js';
import { createFilm, rulesFor, openingTag } from './film.js';
import { createRays } from './rays.js';

const text = {
  ar: { calm: 'أوقف الحركة', rise: 'إلى الأعلى', drag: 'اسحب العدسة', ask: 'عندك فكرة؟ راسلني.', hint: 'مرّر الماوس لترى الكود الذي يبني هذه الصفحة.', hintTouch: 'اسحب العدسة لترى الكود الذي يبني هذه الصفحة.' },
  en: { calm: 'Stop motion', rise: 'Back to top', drag: 'Drag the lens', ask: 'Have an idea? Message me.', hint: 'Move the mouse to see the code that builds this page.', hintTouch: 'Drag the lens to see the code that builds this page.' },
};
const PAD = .16, touch = matchMedia('(hover: none)').matches;
let film, rays, main, quality = 1, built = 0, radius = 0, boot = 0, slowBuild = 0, holding = false, held = null, files = {}, under = null;
const lens = { x: 0, y: 0 };

// ---- الأقسام

function draw() {
  const words = t('name').split(' ');
  $('name').replaceChildren(...words.flatMap((w, i) => [i ? ' ' : '', el('span', { data: { ink: '' } }, w)]));
  $('hint').textContent = t(touch ? 'hintTouch' : 'hint');
  $('story').textContent = say(site.content.about);
  $('services').replaceChildren(...site.content.services.map((s) => el('li', { className: 'row' }, el('h3', {}, say(s.name)), el('p', {}, say(s.text)))));
  const list = visible();
  $('projects').replaceChildren(...list.map((p, i) => {
    const pic = p.images[0], ratio = pic ? pic.w / pic.h : 1.6;
    return el('article', { className: `project${i % 2 ? ' flip' : ''}${ratio < 1 ? ' tall' : ''}`, id: `p-${p.id}`, data: { plate: 'project', id: p.id } },
      el('h3', { className: 'big' }, plain(say(p.title))),
      pic && el('a', { className: 'shot', href: `#project=${p.id}`, tabIndex: -1, ariaHidden: true }, image(pic, { alt: '', style: `aspect-ratio:${clamp(ratio, .5, 2)}` })),
      el('div', { className: 'about-it' }, el('p', {}, say(p.summary)),
        p.tags.length > 0 && el('p', { className: 'kit' }, p.tags.map((x) => el('bdi', {}, x))), links(p)));
  }));
  if (!list.length && $('problem').hidden) $('projects').append(el('p', { className: 'none' }, t('empty')));
  $('ways').replaceChildren(...contacts('row way'));
  requestAnimationFrame(develop);
}

// ---- الكود الذي يُكتب خلف كل قسم: من ملفات الموقع نفسها

function source(section) {
  const kind = section.dataset.plate, { html = '', css = '' } = files, rules = (...sel) => sel.map((s) => section.querySelector(s)).filter(Boolean).map((n) => rulesFor(n)).join('\n');
  const json = (value) => JSON.stringify(value, (k, v) => (k === 'url' || k === 'blob' ? undefined : v), 2);
  if (kind === 'hero') return `${html}\n${rules('h1', '.lead', '.btn')}\n${css}`;
  if (kind === 'about') return `"about": ${json(site.content.about)}\n\n${rules('.story')}\n${rulesFor(section)}\n${css}`;
  if (kind === 'services') return `"services": ${json(site.content.services)}\n\n${rules('.row', 'h3', 'p')}`;
  if (kind === 'work') return `${draw}`;
  if (kind === 'project') return `${json(site.content.projects.find((p) => p.id === section.dataset.id))}\n\n${rulesFor(section)}\n${rules('.shot', 'h3', '.about-it')}\n\n${image}\n\n${links}\n\n${develop}\n\n${frame}`;
  return `${contactUrl}\n\n"contact": ${json(site.content.contact)}\n\n${rules('.way', 'h2')}\n${contacts}`;
}

function develop() { film.build(main, source); wake(); }

function size() {
  const h = Math.ceil(view.h * (1 + PAD * 2)), dpr = Math.min(devicePixelRatio, 1.5) * quality;
  rays?.resize(root.clientWidth, h, dpr);
}

// ---- كل إطار

let frames = 0, slow = 0;
function frame({ dt, raw, time, y }) {
  if (rays?.lost) { rays = null; root.classList.remove('gl'); }
  if (rays && frames < 60 && !site.calm) { frames++; if (raw > .03) slow++; if (frames === 60 && slow > 30 && quality > .5) { quality *= .7; frames = slow = 0; size(); } }
  const h = view.h, w = root.clientWidth, full = Math.ceil(h * (1 + PAD * 2)), top = Math.min(y - Math.round(h * PAD), document.body.offsetHeight - full);

  // البناء: خط المسح يلحق أسفل الشاشة، ويتأخر حين يسرع السكرول، ثم يكمل ما بقي
  boot = Math.min(1, boot + raw / 1.6);
  if (site.calm) built = 1e7;
  else {
    const goal = y + h + 60, pace = slowBuild > 0 ? h * .34 : h * (boot < 1 ? .72 : .95) + Math.max(0, goal - built) * .9;
    slowBuild -= raw; built = Math.min(Math.max(built, slowBuild > 0 ? 0 : y + h * .3 * Math.min(1, y / h)) + pace * dt, goal + h * .4, y + h * 1.7);
    if (built > goal) built = goal;
  }

  // العدسة: تتبع الماوس، وتصغر فوق الأزرار حتى تبقى واضحة، وتتجول وحدها قبل أول حركة
  const spot = held || (pointer.live && !touch ? pointer : null), name = spot ? null : $('name').getBoundingClientRect(), wander = site.calm ? 0 : time;
  let tx, ty, want;
  const base = clamp(Math.min(w, h) * .23, 92, 210);
  if (spot) { tx = spot.x; ty = (held ? spot.y - radius : spot.y) + y; under = document.elementFromPoint(clamp(spot.x, 0, w - 1), clamp(spot.y, 0, h - 1)); want = held ? base : !main.contains(under) ? 0 : under.closest('a:not(.shot), button') ? 46 : holding ? base * 2.1 : base; } else {
    tx = name.left + name.width * (.5 + .36 * Math.sin(wander * .5 + 2.2)); ty = name.top + y + name.height * (.52 + .2 * Math.sin(wander * .83)); want = base * (touch ? .8 : .9);
    under = $('name');
    // على الهاتف تنتظر العدسة على حافة الشاشة بعد أن يبتعد الاسم
    if (touch && y > name.bottom + y - h * .22) { tx = site.lang === 'ar' ? w * .07 : w * .93; ty = y + h * .34; want = base * .62; under = null; }
  }
  if (touch && !held && lens.set) { tx = lens.grip; ty = lens.handle - radius + y; }
  const k = site.calm || spot || Math.abs(ty - (lens.y || ty)) > h ? 1 : 1 - Math.exp(-6 * raw);
  lens.x = mix(lens.x || tx, tx, k); lens.y = mix(lens.y || ty, ty, k);
  radius += (want * Math.min(1, boot * 1.4) - radius) * (1 - Math.exp(-11 * (raw || 1)));
  if (Math.abs(want - radius) > .5) wake();

  const shape = { top, w, h: full, beam: built, x: lens.x, y: lens.y, r: radius };
  film.expose(shape);
  rays?.draw({ ...shape, time, turn: y * .00055 + time * .012, speed: clamp(Math.abs(view.speed) / 2600), boot: site.calm ? 0 : 1, core: [mix(w * .5, pointer.x, .55), y + mix(h * .5, pointer.y, .55)] });
  if (!rays) { const ring = $('ring'); ring.style.transform = `translate3d(${lens.x - radius}px,${lens.y - radius}px,0)`; ring.style.width = ring.style.height = `${radius * 2}px`; }
  if (touch) $('knob').style.transform = `translate3d(${lens.x}px,${lens.y - y + radius}px,0)`;
  label(w);
}

/** وسم العنصر الذي تحت العدسة ومقاسه، كما هما في الصفحة الآن. */
function label(w) {
  const tag = $('tag'), show = radius > 80 && under && main.contains(under) && under !== main;
  tag.hidden = !show; if (!show) return;
  const r = under.getBoundingClientRect(), text = `${openingTag(under).slice(0, 60)}  ${number(Math.round(r.width))}×${number(Math.round(r.height))}`;
  if (tag.textContent !== text) tag.textContent = text;
  tag.style.transform = `translate3d(${clamp(lens.x, 150, w - 150)}px,${lens.y + radius * .62}px,0) translateX(-50%)`;
}

/** مشروع جديد: يظهر كوده أولاً، ثم يبنيه خط المسح ببطء. */
function added(id) {
  const n = $(`p-${id}`); if (!n) return;
  n.scrollIntoView({ block: 'start', behavior: 'instant' });
  if (site.calm) return;
  built = n.getBoundingClientRect().top + scrollY - 40; slowBuild = 3.4;
}

start({
  text, draw, added, fonts: ['800 60px Alexandria', '400 18px Alexandria', '400 12px Mono'],
  before() {
    main = document.querySelector('main'); film = createFilm($('film')); rays = createRays($('rays')); root.classList.toggle('gl', !!rays); root.classList.toggle('touch', touch); size();
    const knob = $('knob'), move = (e) => { held = { x: clamp(e.clientX, 40, root.clientWidth - 40), y: clamp(e.clientY, 120, view.h - 80) }; lens.set = true; lens.handle = held.y; lens.grip = held.x; wake(); };
    knob.addEventListener('pointerdown', (e) => { knob.setPointerCapture(e.pointerId); move(e); knob.addEventListener('pointermove', move); });
    for (const end of ['pointerup', 'pointercancel']) knob.addEventListener(end, () => { knob.removeEventListener('pointermove', move); held = null; });
    addEventListener('pointerdown', (e) => { holding = !touch && !e.target.closest('a, button, input, textarea, .studio, dialog'); wake(); }, { passive: true });
    addEventListener('pointerup', () => { holding = false; wake(); }, { passive: true });
    addEventListener('pointermove', wake, { passive: true });
    document.addEventListener('load', (e) => { if (e.target.tagName === 'IMG') wake(); }, true);
  },
  async ready() {
    onResize(() => { size(); develop(); }); loop(frame);
    const read = (f) => fetch(f).then((r) => (r.ok ? r.text() : '')).catch(() => ''); // الملفات نفسها التي حمّلها المتصفح
    const [html, css] = await Promise.all([read('index.html'), read('style.css')]);
    files = { html: html.slice(html.indexOf('<main')), css }; develop();
  },
});
