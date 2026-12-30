// 제품 모양. 거리 함수로 적은 뒤 얇게 잘라 단면선과 스캔 점으로 바꾼다.
// x 길이, y 높이, z 너비(앞쪽이 +). 새 제품은 SHAPES 에 함수를 하나 더하면 된다.
// open 은 부품이 떨어질 때 그 자리가 움직이는 양 [x, y, z]. 머리만 거리 함수 대신 head.js 의 모형을 쓴다.
function geo(HEAD) {
  const {min, max, abs, sqrt, sin, cos, atan2, floor, PI, pow} = Math;
  const cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t;
  const ss = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * .25; }, smax = (a, b, k) => -smin(-a, -b, k);
  const l2 = (x, y) => sqrt(x * x + y * y), l3 = (x, y, z) => sqrt(x * x + y * y + z * z);
  const ell = (x, y, z, a, b, c) => { const k = l3(x / a, y / b, z / c), q = l3(x / a / a, y / b / b, z / c / c); return q < 1e-6 ? -min(a, b, c) : k * (k - 1) / q; };
  const box = (x, y, z, a, b, c, r = 0) => { const X = abs(x) - a + r, Y = abs(y) - b + r, Z = abs(z) - c + r; return l3(max(X, 0), max(Y, 0), max(Z, 0)) + min(max(X, Y, Z), 0) - r; };
  const cap = (x, y, z, a, b, c, d, e, f, r, s = r) => { const X = d - a, Y = e - b, Z = f - c, t = cl(((x - a) * X + (y - b) * Y + (z - c) * Z) / (X * X + Y * Y + Z * Z)); return l3(x - a - X * t, y - b - Y * t, z - c - Z * t) - mix(r, s, t); };
  const cyl = (rad, h, R, H, r = 0) => { const a = rad - R + r, b = abs(h) - H + r; return min(max(a, b), 0) + l2(max(a, 0), max(b, 0)) - r; };
  const tor = (rad, h, R, r) => l2(rad - R, h) - r;
  const saw = v => abs(v - floor(v) - .5);                                           // 0~.5 톱니
  const lut = T => {                                                                 // 표를 부드러운 곡선으로
    const n = 400, a = new Float32Array(n + 2), at = i => T[cl(i, 0, T.length - 1)];
    for (let i = 0; i <= n + 1; i++) { const t = min(1, i / n); let k = 0; while (k < T.length - 2 && t > T[k + 1][0]) k++; const p = at(k), q = at(k + 1), u = (t - p[0]) / (q[0] - p[0]), m = (at(k + 1)[1] - at(k - 1)[1]) / (at(k + 1)[0] - at(k - 1)[0]) * (q[0] - p[0]), w = (at(k + 2)[1] - at(k)[1]) / (at(k + 2)[0] - at(k)[0]) * (q[0] - p[0]); a[i] = (2 * u ** 3 - 3 * u * u + 1) * p[1] + (u ** 3 - 2 * u * u + u) * m + (3 * u * u - 2 * u ** 3) * q[1] + (u ** 3 - u * u) * w; }
    return t => { t = cl(t) * n; const i = t | 0; return a[i] + (a[i + 1] - a[i]) * (t - i); };
  };

  /* ── 러닝화 ── */
  const sW0 = lut([[0, .2], [.08, .245], [.2, .25], [.38, .21], [.52, .24], [.72, .325], [.86, .3], [1, .22]]), sC = lut([[0, .01], [.3, .01], [.5, -.02], [.75, -.03], [1, .07]]);
  const sW = t => sW0(t) * sqrt(max(0, 1 - pow(cl((.11 - t) / .11), 2))) * sqrt(max(0, 1 - pow(cl((t - .84) / .16), 2.2)));
  const sB = lut([[0, -.38], [.09, -.44], [.3, -.46], [.62, -.46], [.84, -.41], [1, -.27]]), sT = lut([[0, -.13], [.2, -.19], [.5, -.25], [.75, -.29], [.9, -.27], [1, -.18]]);
  const sU = lut([[0, .46], [.05, .43], [.18, .3], [.3, .32], [.4, .36], [.55, .2], [.7, .03], [.85, -.05], [.95, -.1], [1, -.17]]);
  function shoe(x, y, z) {
    const t = (x + 1) / 2, w = sW(t), g = (sW(t + .01) - sW(t - .01)) / .04, k = 1 / sqrt(1 + min(g * g, 30)), zz = z - sC(t), az = abs(zz), yb = sB(t), yt = sT(t), yu = sU(t);
    const out = max(abs(x) - 1, 0), v = cl((y - yb) / (yt - yb));
    let q = l2(max((az - w) * k, 0), out) + min((az - w) * k, 0);
    // 미드솔: 옆면이 오목하고 결이 있다
    const side = .045 * (1 - v) - .03 * sin(PI * v) + .012 * ss(.1, .5, sin(26 * x + 5 * v)) * sin(PI * v);
    let d = smax(q - side, max(yb - y, y - yt), .05);
    // 바닥 돌기: 앞뒤가 반대로 누운 갈매기 무늬
    const u = (t < .4 ? -1 : 1) * x * 6.2 + az * 2.4, lug = max((saw(u) - .31) / 6.6, .028 - az, .014 - abs(az - .165), q - .035, yb - .1 - y, y - yb - .03);
    d = min(d, lug);
    // 갑피: 얇은 껍질
    const s = cl((y - yt) / (yu - yt)), ank = ss(.42, .2, t), half = w * .98 * pow(max(0, 1 - pow(s, 2.7)), .42) * mix(1, .84 + .1 * s, ank);
    const band = .011 * ss(.15, .4, sin((x * .75 + y * 1.05) * 21)) * ss(.3, .38, t) * ss(.68, .6, t) * ss(.85, .7, s) + .012 * ss(.84, .87, t) + .013 * ss(.13, .1, t) * ss(.75, .6, s);
    let a = smax((az - half) * .72 * k - band, max(y - yu, yt - .04 - y), .06); a = smax(a, abs(x) - 1, .02);
    a = abs(a + .018) - .015;
    const hole = max(l2((x + .6) / .29, zz / .155) * .155 - .155, .12 - y), slot = max(az - .062, abs(x + .02) - .27, -.05 - y);
    a = smax(a, -hole, .035); a = max(a, -slot);
    d = min(d, a);
    if (abs(x + .12) < .5 && y > -.1) {
      d = min(d, max(abs(y - (sU(t) - .035 + .25 * ss(-.28, -.5, x) * .5) + zz * zz * 1.2) - .013, az - .105, abs(x + .12) - .36));          // 혀
      for (let i = 0; i < 6; i++) for (const m of [1, -1]) { const X = -.235 + i * .088 + m * .3 * zz; d = min(d, max(l2(x - X, y - (sU((X + 1) / 2) + .02 - 2.1 * zz * zz)) - .0135, az - .135)); }   // 끈
    }
    return min(d, tor(l2(x + .985, y - .41), zz, .06, .016)) * .9;
  }

  /* ── 헤드폰 ── */
  function phones(x, y, z) {
    const X = abs(x), r = l2(X, y * .94 + .05), a = atan2(X, y + .05);
    let d = max(box(r - .74, 0, z, .018, 1, .085, .016), -.12 - y);
    d = smin(d, max(l2((r - .7) / .8, z / 2.1) * .8 - .052 - .004 * sin(a * 46), .32 - y), .02);
    d = min(d, max(box(X - .755, y + .02, z, .03, .2, .055, .02), -y - .25));                              // 길이 조절대
    d = min(d, max(box(X - .755, y + .02, abs(z) - .02, .034, .16, .006), -1));
    const cx = X - .62 - .1 * (y + .42), cr = l2((y + .42) * .84, z);
    d = min(d, max(abs(l2(y + .42, z) - .345) - .017, abs(cx - .11) - .03, -.42 - y));                     // 걸개
    let c = cyl(cr, cx - .09, .29, .085, .06);
    c = max(c, -max(abs(saw(cr * 11) - .5) / 11 - .008, .165 - cx, cr - .24));
    c = min(c, cyl(cr, cx - .18, .075, .02, .01));
    d = min(d, c, cyl(cr, cx + .005, .275, .022, .01));
    d = min(d, l2(cr - .205, cx + .07) - .072 - .005 * sin(atan2(z, y + .42) * 24));                       // 귀 쿠션
    return min(d, cap(X, y, z, .75, -.42, .345, .78, -.42, .36, .03));
  }

  /* ── 작업등 ── */
  function rod(x, y, z, a, b, c, d) { return cap(x, y, abs(z), a, b, .055, c, d, .055, .017); }
  function spring(x, y, z, a, b, c, d) {
    const X = c - a, Y = d - b, L = l2(X, Y), u = ((x - a) * X + (y - b) * Y) / L, v = ((y - b) * X - (x - a) * Y) / L, h = u * 95;
    return max(l2(l2(v, z) - .034, (((h - atan2(z, v)) / 2 / PI + 100.5) % 1 - .5) * .066) - .009, -u, u - L) * .8;
  }
  function lamp(x, y, z) {
    const r = l2(x + .1, z); let d = cyl(r, y + .93, .4, .035, .03);
    d = min(d, cyl(r, y + .885, .3, .02, .015), cyl(r, y + .82, .065, .07, .02), cyl(l2(x + .1, y + .72), z, .075, .085, .02));
    d = min(d, rod(x, y, z, -.1, -.72, -.55, -.02), rod(x, y, z, -.04, -.7, -.49, 0), rod(x, y, z, -.55, -.02, .2, .62), rod(x, y, z, -.52, .06, .16, .68));
    d = min(d, cyl(l2(x + .53, y - .01), z, .085, .09, .02), cyl(l2(x + .53, y - .01), z, .04, .125, .01));
    d = min(d, spring(x, y, z, -.12, -.6, -.4, -.17), spring(x, y, z, -.38, .11, .0, .44));
    d = min(d, cyl(l2(x - .2, y - .65), z, .07, .085, .02));
    const c = .5, s = .866, u = (x - .22) * c - (y - .62) * s, v = (x - .22) * s + (y - .62) * c, q = l2(v, z);                      // 갓: 비스듬한 원뿔
    const R = .1 + .3 * pow(cl((u - .06) / .5), .8), sh = max(abs(q - R) * .85 - .011, -u + .06, u - .56);
    d = min(d, sh, cyl(q, u - .05, .1, .07, .02), cyl(q, u + .035, .055, .03, .01), tor(q, u - .56, .4, .016));
    for (let i = 0; i < 3; i++) d = min(d, tor(q, u - .13 - i * .045, .1 + .3 * pow((.07 + i * .045) / .5, .8) + .012, .009));
    return min(d, cyl(q, u - .16, .05, .06, .01), l3(u - .33, v, z) - .115);
  }

  /* ── 안락의자 ── */
  function chair(x, y, z) {
    const X = abs(x); let d = 9;
    const pad = (by, bz, a, H, L) => { const c = cos(a), s = sin(a), v = (y - by) * c - (z - bz) * s, u = (y - by) * s + (z - bz) * c, puff = .035 * sqrt(abs(sin((u / L * 2.5 + .5) * PI))) + .01 * abs(sin(x * 7.4)); return [box(x, v, u, .47, H + puff, L, .05) * .8, v, u]; };
    d = min(d, pad(-.12, .1, -.12, .07, .52)[0], pad(.42, -.5, -1.9, .06, .52)[0]);
    d = min(d, cap(X, y, z, .57, .2, .62, .57, .12, -.52, .038, .046));                                    // 팔걸이
    d = min(d, box(X - .57, y - .175 + .07 * (.05 - z) * -1, z - .06, .06, .017, .5, .015));
    d = min(d, cap(X, y, z, .57, .18, .5, .55, -.95, .66, .036, .02), cap(X, y, z, .57, .12, -.42, .55, -.95, -.74, .036, .02));   // 다리
    d = min(d, cap(X, y, z, .56, -.32, .56, .56, -.22, -.5, .024), cap(X, y, z, 0, -.3, .5, .56, -.3, .55, .022), cap(X, y, z, 0, -.24, -.42, .56, -.24, -.5, .022));
    d = min(d, cap(X, y, z, .5, -.25, -.32, .46, .93, -.78, .026, .02), cap(X, y, z, 0, .93, -.78, .46, .93, -.78, .022));           // 등받이 틀
    for (let i = 0; i < 6; i++) d = min(d, cap(X, y, z, 0, -.02 + i * .16, -.43 - i * .0625, .48, -.02 + i * .16, -.43 - i * .0625, .012));
    for (let i = 0; i < 7; i++) d = min(d, cap(X, y, z, 0, -.27 + i * .012, .5 - i * .14, .55, -.27 + i * .012, .5 - i * .14, .012));
    return d;
  }

  /* ── 주전자 ── */
  function pot(x, y, z) {
    const r = l2(x, z), a = atan2(z, x); let b = ell(r, y + .38, 0, .62, .46, .62);
    const row = floor((y + .9) * 14), dot = ss(.62, 1, cos(a * 30 + (row & 1) * PI) * .5 + .5) * ss(.3, .0, saw((y + .9) * 14)) * ss(.02, -.1, y) * ss(-.78, -.66, y);
    b = smax(b - .016 * dot, -.8 - y, .04); b = abs(b + .02) - .018; b = max(b, -(max(r - .27, -.1 - y)));
    let d = min(b, tor(r, y + .015, .29, .03), cyl(r, y + .8, .34, .035, .02));
    d = min(d, max(abs(ell(r, y + .02, 0, .27, .13, .27) + .01) - .01, .0 - y), tor(r, y - .03, .2, .012));
    d = min(d, smin(cyl(r, y - .14, .03, .05, .01), ell(r, y - .21, 0, .07, .055, .07), .03));
    const P = [[.5, -.42, .13], [.72, -.3, .1], [.84, -.12, .075], [1.0, .06, .055]]; let s = 9;
    for (let i = 0; i < 3; i++) { const p = P[i], q = P[i + 1]; s = smin(s, cap(x, y, z, p[0], p[1], 0, q[0], q[1], 0, p[2], q[2]), .05); }
    s = max(abs(s + .008) - .012, -(r - .56), (x - 1) * .7 + (y - .06) * .7);
    d = min(d, s);
    const R = l2(x * .92, y - .1); d = min(d, max(l2((R - .58) / .75, z / 1.5) * .75 - .03, .1 - y));                                       // 손잡이
    d = min(d, max(l2((R - .58) / 1.2, z / 1.6) * 1.2 - .044 - .004 * sin(atan2(x, y) * 60), .52 - y));
    return min(d, max(tor(l2(abs(x) - .6, y - .02), z, .07, .022), -1)) * .9;
  }

  /* ── 필름 카메라 ── */
  function camera(x, y, z) {
    let d = box(x, y + .08, z, .92, .42, .2, .16) - .004 * ss(.2, .9, sin(x * 90) * sin(y * 90)) * ss(.2, .1, abs(y + .1)) ;
    d = min(d, box(x, y - .4, z, .86, .09, .17, .05), box(x, y - .56, z - .0, .3, .1, .16, .05), box(x, y + .52, z, .9, .03, .19, .02));
    const lx = x - .06, ly = y + .06, r = l2(lx, ly), a = atan2(ly, lx), kn = .008 * ss(-.2, .2, sin(a * 48));
    d = min(d, cyl(r, z - .26, .4, .08, .02), cyl(r, z - .4, .345 + kn, .055, .012), cyl(r, z - .5, .325, .05, .01), cyl(r, z - .6, .335 + kn, .045, .01));
    d = min(d, max(abs(r - .3) - .018, abs(z - .69) - .06)); d = min(d, max(abs(r - .235 - (z - .6) * .5) - .008, abs(z - .66) - .06));
    d = max(d, -max(r - .2, .5 - z)); d = min(d, max(l3(lx, ly, z - .36) - .32, r - .205, .5 - z), tor(r, z - .56, .2, .014));                  // 렌즈 알
    const kb = (X, R, H, n) => cyl(l2(x - X, z), y - .49 - H, R + .006 * ss(-.2, .2, sin(atan2(z, x - X) * n)), H, .01);
    d = min(d, kb(-.62, .15, .07, 36), kb(-.62, .07, .1, 8), kb(.52, .12, .06, 32), kb(.74, .075, .05, 20), cyl(l2(x - .74, z), y - .6, .028, .03, .01));
    d = min(d, box(x, y - .68, z, .13, .012, .1, .005), box(abs(x) - .12, y - .7, z, .012, .03, .1, .005));
    d = max(d, -box(x - .0, y - .56, z - .17, .2, .055, .05, .01)); d = min(d, box(x, y - .56, z - .13, .17, .04, .01));
    d = max(d, -box(x - .66, y - .4, z - .17, .1, .04, .05, .01)); d = min(d, cyl(l2(x + .62, y - .22), z - .2, .05, .03, .01), cap(x, y, z, -.62, .22, .24, -.62, .02, .25, .03, .02));
    return min(d, tor(l2(abs(x) - .97, y - .22), z, .05, .013));
  }

  /* ── 손목시계 ── */
  function watch(x, y, z) {
    const Z = z - .5, r = l2(x, y), a = atan2(y, x), X = abs(x), Y = abs(y);
    let d = cyl(r, Z, .47, .09, .05); d = min(d, cyl(r, Z - .1, .455 + .012 * ss(-.2, .3, cos(a * 30)), .035, .012));
    d = max(d, -max(r - .37, .06 - Z)); d = min(d, tor(r, Z - .13, .385, .014));
    const th = ((a + PI / 12 + 2 * PI) % (PI / 6)) - PI / 12, mx = r * cos(th), my = r * sin(th); d = min(d, box(mx - .305, my, Z - .07, .035, .012, .014, .004));
    d = min(d, max(abs(r - .355) - .005, abs(Z - .068) - .01), max(abs(l2(x, y + .17) - .085) - .006, abs(Z - .068) - .01), max(abs(l2(x + .17, y) - .07) - .005, abs(Z - .068) - .01), max(abs(l2(x - .17, y) - .07) - .005, abs(Z - .068) - .01));
    d = min(d, cap(x, y, Z, 0, 0, .095, .14, .13, .095, .014, .008), cap(x, y, Z, 0, 0, .11, -.1, .27, .11, .012, .006), cap(x, y, Z, .02, -.05, .12, -.06, .3, .12, .004), cyl(r, Z - .1, .024, .03, .006));
    d = min(d, cyl(l2(y, Z), x - .53, .06 + .006 * ss(-.2, .2, sin(atan2(y, Z) * 20)), .045, .012), cyl(l2(Y - .22, Z), x - .5, .035, .06, .01));
    d = min(d, cap(X, Y, Z, .2, .4, .02, .2, .58, -.1, .05, .035));                                            // 러그
    const q = l2(y / .72, (z + .06) / .56), w = mix(.2, .155, ss(.4, -.6, z)), ang = atan2(y / .72, (z + .06) / .56), link = saw(ang * 13 / PI);
    let b = max(abs((q - 1) * .56) - .03, X - w); b = max(b, (.05 - link) * .16, z - .44, .008 - abs(X - .07));   // 줄
    d = min(d, b); return min(d, box(x, y, z + .635, .17, .16, .03, .02)) * .92;
  }

  /* ── 분해: 부품마다 떨어지는 쪽 ── */
  const O = [0, 0, 0], sg = x => x < 0 ? -1 : 1;
  const open = {
    shoe(x, y, z) { const t = (x + 1) / 2; return y > sT(t) + .015 ? [0, y > sU(t) - .005 && abs(z - sC(t)) < .15 && abs(x + .02) < .34 ? .46 : .3, 0] : y < sB(t) + .012 ? [0, -.24, 0] : O; },
    phones(x, y, z) { const c = abs(x) - .62 - .1 * (y + .42), s = sg(x); return y > -.08 ? l2(x, y * .94 + .05) < .715 && y > .3 ? [0, -.13, 0] : O : c > .165 ? [s * .34, 0, 0] : c > .02 && l2(y + .42, z) < .31 ? [s * .17, 0, 0] : c < -.012 ? [s * -.17, 0, 0] : O; },
    lamp(x, y) { const a = y > .03 || x > .1 && y > -.3 ? .2 : 0, b = x > .1 && y > -.3 ? -.42 : 0; return [-a * (y - .01) - b * (y - .65), a * (x + .53) + b * (x - .2), 0]; },
    chair(x, y, z) { const c = cos(-1.9), s = sin(-1.9), v = (y - .42) * c - (z + .5) * s, u = (y - .42) * s + (z + .5) * c; return abs(x) < .49 && abs(y + .12 - (z - .1) * -.12) < .13 && z > -.45 && z < .65 ? [0, .26, .04] : abs(x) < .49 && v > -.075 && v < .13 && abs(u) < .54 ? [0, .04, .3] : O; },
    pot(x, y, z) { const r = l2(x, z); return y > .38 || abs(x) > .44 && y > .06 && r < .75 && !(x > .72) ? [0, .22, 0] : r < .3 && y > -.02 ? [0, .18, 0] : x > .6 ? [.26, .06, 0] : y < -.775 ? [0, -.16, 0] : O; },
    camera(x, y, z) { const r = l2(x - .06, y + .06); return z > .2 && r < .43 ? [0, 0, .12 * floor((z - .1) / .1)] : y > .32 ? [0, .22, 0] : y < -.47 ? [0, -.2, 0] : O; },
    watch(x, y, z) { const Z = z - .5, r = l2(x, y); return x > .475 && abs(y) < .3 && z > .3 ? [.2, 0, 0] : r < .4 && Z > .05 ? [0, 0, Z > .085 ? .5 : .36] : r < .5 && Z > .066 ? [0, 0, .22] : z < .4 ? [0, 0, -.26] : O; },
  };

  // f 모양, b 범위 [x0,x1,y0,y1,z0,z1], n 축마다 자르는 장 수
  const SHAPES = {
    shoe:{f:shoe, b:[-1.08, 1.06, -.6, .56, -.42, .42], n:[92, 34, 10]}, head:{b:[-.94, .94, -.98, 1, -1, 1], n:[52, 104, 44], rows:250},
    phones:{f:phones, b:[-.95, .95, -.82, .82, -.42, .42], n:[62, 44, 14]}, lamp:{f:lamp, b:[-.74, .8, -1, .84, -.44, .44], n:[60, 66, 0]},
    chair:{f:chair, b:[-.66, .66, -1, 1, -1.08, .76], n:[40, 40, 54]}, pot:{f:pot, b:[-.74, 1.08, -.86, .76, -.66, .66], n:[54, 56, 0]},
    camera:{f:camera, b:[-1.05, 1.05, -.58, .74, -.24, .78], n:[70, 40, 22]}, watch:{f:watch, b:[-.6, .62, -.8, .8, -.7, .7], n:[42, 66, 22]},
  };

  const H = .017, BL = 6;                                                                // 격자 간격, 건너뛰기 묶음
  function slice(f, ax, c, b, out) {                                                     // 평면 하나로 잘라 선분을 모은다
    const [u0, u1, v0, v1] = ax === 0 ? [b[2], b[3], b[4], b[5]] : ax === 1 ? [b[0], b[1], b[4], b[5]] : [b[0], b[1], b[2], b[3]];
    const g = ax === 0 ? (u, v) => f(c, u, v) : ax === 1 ? (u, v) => f(u, c, v) : (u, v) => f(u, v, c), nu = Math.ceil((u1 - u0) / H / BL) * BL, nv = Math.ceil((v1 - v0) / H / BL) * BL, w = nu + 1;
    const val = new Float32Array(w * (nv + 1)).fill(NaN), at = (i, j) => { const k = j * w + i; let d = val[k]; if (d !== d) d = val[k] = g(u0 + i * H, v0 + j * H) || 1e-9; return d; };
    const put = (u, v) => { u = u0 + u * H; v = v0 + v * H; ax === 0 ? out.push(c, u, v) : ax === 1 ? out.push(u, c, v) : out.push(u, v, c); };
    for (let J = 0; J < nv; J += BL) for (let I = 0; I < nu; I += BL) {
      if (abs(at(I + BL / 2, J + BL / 2)) > H * BL * .95) continue;
      for (let j = J; j < J + BL; j++) for (let i = I; i < I + BL; i++) {
        const A = at(i, j), B = at(i + 1, j), C = at(i + 1, j + 1), D = at(i, j + 1), e = [];
        if (A < 0 !== B < 0) e.push(i + A / (A - B), j); if (B < 0 !== C < 0) e.push(i + 1, j + B / (B - C)); if (D < 0 !== C < 0) e.push(i + D / (D - C), j + 1); if (A < 0 !== D < 0) e.push(i, j + A / (A - D));
        for (let k = 0; k + 3 < e.length; k += 4) { put(e[k], e[k + 1]); put(e[k + 2], e[k + 3]); }
      }
    }
  }
  // 모형(세모 그물)을 평면으로 자르기. 끝점마다 위치 3 + 방향 3 + 표정 9
  const raw = (s, T) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new T(u.buffer); };
  let mesh = null; const load = () => mesh ??= {v:Float32Array.from(raw(HEAD.v, Int16Array), v => v / 16e3), n:Float32Array.from(raw(HEAD.n, Int16Array), v => v / 32e3), t:raw(HEAD.t, Uint16Array), d:HEAD.d.map(d => Float32Array.from(raw(d, Int16Array), v => v / 32e3))};
  function carve(ax, c, b, out) {
    const {v, n, t, d} = mesh, put = (i, j, k) => { for (const a of [v, n, ...d]) for (let q = 0; q < 3; q++) out.push(a[i + q] + (a[j + q] - a[i + q]) * k); };
    for (let q = 0; q < t.length; q += 3) {
      const i = t[q] * 3, j = t[q + 1] * 3, k = t[q + 2] * 3, A = v[i + ax] - c, B = v[j + ax] - c, C = v[k + ax] - c; if (A < 0 === B < 0 && B < 0 === C < 0) continue;
      const e = []; if (A < 0 !== B < 0) e.push([i, j, A / (A - B)]); if (B < 0 !== C < 0) e.push([j, k, B / (B - C)]); if (C < 0 !== A < 0) e.push([k, i, C / (C - A)]);
      const at = a => e.reduce((s, [i, j, k]) => s + mix(v[i + a], v[j + a], k) / 2, 0); if (at(1) > b[2] + .5 * at(0) ** 2) e.forEach(p => put(...p));      // 가슴 아래는 흉상처럼 둥글게
    }
  }
  function build(name, N, tell) {
    const {f, b, n, rows = 160} = SHAPES[name], M = !f && load(), w = M ? 15 : 3, cut = (ax, c, out) => M ? carve(ax, c, b, out) : slice(f, ax, c, b, out), L = [], P = [], total = n[0] + n[1] + n[2] + rows; let done = 0;
    for (let ax = 0; ax < 3; ax++) for (let i = 0; i < n[ax]; i++) { cut(ax, mix(b[ax * 2], b[ax * 2 + 1], (i + .5) / n[ax]), L); if (++done % 6 === 0) tell(done, total); }
    for (let i = 0; i < rows; i++) { cut(1, mix(b[2], b[3], (i + .5) / rows), P); if (++done % 6 === 0) tell(done, total); }
    // 스캔 점: 가로 단면을 따라 같은 간격으로
    const m = P.length / w / 2, sum = new Float64Array(m + 1); for (let i = 0, k = 0; i < m; i++, k += w * 2) sum[i + 1] = sum[i] + l3(P[k + w] - P[k], P[k + w + 1] - P[k + 1], P[k + w + 2] - P[k + 2]);
    const pts = new Float32Array(N * 3), nrm = new Float32Array(N * 3), pm = new Int16Array(N * 9), lo = [9, 9, 9], hi = [-9, -9, -9], e = .004;
    for (let i = 0, j = 0; i < N; i++) {
      const s = (i + .5) / N * sum[m]; while (sum[j + 1] < s) j++; const t = (s - sum[j]) / (sum[j + 1] - sum[j] || 1), k = j * w * 2, at = q => mix(P[k + q], P[k + w + q], t), x = at(0), y = at(1), z = at(2);
      pts.set([x, y, z], i * 3); [x, y, z].forEach((v, k) => { lo[k] = min(lo[k], v); hi[k] = max(hi[k], v); });
      if (M) { for (let q = 0; q < 3; q++) nrm[i * 3 + q] = at(3 + q); for (let q = 0; q < 9; q++) pm[i * 9 + q] = at(6 + q) * 32e3; continue; }
      open[name](x, y, z).forEach((v, q) => pm[i * 9 + q] = v * 32e3);
      const a = f(x + e, y - e, z - e), q = f(x - e, y - e, z + e), c = f(x - e, y + e, z - e), d = f(x + e, y + e, z + e), gx = a - q - c + d, gy = -a - q + c + d, gz = -a + q - c + d, g = l3(gx, gy, gz) || 1;
      nrm.set([gx / g, gy / g, gz / g], i * 3);
    }
    const mid = lo.map((v, i) => (v + hi[i]) / 2), k = 1 / max(...hi.map((v, i) => v - mid[i])), fit = a => { for (let i = 0; i < a.length; i++) a[i] = (a[i] - mid[i % 3]) * k; return a; };
    const V = L.length / w, line = new Float32Array(V * 3), ln = M && new Float32Array(V * 3), lm = new Int16Array(V * 9);
    for (let i = 0; i < V; i++) { const p = i * w; for (let q = 0; q < 3; q++) line[i * 3 + q] = L[p + q]; if (M) ln.set(L.slice(p + 3, p + 6), i * 3); if (M) for (let q = 0; q < 9; q++) lm[i * 9 + q] = L[p + 6 + q] * 32e3; else open[name](L[p], L[p + 1], L[p + 2]).forEach((v, q) => lm[i * 9 + q] = v * 32e3); }
    return {lines:fit(line), ln, lm, pts:fit(pts), pm, nrm, mid, k, half:hi.map((v, i) => (v - mid[i]) * k), cuts:n[0] + n[1] + n[2]};
  }
  return {build, names:Object.keys(SHAPES)};
}
if (typeof module !== 'undefined') module.exports = geo;
