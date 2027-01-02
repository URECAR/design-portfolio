/* 14인치 노트북 모형. 단위 cm. 겉모양은 Apple 공식 사양 사진, 속은 공식 수리 설명서(148540, 148537)의 사진에서 잰 자리다.
   x 오른쪽, y 위, z 앞. 본체 윗면이 y=0. window.LAPTOP(THREE) 를 부르면 부품마다 {이름: [[도형, 재질 이름], ...]} 을 준다 */
window.LAPTOP = T => {
  const W = 31.26, D = 22.12, CR = 1.12, {PI, cos, sin, hypot, abs, max} = Math;
  class G { p = []; n = []; i = [];
    v(x, y, z, a, b, c) { const l = hypot(a, b, c) || 1; this.p.push(x, y, z); this.n.push(a / l, b / l, c / l); return this.p.length / 3 - 1; }
    t(a, b, c) { const p = this.p, n = this.n, A = a * 3, B = b * 3, C = c * 3, ux = p[B] - p[A], uy = p[B + 1] - p[A + 1], uz = p[B + 2] - p[A + 2], vx = p[C] - p[A], vy = p[C + 1] - p[A + 1], vz = p[C + 2] - p[A + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; if (hypot(x, y, z) < 1e-9) return;
      x * (n[A] + n[B] + n[C]) + y * (n[A + 1] + n[B + 1] + n[C + 1]) + z * (n[A + 2] + n[B + 2] + n[C + 2]) < 0 ? this.i.push(a, c, b) : this.i.push(a, b, c); }
    q(a, b, c, d) { this.t(a, b, c); this.t(a, c, d); }
    geo() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(this.p.flatMap((v, k) => k % 3 === 0 ? [this.p[k], this.p[k + 2]] : []), 2)); g.setIndex(this.i); return g; }
  }
  // 둥근 네모의 둘레. front 는 앞변에 더 넣을 점
  const loop = (w, d, r, n = 8, x = 0, z = 0, front = []) => { const L = []; r = max(.01, Math.min(r, w / 2, d / 2)); [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]].forEach(([sx, sz, a], k) => { for (let i = 0; i <= n; i++) { const t = (a + 90 * i / n) * PI / 180; L.push([x + sx * (w / 2 - r) + r * cos(t), z + sz * (d / 2 - r) + r * sin(t), cos(t), sin(t)]); } if (!k) for (const f of front) L.push([f, z + d / 2, 0, 1]); }); return L; };
  const circle = (r, x = 0, z = 0, n = 40) => Array.from({length:n}, (_, i) => { const t = i / n * 2 * PI; return [x + r * cos(t), z + r * sin(t), cos(t), sin(t)]; });
  const poly = P => P.map(([x, z], i) => { const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length], s = P.reduce((s, p, k) => { const q = P[(k + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? 1 : -1, nx = (b[1] - a[1]) * s, nz = -(b[0] - a[0]) * s, l = hypot(nx, nz) || 1; return [x, z, nx / l, nz / l]; });
  const cap = (g, L, y, up, holes = []) => { const P = L.map(p => new T.Vector2(p[0], p[1])), H = holes.map(h => h.map(p => new T.Vector2(p[0], p[1]))), F = T.ShapeUtils.triangulateShape(P, H), A = [...P, ...H.flat()].map(p => g.v(p.x, y, p.y, 0, up, 0)); for (const f of F) g.t(A[f[0]], A[f[1]], A[f[2]]); };
  const wall = (g, L, y0, y1, dir = 1) => { const A = L.map(p => [g.v(p[0], y0, p[1], dir * p[2], 0, dir * p[3]), g.v(p[0], y1, p[1], dir * p[2], 0, dir * p[3])]); A.forEach((a, i) => { const b = A[(i + 1) % A.length]; g.q(a[0], b[0], b[1], a[1]); }); };
  const sharp = (g, L, y0, y1, dir = 1) => L.forEach((p, i) => { const q = L[(i + 1) % L.length], nx = (p[2] + q[2]) * dir, nz = (p[3] + q[3]) * dir; g.q(g.v(p[0], y0, p[1], nx, 0, nz), g.v(q[0], y0, q[1], nx, 0, nz), g.v(q[0], y1, q[1], nx, 0, nz), g.v(p[0], y1, p[1], nx, 0, nz)); });
  const loft = (g, R) => { const A = R.map(([L, y, a]) => L.map(p => g.v(p[0], typeof y === 'function' ? y(p) : y, p[1], p[2] * cos(a), sin(a), p[3] * cos(a)))); for (let k = 0; k < A.length - 1; k++) for (let i = 0; i < A[k].length; i++) { const j = (i + 1) % A[k].length; g.q(A[k][i], A[k][j], A[k + 1][j], A[k + 1][i]); } };
  const arc = (r0, r1, f, n = 5) => Array.from({length:n + 1}, (_, i) => f((r0 + (r1 - r0) * i / n) * PI / 180));
  // 모서리를 굴린 납작한 덩어리
  const slab = (w, d, y0, y1, r, {b = 0, bt = b, bb = b, x = 0, z = 0, n = 6, holes = [], g = new G()} = {}) => { const S = o => loop(w - 2 * o, d - 2 * o, r - o, n, x, z), R = [];
    if (bt) R.push(...arc(90, 0, a => [S(bt - bt * cos(a)), y1 - bt + bt * sin(a), a], 4)); else R.push([S(0), y1, 0]);
    if (bb) R.push(...arc(0, -90, a => [S(bb - bb * cos(a)), y0 + bb + bb * sin(a), a], 4)); else R.push([S(0), y0, 0]);
    loft(g, R); cap(g, S(bt), y1, 1, holes); cap(g, S(bb), y0, -1, holes); for (const h of holes) wall(g, h, y0, y1, -1); return g; };
  const prism = (L, y0, y1, {holes = [], soft = false, g = new G()} = {}) => { (soft ? wall : sharp)(g, L, y0, y1); cap(g, L, y1, 1, holes); cap(g, L, y0, -1, holes); for (const h of holes) wall(g, h, y0, y1, -1); return g; };
  const ring = (r0, r1, x, z, y0, y1, n = 48) => prism(circle(r1, x, z, n), y0, y1, {soft:true, holes:[circle(r0, x, z, n)]});

  const P = {}, add = (part, g, m) => { (P[part] ||= []).push([g.geo ? g.geo() : g, m]); };

  /* ── 겉 ── */
  const KZ = -3.65, TZ = 6.46, well = loop(27.95, 11.46, .42, 6, 0, KZ), hole = loop(13.06, 8.2, .36, 6, 0, TZ);
  { const F = [3.05, 2.9, 2.6, 0, -2.6, -2.9, -3.05], lip = x => { const a = abs(x); return a >= 2.9 ? 0 : a >= 2.6 ? .3 * (2.9 - a) / .3 : .3; }, isF = p => p[3] > .99 && abs(p[0]) < 2.95, O = o => loop(W - 2 * o, D - 2 * o, CR - o, 12, 0, 0, F), g = new G(), drop = y => p => y - (isF(p) ? lip(p[0]) : 0);
    loft(g, [...arc(90, 0, a => [O(.05 - .05 * cos(a)), drop(-.05 + .05 * sin(a)), a], 3), [O(0), -.56, 0], ...arc(-6, -72, a => [O(.5 - .5 * cos(a)), -.56 + .44 * sin(a), a], 9)]);
    const top = O(.05), edge = top.map(p => isF(p) && lip(p[0]) ? [p[0], p[1] - .42 * lip(p[0]) / .3, p[2], p[3]] : p); cap(g, edge, 0, 1, [well, hole]);
    for (let i = 0; i < top.length; i++) { const j = (i + 1) % top.length; if (!isF(top[i]) && !isF(top[j])) continue; const a = top[i], b = top[j], c = edge[j], d = edge[i]; g.q(g.v(a[0], -lip(a[0]), a[1], 0, .8, .6), g.v(b[0], -lip(b[0]), b[1], 0, .8, .6), g.v(c[0], 0, c[1], 0, .8, .6), g.v(d[0], 0, d[1], 0, .8, .6)); }
    wall(g, well, -.14, 0, -1); wall(g, hole, -.2, 0, -1); add('case', g, 'alu');
    const inn = new G(), I = loop(W - 1.3, D - 1.3, .6, 8), L = O(.5 - .5 * cos(72 * PI / 180)); wall(inn, I, -.97, -.1, -1); cap(inn, L, -.56 - .44 * sin(72 * PI / 180), -1, [I]); cap(inn, I, -.1, -1, [hole]); add('tub', inn, 'dark');
    add('case', slab(27.95, 11.46, -.34, -.14, .42, {z:KZ}), 'well'); }
  // 옆구리의 단자: [뒤에서부터 cm, 폭, 높이]
  const side = (s, list) => { for (const [b, w, h, m = 'port'] of list) { const g = new G(), L = loop(w, h, h * .49, 8), z = -D / 2 + b, y = -.33, V = L.map(p => g.v(s * (W / 2 + .004), y + p[1], z + p[0], s, 0, 0)), c = g.v(s * (W / 2 + .004), y, z, s, 0, 0); V.forEach((v, i) => g.t(c, v, V[(i + 1) % V.length])); add('case', g, m); } };
  side(-1, [[2.5, 1.62, .32], [4.2, .8, .27], [5.55, .8, .27], [6.7, .36, .36]]); side(1, [[2.5, 1.35, .42], [4.2, .8, .27], [6.4, 2.45, .25]]);
  add('hinge', slab(26.4, .74, -.5, .06, .3, {b:.1, z:-D / 2 + .42}), 'black');

  // 자판: 한국어 배열. [이름, 폭(칸), 글쇠 글자, 한글]
  const KEYS = [], U = 1.9, rows = [
    [2.79, [['Escape', 1.5, 'esc'], ...Array.from({length:12}, (_, i) => ['F' + (i + 1), 1, 'F' + (i + 1)]), ['Power', 1, '']]],
    [4.65, [['Backquote', 1, '₩'], ...[...'1234567890'].map(c => ['Digit' + c, 1, c]), ['Minus', 1, '-'], ['Equal', 1, '='], ['Backspace', 1.5, 'delete']]],
    [6.50, [['Tab', 1.5, 'tab'], ...[...'QWERTYUIOP'].map((c, i) => ['Key' + c, 1, c, 'ㅂㅈㄷㄱㅅㅛㅕㅑㅐㅔ'[i]]), ['BracketLeft', 1, '['], ['BracketRight', 1, ']'], ['Backslash', 1, '\\']]],
    [8.36, [['CapsLock', 1.75, '한/A'], ...[...'ASDFGHJKL'].map((c, i) => ['Key' + c, 1, c, 'ㅁㄴㅇㄹㅎㅗㅓㅏㅣ'[i]]), ['Semicolon', 1, ';'], ['Quote', 1, "'"], ['Enter', 1.75, 'return']]],
    [10.18, [['ShiftLeft', 2.25, 'shift'], ...[...'ZXCVBNM'].map((c, i) => ['Key' + c, 1, c, 'ㅋㅌㅊㅍㅠㅜㅡ'[i]]), ['Comma', 1, ','], ['Period', 1, '.'], ['Slash', 1, '/'], ['ShiftRight', 2.25, 'shift']]],
    [12.04, [['Fn', 1, 'fn'], ['ControlLeft', 1, 'control'], ['AltLeft', 1, 'option'], ['MetaLeft', 1.25, 'command'], ['Space', 5, ''], ['MetaRight', 1.25, 'command'], ['AltRight', 1, 'option'], ['ArrowLeft', 1, '‹', , 'low'], ['ArrowUp', 1, '∧', , 'both'], ['ArrowRight', 1, '›', , 'low']]]];
  for (const [b, L] of rows) { let x = -14.5 * U / 2; const z = -D / 2 + b; for (const [id, w, a, k, half] of L) { const cx = x + w * U / 2, kw = w * U - .22; if (!half) KEYS.push({id, x:cx, z, w:kw, d:1.66, a, k}); else { KEYS.push({id:half === 'both' ? 'ArrowDown' : id, x:cx, z:z + .43, w:kw, d:.8, a:half === 'both' ? '∨' : a}); if (half === 'both') KEYS.push({id, x:cx, z:z - .43, w:kw, d:.8, a}); } x += w * U; } }
  const key = k => slab(k.w, k.d, -.14, -.015, .2, {bt:.035, x:k.x, z:k.z, n:5}).geo();
  { const g = new G(); for (const k of KEYS) slab(k.w, k.d, -.14, -.015, .2, {bt:.035, x:k.x, z:k.z, n:4, g}); add('keys', g, 'keys'); }
  // 트랙패드
  add('pad', slab(13.07, 8.21, -.16, -.012, .365, {bt:.006, z:TZ}), 'pad'); add('pad', slab(12.4, 7.5, -.22, -.16, .2, {z:TZ}), 'dark'); for (const x of [-5, -1.7, 1.7, 5]) add('pad', slab(2.5, 1.3, -.25, -.22, .15, {x, z:TZ - 2}), 'steel');
  add('pad', slab(1.5, 7, -.26, -.24, .1, {z:TZ - 3}), 'kapton');

  /* 덮개: 닫힌 모습으로 만든다. 화면은 아래(-y)를 보고, 글의 위쪽이 앞(+z) */
  const LZ = .2, LD = D - .4; { const g = new G(), O = o => loop(W - 2 * o, LD - 2 * o, CR - o, 12, 0, LZ); loft(g, [...arc(90, 0, a => [O(.15 - .15 * cos(a)), .28 + .15 * sin(a), a], 6), ...arc(0, -90, a => [O(.03 - .03 * cos(a)), .06 + .03 * sin(a), a], 2)]); cap(g, O(.15), .43, 1); cap(g, O(.03), .03, -1); add('lid', g, 'alu'); }
  add('lid', slab(W - .36, LD - .36, .02, .04, .96, {z:LZ}), 'glass'); { const s = [30.3, 19.66], z = 11.06 - .55 - s[1] / 2, g = new G(), L = loop(s[0], s[1], .55, 6, 0, z); cap(g, L, .014, -1); const q = g.geo(), uv = q.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / s[0] + .5, (uv.getY(i) - z) / s[1] + .5); add('lid', q, 'screen'); }
  add('lid', slab(3.3, .62, .008, .03, .16, {z:11.06 - .55 - .3}), 'glass');

  /* ── 속: 밑판을 연 공식 사진(880x600)에서 잰 px 를 cm 로. 아래에서 본 사진이라 좌우가 뒤집힌다 ── */
  const X = p => -(p - 436.5) / 24.4, Z = p => -D / 2 + (p - 38) / 24.4, box = (x0, y0, x1, y1, a, b, o = {}) => slab((x1 - x0) / 24.4, (y1 - y0) / 24.4, a, b, o.r ?? .08, {n:3, ...o, x:X((x0 + x1) / 2), z:Z((y0 + y1) / 2)}), pt = (x, y) => [X(x), Z(y)];
  add('tub', box(78, 96, 798, 352, -.4, -.34), 'dark');
  // 밑판과 발
  { const o = .36, g = new G(), S = q => loop(W - 2 * (o + q), D - 2 * (o + q), .72 - q, 10); loft(g, [[S(.05), -.9, 0], [S(.05), -.985, 0], ...arc(-20, -90, a => [S(.12 - .12 * cos(a) + .05), -.945 + .075 * sin(a), a], 4)]); cap(g, S(.17), -1.02, -1); cap(g, S(.05), -.9, 1); add('bottom', g, 'alu'); add('bottom', slab(W - 2.2, D - 2.2, -.9, -.86, .5), 'dark'); for (const x of [-12.9, 12.9]) for (const z of [-8.3, 8.3]) { const f = new G(), C = r => circle(r, x, z, 36); loft(f, [[C(1.12), -1.01, 0], ...arc(0, -90, a => [C(1.0 + .12 * cos(a)), -1.05 + .07 * sin(a), a], 4)]); cap(f, C(1), -1.12, -1); add('bottom', f, 'black'); } }
  // 배터리 여섯 칸
  for (const b of [[108, 366, 265, 462], [132, 467, 265, 561], [610, 366, 767, 462], [610, 467, 744, 561], [298, 374, 414, 514], [460, 374, 576, 514]]) { add('battery', box(...b, -.86, -.4, {r:.16, b:.09}), 'cell'); add('battery', box(b[0] + 9, b[1] + 9, b[2] - 9, b[3] - 9, -.866, -.86, {r:.1}), 'film'); }
  add('battery', box(420, 362, 455, 522, -.9, -.84, {b:.02}), 'black'); add('battery', box(290, 522, 585, 538, -.8, -.7, {b:.02}), 'dark'); add('battery', box(285, 540, 590, 562, -.84, -.7, {b:.02}), 'steel'); for (let i = 0; i < 4; i++) add('battery', box(376 + i * 32, 544, 404 + i * 32, 557, -.87, -.84), 'copper');
  // 로직 보드: 팬 자리가 둥글게 파였다
  { const F = [672, 200], A = Array.from({length:25}, (_, i) => { const a = PI - i / 24 * PI; return pt(F[0] + 98 * cos(a), F[1] + 98 * sin(a)); }), B = poly([pt(66, 100), pt(574, 100), ...A, pt(770, 100), pt(806, 100), pt(806, 352), pt(66, 352)]); add('board', prism(B, -.58, -.5), 'pcb');
    for (const b of [[118, 112, 176, 250], [180, 180, 364, 250], [60, 168, 105, 248], [300, 100, 373, 152], [510, 208, 568, 312], [612, 308, 748, 348]]) { add('board', box(...b, -.72, -.58, {b:.025}), 'shield'); for (const [x0, y0, x1, y1] of [[b[0] - 1, b[1] - 1, b[2] + 1, b[3] + 1]]) add('board', box(x0, y0, x1, y1, -.6, -.58), 'steel'); }
    for (const x of [205, 244]) add('board', box(x, 121, x + 35, 156, -.66, -.58, {b:.015}), 'chip'); add('board', box(350, 318, 376, 346, -.74, -.58, {b:.03}), 'chip'); add('board', box(386, 158, 486, 248, -.66, -.58, {b:.02}), 'chip');
    let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, sm = {steel:new G(), ceramic:new G(), black:new G()};
    for (const [x0, y0, x1, y1, n] of [[116, 262, 282, 342, 70], [296, 284, 348, 346, 34], [380, 262, 500, 340, 46], [190, 104, 296, 118, 14], [278, 112, 298, 172, 12], [590, 312, 608, 346, 10], [752, 308, 798, 346, 14], [378, 104, 500, 148, 22], [66, 256, 112, 340, 20]]) for (let i = 0; i < n; i++) { const w = 3 + rnd() * 6, h = 2.5 + rnd() * 3, x = Math.round((x0 + rnd() * (x1 - x0)) / 6) * 6, y = Math.round((y0 + rnd() * (y1 - y0)) / 6) * 6, k = rnd(), r = rnd() > .5; box(x, y, x + (r ? w : h), y + (r ? h : w), -.58 - .03 - rnd() * .06, -.58, {r:.01, n:1, g:sm[k < .4 ? 'steel' : k < .75 ? 'ceramic' : 'black']}); }
    for (const m in sm) add('board', sm[m], m); for (const c of [[306, 169], [292, 262], [497, 262], [590, 262], [321, 346], [551, 346]]) add('board', ring(.09, .24, ...pt(...c), -.64, -.5, 20), 'gold'); }
  // 히트파이프와 방열 핀
  { const C = new T.CatmullRomCurve3([[382, 206], [430, 206], [486, 203], [526, 184], [546, 146], [574, 116], [612, 108], [700, 108]].map(p => new T.Vector3(X(p[0]), 0, Z(p[1])))), N = 60, a = [], b = []; for (let i = 0; i <= N; i++) { const p = C.getPoint(i / N), t = C.getTangent(i / N), w = .72 * Math.min(1, .35 + i / 7); a.push([p.x - t.z * w, p.z + t.x * w]); b.push([p.x + t.z * w, p.z - t.x * w]); } add('pipe', prism(poly([...a, ...b.reverse()]), -.84, -.68, {soft:true}), 'graphite'); add('pipe', box(380, 152, 492, 250, -.72, -.66, {b:.02}), 'graphite');
    const f = new G(); for (let i = 0; i < 46; i++) box(586 + i * 3.25, 74, 587.2 + i * 3.25, 128, -.94, -.5, {r:.01, n:1, g:f}); add('pipe', f, 'steel'); add('pipe', box(582, 70, 738, 76, -.95, -.45), 'black'); add('pipe', box(582, 126, 738, 134, -.95, -.45), 'black'); }
  // 팬 하나
  { const [x, z] = pt(672, 200), r = 90 / 24.4, O = [...Array.from({length:31}, (_, i) => { const a = (200 - i / 30 * 220) * PI / 180; return [x - r * cos(a), z + r * sin(a)]; }), pt(740, 138), pt(580, 138)]; add('fan', prism(poly(O), -.95, -.9, {soft:true, holes:[circle(2.05, x, z, 56)]}), 'graphite'); add('fan', prism(poly(O), -.45, -.4, {soft:true}), 'graphite'); const w = new G(); wall(w, poly(O), -.95, -.4, 1); add('fan', w, 'graphite'); for (const c of [[592, 158], [600, 268], [752, 262]]) add('fan', ring(.1, .3, ...pt(...c), -.9, -.8, 20), 'graphite');
    const bl = new G(); for (let i = 0; i < 61; i++) { const a = i / 61 * 2 * PI, q = (rr, t) => [x + rr * cos(a + t), z + rr * sin(a + t)], L = [[1.08, 0], [1.5, .1], [2.0, .24]].map(v => q(...v)), M = [[1.08, .035], [1.5, .13], [2.0, .262]].map(v => q(...v)); prism(poly([...L, ...M.reverse()]), -.9, -.5, {g:bl}); } add('blades', bl, 'black'); { const g = new G(); loft(g, [[circle(1.1, x, z), -.5, 0], [circle(1.1, x, z), -.88, 0], ...arc(0, -90, a => [circle(1.02 + .08 * cos(a), x, z), -.88 + .06 * sin(a), a], 3)]); cap(g, circle(1.02, x, z), -.94, -1); add('blades', g, 'spun'); } P.hub = [x, z]; }
  // 스피커 한 쌍, 통풍구, 단자 보드, 나사
  for (const s of [0, 1]) { const m = (a, b, c, d) => s ? [873 - c, b, 873 - a, d] : [a, b, c, d]; add('speakers', box(...m(64, 262, 102, 480), -.84, -.45, {r:.2, b:.05}), 'dark'); add('speakers', box(...m(64, 462, 126, 570), -.84, -.45, {r:.4, b:.05}), 'dark'); add('speakers', box(...m(78, 472, 110, 546), -.89, -.84, {r:.62, b:.03, n:8}), 'black'); add('speakers', box(...m(84, 480, 104, 538), -.91, -.89, {r:.4, b:.01, n:8}), 'graphite'); }
  add('vent', box(132, 44, 738, 66, -.93, -.45, {b:.03}), 'black'); { const g = new G(); for (let i = 0; i < 70; i++) box(140 + i * 8.5, 66, 144 + i * 8.5, 72, -.9, -.5, {r:.01, n:1, g}); add('vent', g, 'black'); } for (const b of [[136, 62, 286, 68], [382, 62, 484, 68], [586, 62, 736, 68]]) add('vent', box(...b, -.96, -.93, {b:.01}), 'steel'); for (const b of [[292, 76, 380, 94], [490, 76, 578, 94]]) add('vent', box(...b, -.9, -.82, {r:.3, b:.02}), 'steel');
  for (const b of [[776, 78, 793, 112], [776, 124, 793, 160], [776, 168, 793, 204], [62, 84, 80, 124], [64, 132, 80, 160]]) add('ports', box(...b, -.78, -.45, {b:.03}), 'steel');
  P.screws = []; for (const [x, y] of [[90, 60], [90, 190], [90, 330], [84, 560], [300, 565], [573, 565], [789, 560], [783, 330], [783, 190], [783, 60]]) P.screws.push([X(x), Z(y)]);
  { const g = new G(), C = (r, n = 24) => circle(r, 0, 0, n); loft(g, [[C(.2), -.02, 0], ...arc(0, -80, a => [C(.17 + .03 * cos(a)), -.05 + .03 * sin(a), a], 3)]); cap(g, C(.172), -.08, -1, [C(.075, 6)]); cap(g, C(.2), -.02, 1); wall(g, C(.075, 6), -.08, -.03, -1); cap(g, C(.075, 6), -.03, -1); for (let i = 0; i < 6; i++) loft(g, [[C(.11), -.02 + i * .05, 0], [C(.135), i * .05, 0], [C(.11), .03 + i * .05, 0]]); cap(g, C(.11), .28, 1); P.screw = [[g.geo(), 'steel']]; }
  // 해체: 부품이 밑판 쪽으로(+) 또는 화면 쪽으로(-) 떠나는 거리(cm), 옆(x)과 앞(z)으로 가는 만큼, 떠나는 차례(0~1), 기우는 각도
  const OUT = {screws:[27, 0, 0, 0], bottom:[24, 0, -7, .04, -24], vent:[16.5, 0, -2.5, .12], pipe:[15.2, 0, 0, .2], board:[12, 0, 0, .26], ports:[12, 0, 0, .28], fan:[7.6, 0, 0, .36], blades:[9.6, 0, 0, .33], speakers:[6.2, 0, 0, .42], battery:[4.6, 0, 1, .46], case:[0, 0, 0, 0], tub:[0, 0, 0, 0], keys:[-3, 0, 0, .5], pad:[-5, 0, 1.5, .5], hinge:[-9, 0, -1, .4], lid:[-11, 0, 0, .4]};
  return {P, OUT, KEYS, key, W, D, KZ, TZ, HINGE:[0, .06, -D / 2 + .42]};
};
