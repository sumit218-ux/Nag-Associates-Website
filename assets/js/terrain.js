/* "From land to landmark": one piece of ground that is surveyed, contoured,
   pegged out and built on as the visitor scrolls. Plain canvas, no libraries. */
(function () {
  var section = document.getElementById('home');
  var canvas = document.getElementById('terrain');
  var ctx = canvas.getContext('2d');
  if (!ctx) return;
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var steps = [].slice.call(section.querySelectorAll('.step'));
  var tabs = [].slice.call(section.querySelectorAll('.land-nav button'));

  var SAFFRON = '#ffa03c';
  var clamp = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; };
  var ease = function (v) { v = clamp(v); return v * v * (3 - 2 * v); };
  var span = function (v, a, b) { return ease((v - a) / (b - a)); };

  /* ---- Ground ---- */
  var PLOT = { x: 0.05, z: 0.02, w: 0.5, d: 0.4, y: 0.13 };
  function bump(x, z, cx, cz, r, h) { var dx = x - cx, dz = z - cz; return h * Math.exp(-(dx * dx + dz * dz) / (r * r)); }
  function raw(x, z) {
    return bump(x, z, -0.45, -0.5, 0.42, 0.5) + bump(x, z, 0.62, -0.62, 0.36, 0.36) + bump(x, z, 0.1, 0.05, 0.4, 0.2) +
      bump(x, z, -0.75, 0.45, 0.3, 0.18) + bump(x, z, 0.75, 0.6, 0.34, 0.22) +
      0.025 * Math.sin(x * 7 + z * 3) * Math.cos(z * 6 - x * 2);
  }
  function inPlot(x, z) { // 1 inside the plot, easing to 0 around it
    var dx = Math.max(0, Math.abs(x - PLOT.x) - PLOT.w), dz = Math.max(0, Math.abs(z - PLOT.z) - PLOT.d);
    return 1 - ease(Math.sqrt(dx * dx + dz * dz) / 0.2);
  }

  var N = window.innerWidth < 700 ? 52 : 72, pts = [];
  for (var i = 0; i < N; i++) for (var j = 0; j < N; j++) {
    var px = -1 + 2 * i / (N - 1) + (Math.sin(i * 12.9 + j * 78.2) * 0.5) / N;
    var pz = -1 + 2 * j / (N - 1) + (Math.sin(i * 39.3 + j * 11.1) * 0.5) / N;
    var r = Math.sqrt(px * px + pz * pz);
    if (r < 1.02) pts.push({ x: px, z: pz, y: raw(px, pz), m: inPlot(px, pz), r: Math.sqrt((px + 0.72) * (px + 0.72) + (pz - 0.62) * (pz - 0.62)) });
  }

  /* Contours by marching squares, once */
  var LEVELS = 17, contours = [];
  (function () {
    var M = 90, h = [], s = 2 / M;
    for (var a = 0; a <= M; a++) { h[a] = []; for (var b = 0; b <= M; b++) h[a][b] = raw(-1 + a * s, -1 + b * s); }
    for (var l = 0; l < LEVELS; l++) {
      var lv = 0.012 + l * 0.031, segs = [];
      for (a = 0; a < M; a++) for (b = 0; b < M; b++) {
        var x0 = -1 + a * s, z0 = -1 + b * s;
        if ((x0 + s / 2) * (x0 + s / 2) + (z0 + s / 2) * (z0 + s / 2) > 1) continue;
        var c = [[x0, z0, h[a][b]], [x0 + s, z0, h[a + 1][b]], [x0 + s, z0 + s, h[a + 1][b + 1]], [x0, z0 + s, h[a][b + 1]]], hit = [];
        for (var e = 0; e < 4; e++) {
          var p = c[e], q = c[(e + 1) % 4];
          if ((p[2] < lv) !== (q[2] < lv)) { var t = (lv - p[2]) / (q[2] - p[2]); hit.push(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t); }
        }
        for (e = 0; e + 3 < hit.length; e += 4) segs.push([hit[e], hit[e + 1], hit[e + 2], hit[e + 3], inPlot(hit[e], hit[e + 1])]);
      }
      contours.push({ y: lv, segs: segs, major: l % 4 === 0 });
    }
  })();

  /* ---- Camera ---- */
  var W = 0, H = 0, S = 1, CX = 0, CY = 0, sa = 0, ca = 1, sp = 0, cp = 1;
  function size() {
    var r = canvas.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 1.75);
    W = r.width; H = r.height;
    canvas.width = Math.round(W * d); canvas.height = Math.round(H * d);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    var wide = W > 900;
    S = wide ? Math.min(W * 0.29, H * 0.6) : Math.min(W * 0.5, H * 0.29);
    CX = wide ? W * 0.715 : W * 0.5;
    CY = wide ? H * 0.57 : H * 0.735;
  }
  var ox = 0, oy = 0;
  function pr(x, y, z) {
    var X = x * ca - z * sa, Z = x * sa + z * ca, Y = y * cp - Z * sp, D = Z * cp + y * sp, k = 3.4 / (3.4 - D);
    ox = CX + X * S * k; oy = CY - Y * S * k;
  }
  function move(x, y, z) { pr(x, y, z); ctx.moveTo(ox, oy); }
  function line(x, y, z) { pr(x, y, z); ctx.lineTo(ox, oy); }

  var grade = 0;
  function ground(x, z) { return raw(x, z) + (PLOT.y - raw(x, z)) * inPlot(x, z) * grade; }

  /* ---- Building ---- */
  var blocks = [
    { x: 0.05, z: 0.02, w: 0.42, d: 0.3, y: 0, h: 0.1, f: 1, t: 0 },
    { x: 0.27, z: 0.02, w: 0.16, d: 0.22, y: 0.1, h: 0.26, f: 4, t: 0.18 },
    { x: -0.12, z: -0.06, w: 0.19, d: 0.17, y: 0.1, h: 0.56, f: 9, t: 0.3 }
  ];
  function quad(a, b, c, d, fill, stroke) {
    ctx.beginPath(); move(a[0], a[1], a[2]); line(b[0], b[1], b[2]); line(c[0], c[1], c[2]); line(d[0], d[1], d[2]); ctx.closePath();
    ctx.fillStyle = fill; ctx.fill(); if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
  }
  function block(o, g) {
    var k = ease((g - o.t) / (1 - o.t)); if (k <= 0) return;
    var x0 = o.x - o.w, x1 = o.x + o.w, z0 = o.z - o.d, z1 = o.z + o.d, y0 = PLOT.y + o.y, y1 = y0 + o.h * k;
    var fx = sa > 0 ? x1 : x0, fz = ca > 0 ? z1 : z0; // faces turned to the camera
    quad([fx, y0, z0], [fx, y0, z1], [fx, y1, z1], [fx, y1, z0], '#a9bdf0', '#13254a');
    quad([x0, y0, fz], [x1, y0, fz], [x1, y1, fz], [x0, y1, fz], '#e6edff', '#13254a');
    quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], k > 0.98 ? '#ffffff' : SAFFRON, '#13254a');
    ctx.beginPath();
    for (var n = 1; n < o.f * k; n++) { var y = y0 + o.h * n / o.f; move(fx, y, fz === z1 ? z0 : z1); line(fx, y, fz); line(fx === x1 ? x0 : x1, y, fz); }
    for (n = 1; n < 6; n++) { var vx = x0 + (x1 - x0) * n / 6; move(vx, y0, fz); line(vx, y1, fz); }
    for (n = 1; n < 5; n++) { var vz = z0 + (z1 - z0) * n / 5; move(fx, y0, vz); line(fx, y1, vz); }
    ctx.strokeStyle = 'rgba(19,37,74,.42)'; ctx.lineWidth = 0.8; ctx.stroke();
  }

  /* ---- Frame ---- */
  var born = 0, shown = 0, target = 0, mx = 0, mxs = 0;
  function draw(now) {
    if (!born) born = now;
    var t = (now - born) / 1000, p = shown, scan = calm ? 1 : ease(t / 2.6);
    var map = span(p, 0.45, 1.05), peg = span(p, 1.35, 1.95), rise = clamp((p - 2.2) / 0.75);
    grade = span(p, 1.15, 1.7);
    mxs += (mx - mxs) * 0.05;
    var az = -0.62 + p * 0.42 + mxs * 0.16 + (calm ? 0 : Math.sin(t * 0.16) * 0.06), pit = 0.52 + map * (1 - peg) * 0.34 - rise * 0.1;
    sa = Math.sin(az); ca = Math.cos(az); sp = Math.sin(pit); cp = Math.cos(pit);
    ctx.clearRect(0, 0, W, H);

    /* survey points, revealed outwards from the instrument */
    var reach = scan * 2.2, fade = 1 - map * 0.72, k, o, y;
    for (var pass = 0; pass < 3; pass++) {
      ctx.fillStyle = pass === 0 ? 'rgba(174,196,255,' + 0.6 * fade + ')' : pass === 1 ? 'rgba(255,255,255,' + 0.95 * fade + ')' : SAFFRON;
      for (k = 0; k < pts.length; k++) {
        o = pts[k];
        if (o.r > reach) continue;
        var edge = reach - o.r < 0.1 && scan < 1;
        if ((edge ? 2 : o.y > 0.17 ? 1 : 0) !== pass) continue;
        if (peg > 0.5 && o.m > 0.9) continue;
        y = o.y + (PLOT.y - o.y) * o.m * grade;
        pr(o.x, y, o.z);
        var sz = pass === 2 ? 3 : pass === 1 ? 2.1 : 1.6;
        ctx.fillRect(ox - sz / 2, oy - sz / 2, sz, sz);
      }
    }

    /* contour lines, lowest level first */
    if (map > 0) for (var l = 0; l < LEVELS; l++) {
      var a = clamp(map * 1.6 - l / LEVELS * 0.6); if (a <= 0) continue;
      var c = contours[l], keep = Math.ceil(c.segs.length * a);
      ctx.beginPath();
      for (k = 0; k < keep; k++) {
        var s = c.segs[k]; if (s[4] > 0.9 && grade > 0.6) continue;
        y = c.y + (PLOT.y - c.y) * s[4] * grade;
        move(s[0], y, s[1]); line(s[2], y, s[3]);
      }
      ctx.strokeStyle = c.major ? '#ffffff' : '#a9c0ff'; ctx.lineWidth = c.major ? 1.7 : 1;
      ctx.globalAlpha = (0.95 - rise * 0.45) * a; ctx.stroke(); ctx.globalAlpha = 1;
    }

    /* pegged plot */
    if (peg > 0) {
      var x0 = PLOT.x - PLOT.w, x1 = PLOT.x + PLOT.w, z0 = PLOT.z - PLOT.d, z1 = PLOT.z + PLOT.d, py = PLOT.y;
      ctx.globalAlpha = peg;
      quad([x0, py, z0], [x1, py, z0], [x1, py, z1], [x0, py, z1], 'rgba(255,255,255,.14)');
      ctx.globalAlpha = 1;
      var run = [[x0, z1], [x1, z1], [x1, z0], [x0, z0], [x0, z1]], left = peg * 4;
      ctx.beginPath(); move(run[0][0], py, run[0][1]);
      for (k = 0; k < 4 && left > 0; k++, left--) { var q = Math.min(1, left); line(run[k][0] + (run[k + 1][0] - run[k][0]) * q, py, run[k][1] + (run[k + 1][1] - run[k][1]) * q); }
      ctx.strokeStyle = SAFFRON; ctx.lineWidth = 3; ctx.stroke();
      ctx.beginPath();
      [[-0.17, 1], [0.17, 1]].forEach(function (v) { move(PLOT.x + v[0], py, z1); line(PLOT.x + v[0], py, z1 - (z1 - z0) * span(peg, 0.6, 1)); });
      ctx.strokeStyle = 'rgba(255,255,255,' + 0.8 * (1 - rise) + ')'; ctx.lineWidth = 1.4; ctx.stroke();
      for (k = 0; k < 4; k++) if (peg * 4 >= k) {
        ctx.beginPath(); move(run[k][0], py, run[k][1]); line(run[k][0], py + 0.11, run[k][1]);
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
        ctx.beginPath(); ctx.arc(ox, oy, 4.5, 0, 7); ctx.fillStyle = SAFFRON; ctx.fill();
      }
    }
    if (rise > 0) blocks.forEach(function (b) { block(b, rise); });

    /* total station and its line of sight */
    var ix = -0.72, iz = 0.62, iy = ground(ix, iz), away = 1 - span(p, 1.9, 2.4);
    if (away > 0) {
      ctx.globalAlpha = away; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath();
      [[-0.05, 0.03], [0.05, 0.03], [0, -0.06]].forEach(function (f) { move(ix, iy + 0.17, iz); line(ix + f[0], iy, iz + f[1]); });
      ctx.stroke(); pr(ix, iy + 0.2, iz);
      var hx = ox, hy = oy; ctx.fillStyle = SAFFRON; ctx.fillRect(hx - 5, hy - 7, 10, 13);
      var an = calm ? -0.6 : -0.75 + Math.sin(t * 0.7) * 0.55, rr = 1.05 + 0.25 * Math.sin(t * 0.43);
      var tx = ix + Math.cos(an) * rr, tz = iz + Math.sin(an) * rr;
      pr(tx, ground(tx, tz), tz);
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(ox, oy); ctx.strokeStyle = SAFFRON; ctx.lineWidth = 1.3; ctx.stroke();
      ctx.beginPath(); ctx.arc(ox, oy, 4, 0, 7); ctx.fillStyle = '#fff'; ctx.fill();
      ctx.globalAlpha = 1;
    }

    /* drone flying its survey lines */
    var fly = 1 - span(p, 1.1, 1.6);
    if (fly > 0 && scan > 0.5) {
      var u = calm ? 0.3 : (t * 0.09) % 2, row = Math.floor(u * 4) % 4, f = (u * 4) % 1;
      var dx = (row % 2 ? 1 - 2 * f : -1 + 2 * f) * 0.7, dz = -0.6 + row * 0.3, dy = 0.78, g = 0.17;
      ctx.globalAlpha = fly * 0.75;
      ctx.beginPath();
      var cs = [[-g, -g], [g, -g], [g, g], [-g, g]];
      cs.forEach(function (v) { move(dx, dy, dz); line(dx + v[0], ground(dx + v[0], dz + v[1]), dz + v[1]); });
      cs.concat([cs[0]]).forEach(function (v, n) { (n ? line : move)(dx + v[0], ground(dx + v[0], dz + v[1]), dz + v[1]); });
      ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.globalAlpha = fly; pr(dx, dy, dz);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.4; ctx.beginPath();
      ctx.moveTo(ox - 16, oy - 6); ctx.lineTo(ox + 16, oy + 4); ctx.moveTo(ox + 16, oy - 6); ctx.lineTo(ox - 16, oy + 4); ctx.stroke();
      ctx.lineWidth = 1.6; [[-16, -7], [16, -7], [-16, 3], [16, 3]].forEach(function (v) { ctx.beginPath(); ctx.ellipse(ox + v[0], oy + v[1], 8, 2.4, 0, 0, 7); ctx.stroke(); });
      ctx.fillStyle = SAFFRON; ctx.fillRect(ox - 6, oy - 4, 12, 7);
      ctx.globalAlpha = 1;
    }
  }

  /* ---- Scroll ---- */
  var active = 0, visible = true, looping = false;
  function read() {
    var r = section.getBoundingClientRect(), room = section.offsetHeight - canvas.parentNode.offsetHeight;
    var v = clamp((canvas.parentNode.offsetTop) / room) * 3.25; // a little rest on the finished building
    target = Math.min(3, v);
    visible = r.bottom > 0 && r.top < window.innerHeight;
    var n = Math.min(3, Math.round(target));
    if (n !== active) {
      active = n;
      steps.forEach(function (s, k) { s.classList.toggle('on', k === n); });
      tabs.forEach(function (s, k) { s.classList.toggle('on', k === n); if (k === n) s.setAttribute('aria-current', 'step'); else s.removeAttribute('aria-current'); });
    }
    if (visible && !looping) { looping = true; requestAnimationFrame(loop); }
  }
  function loop(now) {
    if (!visible || document.hidden) { looping = false; return; }
    shown = calm ? Math.round(target) : shown + (target - shown) * 0.11;
    draw(now);
    if (calm) { looping = false; return; }
    requestAnimationFrame(loop);
  }
  tabs.forEach(function (b, k) {
    b.addEventListener('click', function () {
      var room = section.offsetHeight - canvas.parentNode.offsetHeight;
      var top = section.getBoundingClientRect().top + window.scrollY - document.getElementById('header').offsetHeight;
      window.scrollTo({ top: top + room * k / 3.25 + 1, behavior: calm ? 'auto' : 'smooth' });
    });
  });
  section.addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse') mx = e.clientX / window.innerWidth * 2 - 1; });
  window.addEventListener('scroll', read, { passive: true });
  document.addEventListener('visibilitychange', read);
  if ('ResizeObserver' in window) new ResizeObserver(function () { size(); read(); if (!looping) { looping = true; requestAnimationFrame(loop); } }).observe(canvas);
  size(); read();
})();
