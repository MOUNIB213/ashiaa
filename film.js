// الفيلم: نسخة من الصفحة الحقيقية تُرى بالأشعة. عظام الحروف في مكانها بالضبط، ومعها كود كل عنصر ومقاسه.
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

/** وسم العنصر كما هو في الصفحة الآن، بلا محتواه. */
export function openingTag(node) {
  const text = node.cloneNode(false).outerHTML.replace(/<\/[\w-]+>$/, '');
  return text.replace(/\s(?:data-[\w-]+|decoding|loading|aria-hidden|tabindex|style)(?:="[^"]*")?/g, '');
}

/** قواعد CSS التي تُطبَّق فعلاً على العنصر، من ملف الأنماط الذي حمّله المتصفح. */
export function rulesFor(node, sheets = document.styleSheets) {
  const found = [];
  const walk = (rules) => {
    for (const r of rules) {
      if (r.selectorText) { try { if (r.selectorText !== '*' && node.matches(r.selectorText)) found.push(r.cssText); } catch { /* محدّد لا يعرفه هذا المتصفح */ } } else if (r.media && matchMedia(r.media.mediaText).matches) walk(r.cssRules);
    }
  };
  for (const s of sheets) { try { walk(s.cssRules); } catch { /* ملف من موقع آخر */ } }
  return found.map((t) => t.replace(/\{ /, '{\n  ').replace(/; (?=\S)/g, ';\n  ').replace(/\s*\}$/, '\n}')).join('\n');
}

export function createFilm(host) {
  // ظل مغلق: لا يراه قارئ الشاشة ولا البحث في الصفحة، ولا يتكرر المحتوى عندهما
  const shade = host.attachShadow({ mode: 'closed' }), page = el('div', 'page');
  for (const href of ['style.css', 'film.css']) shade.append(Object.assign(el('link'), { rel: 'stylesheet', href }));
  shade.append(page);
  return {
    /** source(section) يعيد الكود الذي يُكتب خلف القسم. */
    build(main, source) {
      const box = main.getBoundingClientRect(), copy = main.cloneNode(true), marks = el('div', 'marks');
      copy.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
      copy.querySelectorAll('img').forEach((n) => { n.loading = 'eager'; });
      const place = (n, r) => { Object.assign(n.style, { left: `${r.left - box.left}px`, top: `${r.top - box.top}px`, width: `${r.width}px`, height: `${r.height}px` }); return n; };
      for (const s of main.querySelectorAll('[data-plate]')) marks.append(place(el('pre', 'code', source(s)), s.getBoundingClientRect()));
      for (const n of main.querySelectorAll('section, article, li, h1, h2, h3, p, a, img')) {
        const r = n.getBoundingClientRect(); if (r.width < 8 || r.height < 8) continue;
        const wide = /^(SECTION|ARTICLE|LI)$/.test(n.tagName), b = place(el('div', `box ${wide ? 'outer' : ''}`), r);
        const tag = el('b', '', openingTag(n)); tag.style.maxWidth = `${Math.max(r.width, 90)}px`; b.append(tag);
        if (wide || n.tagName === 'IMG') b.append(el('i', '', `${Math.round(r.width)}×${Math.round(r.height)}`));
        marks.append(b);
      }
      Object.assign(page.style, { left: `${box.left}px`, width: `${box.width}px` });
      page.replaceChildren(copy, marks);
    },
    /** top موضع الفيلم في الصفحة، وbeam وعدسة x y r بإحداثيات الصفحة. */
    expose({ top, w, h, beam, x, y, r }) {
      const b = Math.min(h, Math.max(0, beam - top)), cy = y - top; let d = '';
      if (b < h) d += `M0 ${b.toFixed(1)}H${w}V${h}H0Z`;
      if (r > 1) d += `M${(x - r).toFixed(1)} ${cy.toFixed(1)}a${r.toFixed(1)} ${r.toFixed(1)} 0 1 1 ${(2 * r).toFixed(1)} 0a${r.toFixed(1)} ${r.toFixed(1)} 0 1 1 ${(-2 * r).toFixed(1)} 0Z`;
      host.style.visibility = d ? 'visible' : 'hidden';
      if (d) host.style.clipPath = `path("${d}")`;
      host.style.height = `${h}px`; host.style.transform = `translate3d(0,${top}px,0)`; page.style.transform = `translate3d(0,${-top}px,0)`;
    },
  };
}
