'use strict';
// Гости через открытую дверь: одно событие на одно открытие, каждое — один раз за игру.
(() => {
  const INDOOR = ['living', 'kitchen', 'bath', 'bedroom'];
  const VISITS = ['prints', 'summons', 'junk']; // дальше будут добавляться ещё (всего 10)
  const PRINTS_PER_ROOM = 5, SYRINGES = 3, BOTTLES = 3, SUMMONS_COST = 5000, SUMMONS_RESERVE = 1000;
  const VISIT_MIN = 2000, VISIT_MAX = 5000;
  // повестка приходит, только когда после неё останется запас: на счёте не меньше 5000 + 1000
  const eligible = id => id !== 'summons' || count >= SUMMONS_COST + SUMMONS_RESERVE;

  const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const ru = () => I18N.lang === 'ru';

  let done = read('visitors-done', []);
  let pending = read('visitors-pending', { prints: [], junk: null });
  let summons = read('summons', null);
  let doorTimer;
  const printsLeft = {};
  let junkItems = [], junkRoom = null;
  const savePending = () => write('visitors-pending', { prints: Object.keys(printsLeft), junk: junkItems.length ? junkRoom : null });

  // Находки с минусом выпадают позже: к их моменту на счёте запас не меньше двойной суммы минуса
  // плюс всё, что уже могли снять предыдущие минусовые находки, плюс 100.
  function spaceFinds() {
    if (typeof findsPlan === 'undefined' || typeof findsGot === 'undefined' || typeof FINDS === 'undefined') return;
    const got = f => findsGot.some(g => g === f[1] || (Array.isArray(g) && g.includes(f[1])));
    const delta = f => { const l = FINDS[f[0]] || []; const x = l.find(y => y[0] === f[1]); return x ? x[1] : 0; };
    const used = new Set([...AWARDS.map(a => a[0]), ...RANKS.map(r => r[0])]);
    const pend = findsPlan.filter(f => !got(f)).sort((a, b) => a[2] - b[2]);
    let cum = 0, changed = false;
    for (const f of pend) {
      const d = delta(f);
      if (d >= 0) continue;
      const need = Math.ceil(cum + 2 * -d + 100);
      if (f[2] < need) {
        let at = need;
        while (used.has(at) || findsPlan.some(g => g !== f && g[2] === at)) at += 3;
        f[2] = at;
        changed = true;
      }
      cum += -d;
    }
    if (changed && typeof saveFinds === 'function') saveFinds();
  }

  const PRINT_SVG = '<svg viewBox="0 0 60 120" aria-hidden="true"><g fill="#3a2a20" fill-opacity=".72"><path d="M30 3C41 16 50 42 46 64C44 75 37 82 30 84C23 82 16 75 14 64C10 42 19 16 30 3Z"/><path d="M19 95h22c2 0 4 2 4 4v13c0 4-3 6-6 6H21c-3 0-6-2-6-6V99c0-2 2-4 4-4Z"/></g></svg>';
  const SYRINGE_SVG = '<svg viewBox="0 0 100 40" aria-hidden="true"><g stroke="#2e2923" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"><rect x="26" y="12" width="44" height="16" rx="3" fill="#e8f1f4"/><rect x="40" y="16" width="20" height="8" fill="#d94a4a" stroke="none"/><path d="M70 20h18M88 12v16" fill="none"/><path d="M26 20H6" fill="none" stroke-width="2"/><path d="M26 15v10" fill="none"/></g></svg>';
  const BOTTLE_SVG = '<svg viewBox="0 0 40 100" aria-hidden="true"><g stroke="#1f3a28" stroke-width="2.5" stroke-linejoin="round"><path d="M16 4h8v8c0 6 10 12 10 26v54c0 3-2 5-5 5H11c-3 0-5-2-5-5V38c0-14 10-20 10-26Z" fill="#4f8a5b" fill-opacity=".85"/><rect x="8" y="52" width="24" height="24" fill="#f1ead2" stroke-width="1.5"/></g></svg>';
  const SUMMONS_SVG = '<svg viewBox="0 0 80 100" aria-hidden="true"><rect x="4" y="4" width="72" height="92" rx="3" fill="#f4efe2" stroke="#2e2923" stroke-width="2.5"/><rect x="4" y="4" width="72" height="20" fill="#b3261e"/><text x="40" y="18" text-anchor="middle" font-family="system-ui,sans-serif" font-weight="800" font-size="10" fill="#fff">ПОВЕСТКА</text><path d="M12 36h56M12 46h56M12 56h40" stroke="#8b857a" stroke-width="2.5" stroke-linecap="round"/><circle cx="52" cy="76" r="13" fill="none" stroke="#b3261e" stroke-width="2.5"/><text x="52" y="79" text-anchor="middle" font-family="system-ui,sans-serif" font-weight="800" font-size="7" fill="#b3261e">ВОЕНКОМАТ</text></svg>';

  const st = document.createElement('style');
  st.textContent = '.vis{position:absolute;transform:translate(-50%,-50%) rotate(var(--a,0rad));padding:0;border:0;background:none;cursor:pointer;touch-action:manipulation;filter:drop-shadow(0 2px 4px rgba(0,0,0,.3));transition:transform .18s ease-out,opacity .22s ease-out}.vis svg{display:block;width:100%;height:100%;pointer-events:none}.vis.taken{pointer-events:none;opacity:0;transform:translate(-50%,-50%) rotate(var(--a,0rad)) scale(1.3)}';
  document.head.append(st);

  function put(room, svg, w, h, z, label, spot) {
    const el = document.createElement('button');
    el.type = 'button'; el.className = 'vis';
    el.setAttribute('aria-label', label);
    el.style.cssText = `left:${spot.x}px;top:${spot.y}px;width:${w}px;height:${h}px;--a:${(+spot.a).toFixed(2)}rad;z-index:${z}`;
    el.innerHTML = svg;
    room.el.append(el);
    return el;
  }
  function bind(el, take) {
    let used = false;
    const go = () => { if (used) return; used = true; take(); };
    el.onpointerdown = e => { if (e.button === 0) go(); };
    el.onclick = e => { if (!e.detail) go(); };
  }
  function vanish(el) {
    el.classList.add('taken');
    rustle();
    setTimeout(() => el.remove(), 260);
  }

  // 1. Отпечатки остроносых мужских туфель во всех комнатах квартиры: пока не убраны, окурки в этой комнате не собираются.
  function spawnPrints(ids = INDOOR) {
    const len = buttLength() * .95;
    for (const id of ids) {
      const room = ROOMS[id], list = [];
      for (let i = 0; i < PRINTS_PER_ROOM; i++) {
        const spot = findSpot(room, len, null, true);
        if (!spot) continue;
        const el = put(room, PRINT_SVG, len * .5, len, 9, ru() ? 'Отпечаток туфли' : 'Shoe print', spot);
        list.push(el);
        bind(el, () => {
          vanish(el);
          const l = printsLeft[id];
          if (!l) return;
          l.splice(l.indexOf(el), 1);
          if (!l.length) { delete printsLeft[id]; savePending(); }
        });
      }
      if (list.length) printsLeft[id] = list;
    }
    savePending();
  }

  // 2. Повестка в военкомат в случайной комнате: лежит до тапа (даже после перезагрузки), тап — минус 5000.
  function mountSummons(s) {
    const room = ROOMS[s.room], len = buttLength();
    const el = put(room, SUMMONS_SVG, len * .8, len, 7, ru() ? 'Повестка в военкомат' : 'Draft notice', s);
    bind(el, () => {
      setCount(count - SUMMONS_COST);
      document.dispatchEvent(new CustomEvent('butt', { detail: { room: s.room, n: -SUMMONS_COST } }));
      popFind(el, `${ru() ? 'Повестка' : 'Draft notice'} -${SUMMONS_COST}`, false);
      bumpStat('summons');
      summons = null;
      write('summons', null);
      vanish(el);
    });
  }
  function spawnSummons() {
    const id = INDOOR[Math.random() * INDOOR.length | 0], spot = findSpot(ROOMS[id], buttLength(), null, true);
    if (!spot) return;
    summons = { room: id, x: spot.x, y: spot.y, a: rnd(-.4, .4) };
    write('summons', summons);
    mountSummons(summons);
  }

  // 3. Шприцы и бутылки в текущей комнате: пока не убраны, окурки в этой комнате не собираются.
  function spawnJunk(id) {
    const room = ROOMS[id], len = buttLength() * .95;
    junkRoom = id;
    const kinds = [...Array(SYRINGES).fill('s'), ...Array(BOTTLES).fill('b')];
    for (const k of kinds) {
      const spot = findSpot(room, len, null, true);
      if (!spot) continue;
      const syr = k === 's';
      const el = put(room, syr ? SYRINGE_SVG : BOTTLE_SVG, syr ? len * 1.1 : len * .45, syr ? len * .45 : len, 9, syr ? (ru() ? 'Шприц' : 'Syringe') : (ru() ? 'Бутылка' : 'Bottle'), spot);
      junkItems.push(el);
      bind(el, () => {
        vanish(el);
        junkItems.splice(junkItems.indexOf(el), 1);
        if (!junkItems.length) savePending();
      });
    }
    savePending();
  }

  const blockedNow = () => !!((printsLeft[current] && printsLeft[current].length) || (junkItems.length && junkRoom === current));
  const stopIfBlocked = e => { if (blockedNow() && e.target.closest && e.target.closest('.butt')) e.stopPropagation(); };
  view.addEventListener('pointerdown', stopIfBlocked, true);
  view.addEventListener('click', stopIfBlocked, true);

  function run(id) {
    if (id === 'prints') spawnPrints();
    else if (id === 'summons') spawnSummons();
    else if (id === 'junk') spawnJunk(current);
  }
  function tryVisit() {
    if (!doorOpen || !isIndoor()) return;
    if (locked() || blockedNow()) { doorTimer = setTimeout(tryVisit, 1000); return; }
    const left = VISITS.filter(id => !done.includes(id) && eligible(id));
    if (!left.length) return;
    const id = left[Math.random() * left.length | 0];
    done.push(id);
    write('visitors-done', done);
    run(id);
  }
  btnDoor.addEventListener('click', () => {
    clearTimeout(doorTimer);
    if (doorOpen) doorTimer = setTimeout(tryVisit, rnd(VISIT_MIN, VISIT_MAX));
  });

  spaceFinds();

  setTimeout(() => {
    if (pending.prints && pending.prints.length) spawnPrints(pending.prints);
    if (pending.junk) spawnJunk(pending.junk);
    if (summons) mountSummons(summons);
  }, 900);

  const test = new URLSearchParams(location.search).get('test');
  if (test && test.startsWith('visit-')) setTimeout(() => run(test.slice(6)), 1200);
})();
