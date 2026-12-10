/*
 * surface.js: a small hand-written WebGL point-field renderer.
 *
 * Every point owns a fixed (u, v) in the unit square. The vertex shader maps
 * that pair onto one of several parametric surfaces, so morphing between two
 * shapes is just mixing two evaluations of the same (u, v). No libraries.
 *
 *   new SurfaceField(canvas, {
 *     shapes: ['torus', 'trefoil', ...],    // names from SHAPE_IDS below
 *     onChange: function (index) {},        // called when a morph starts
 *     hold: 5200                            // ms to rest on each shape
 *   });
 */
(function () {
  'use strict';

  var SHAPE_IDS = {
    sphere: 0, torus: 1, mobius: 2, trefoil: 3, klein: 4, saddle: 5, yarn: 6, plate: 7
  };
  // Shapes that are easier to describe as point clouds than as (u, v) formulas
  // are built in JavaScript (see CUSTOM below) and uploaded as attributes aP0-aP3.
  var MAX_CUSTOM = 4;

  var VERT = [
    'precision highp float;',
    'attribute vec2 aUV;',
    'attribute float aSeed;',
    'attribute vec4 aP0;',
    'attribute vec4 aP1;',
    'attribute vec4 aP2;',
    'attribute vec4 aP3;',
    'uniform float uFrom;',
    'uniform float uTo;',
    'uniform float uMix;',
    'uniform float uTime;',
    'uniform mat3 uRot;',
    'uniform float uAspect;',
    'uniform float uScale;',
    'uniform float uPoint;',
    'uniform float uLift;',
    'varying float vDepth;',
    'varying float vTone;',
    'const float PI = 3.14159265;',
    'const float TAU = 6.28318531;',

    'float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }',

    'vec3 sphere(vec2 p) {',
    '  float th = p.x * TAU; float y = p.y * 2.0 - 1.0; float r = sqrt(max(0.0, 1.0 - y * y));',
    '  return vec3(r * cos(th), y, r * sin(th));',
    '}',
    'vec3 torus(vec2 p) {',
    '  float th = p.x * TAU; float ph = p.y * TAU;',
    '  float R = 0.70; float r = 0.32;',
    '  return vec3((R + r * cos(ph)) * cos(th), r * sin(ph), (R + r * cos(ph)) * sin(th));',
    '}',
    'vec3 mobius(vec2 p) {',
    '  float th = p.x * TAU; float w = (p.y * 2.0 - 1.0) * 0.40;',
    '  float R = 0.74 + w * cos(th * 0.5);',
    '  return vec3(R * cos(th), w * sin(th * 0.5), R * sin(th));',
    '}',
    'vec3 trefoil(vec2 p) {',
    '  float t = p.x * TAU; float s = p.y * TAU;',
    '  vec3 c  = vec3(sin(t) + 2.0 * sin(2.0 * t), cos(t) - 2.0 * cos(2.0 * t), -sin(3.0 * t));',
    '  vec3 d1 = vec3(cos(t) + 4.0 * cos(2.0 * t), -sin(t) + 4.0 * sin(2.0 * t), -3.0 * cos(3.0 * t));',
    '  vec3 d2 = vec3(-sin(t) - 8.0 * sin(2.0 * t), -cos(t) + 8.0 * cos(2.0 * t), 9.0 * sin(3.0 * t));',
    '  vec3 T = normalize(d1); vec3 B = normalize(cross(d1, d2)); vec3 N = cross(B, T);',
    '  return c * 0.29 + 0.13 * (cos(s) * N + sin(s) * B);',
    '}',
    'vec3 klein(vec2 p) {',
    '  float th = p.x * TAU; float ph = p.y * TAU; float a = 2.0;',
    '  float r = a + cos(th * 0.5) * sin(ph) - sin(th * 0.5) * sin(2.0 * ph);',
    '  return 0.34 * vec3(r * cos(th), sin(th * 0.5) * sin(ph) + cos(th * 0.5) * sin(2.0 * ph), r * sin(th));',
    '}',
    'vec3 saddle(vec2 p) {',
    '  float th = p.x * TAU; float r = sqrt(p.y);',
    '  return 1.05 * vec3(r * cos(th), 0.42 * r * r * r * cos(3.0 * th), r * sin(th));',
    '}',
    'vec3 yarn(vec2 p) {',
    '  float S = 40.0; float k = floor(p.y * S); float f = fract(p.y * S);',
    '  float a = hash(k + 1.0) * TAU; float b = acos(hash(k + 7.3) * 2.0 - 1.0);',
    '  vec3 n = vec3(sin(b) * cos(a), cos(b), sin(b) * sin(a));',
    '  vec3 e1 = normalize(cross(n, abs(n.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0)));',
    '  vec3 e2 = cross(n, e1); float t = p.x * TAU;',
    '  float rad = 0.86 + 0.05 * hash(k + 3.1) + 0.025 * (f - 0.5);',
    '  return rad * (cos(t) * e1 + sin(t) * e2) + n * 0.03 * (f - 0.5);',
    '}',
    'vec3 plate(vec2 p) {',
    '  float x = p.x * 2.0 - 1.0; float z = p.y * 2.0 - 1.0;',
    '  float h = 0.30 * sin(3.0 * PI * p.x) * sin(2.0 * PI * p.y) * cos(uTime * 2.2);',
    '  return vec3(x * 0.92, h, z * 0.92);',
    '}',

    // w > 0 marks a guitar string point; w - 1 is its position along the string.
    'vec3 custom(vec4 p) {',
    '  vec3 q = p.xyz;',
    '  if (p.w > 0.5) q.z += 0.012 * sin(PI * (p.w - 1.0)) * sin(uTime * 9.0 + q.y * 160.0);',
    '  return q;',
    '}',
    'vec3 shapeAt(float id, vec2 p) {',
    '  if (id > 12.5) return custom(aP3);',
    '  if (id > 11.5) return custom(aP2);',
    '  if (id > 10.5) return custom(aP1);',
    '  if (id > 9.5) return custom(aP0);',
    '  if (id < 0.5) return sphere(p);',
    '  if (id < 1.5) return torus(p);',
    '  if (id < 2.5) return mobius(p);',
    '  if (id < 3.5) return trefoil(p);',
    '  if (id < 4.5) return klein(p);',
    '  if (id < 5.5) return saddle(p);',
    '  if (id < 6.5) return yarn(p);',
    '  return plate(p);',
    '}',

    'void main() {',
    '  vec3 a = shapeAt(uFrom, aUV);',
    '  vec3 b = shapeAt(uTo, aUV);',
    // A sweeping morph: points further along u start a little later.
    '  float t = clamp(uMix * 1.5 - aUV.x * 0.35 - aSeed * 0.15, 0.0, 1.0);',
    '  t = t * t * (3.0 - 2.0 * t);',
    '  vec3 pos = mix(a, b, t);',
    '  float burst = sin(t * PI);',
    '  pos += (normalize(pos + 1e-4) * 0.22 + vec3(0.0, 0.08, 0.0)) * burst * (aSeed - 0.35);',
    '  pos *= 1.0 + 0.014 * sin(uTime * 1.4 + aUV.y * TAU * 2.0 + aUV.x * TAU);',
    '  vec3 r = uRot * pos * uScale;',
    '  float camera = 3.4;',
    '  float persp = 2.6 / (camera - r.z);',
    '  vec2 proj = r.xy * persp;',
    '  proj.x /= max(uAspect, 1.0); proj.y *= min(uAspect, 1.0);',
    '  gl_Position = vec4(proj.x, proj.y + uLift, 0.0, 1.0);',
    '  vDepth = clamp((r.z + 1.25) / 2.5, 0.0, 1.0);',
    '  vTone = 0.5 + 0.5 * cos(aUV.y * TAU + aUV.x * PI);',
    '  gl_PointSize = uPoint * persp * (0.75 + 0.5 * aSeed);',
    '}'
  ].join('\n');

  var FRAG = [
    'precision mediump float;',
    'uniform vec3 uColorA;',
    'uniform vec3 uColorB;',
    'uniform float uAlpha;',
    'varying float vDepth;',
    'varying float vTone;',
    'void main() {',
    '  vec2 c = gl_PointCoord - 0.5;',
    '  float d = length(c);',
    '  if (d > 0.5) discard;',
    '  float soft = smoothstep(0.5, 0.1, d);',
    '  vec3 col = mix(uColorA, uColorB, vTone * vTone);',
    '  float a = soft * uAlpha * mix(0.16, 1.0, vDepth * vDepth);',
    '  gl_FragColor = vec4(col * a, a);', // premultiplied
    '}'
  ].join('\n');

  /* ---------------------------------------------------------------
   * Point-cloud shapes. Each returns count * 4 floats (x, y, z, w),
   * sorted by x so a morph sweeps across the object.
   * --------------------------------------------------------------- */
  function rnd(a, b) { return a + Math.random() * (b - a); }
  var TAU = Math.PI * 2;

  function inPoly(x, y, poly) {
    var inside = false;
    for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      var xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  function bounds(poly) {
    var b = [Infinity, Infinity, -Infinity, -Infinity];
    poly.forEach(function (p) {
      b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]);
      b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]);
    });
    return b;
  }
  function fillPoly(poly, n, fn) {
    var b = bounds(poly), k = 0, guard = n * 60;
    while (k < n && guard-- > 0) {
      var x = rnd(b[0], b[2]), y = rnd(b[1], b[3]);
      if (inPoly(x, y, poly)) { fn(x, y); k++; }
    }
  }
  function alongPoly(poly, n, fn) {
    var lens = [], total = 0;
    for (var i = 0; i < poly.length; i++) {
      var a = poly[i], b = poly[(i + 1) % poly.length];
      var l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      lens.push(l); total += l;
    }
    for (var k = 0; k < n; k++) {
      var t = Math.random() * total, e = 0;
      while (t > lens[e] && e < lens.length - 1) { t -= lens[e]; e++; }
      var p = poly[e], q = poly[(e + 1) % poly.length], f = t / lens[e];
      fn(p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f);
    }
  }
  function pack(pts, count, opts) {
    // pad or trim to exactly `count`, then transform: rotate (in the xy-plane), scale, centre
    while (pts.length < count) pts.push(pts[(Math.random() * pts.length) | 0].slice());
    for (var i = pts.length - 1; i > 0; i--) { var j = (Math.random() * (i + 1)) | 0, t = pts[i]; pts[i] = pts[j]; pts[j] = t; }
    pts.length = count;
    var c = Math.cos(opts.rot || 0), s = Math.sin(opts.rot || 0), k = opts.scale || 1;
    var cx = opts.cx || 0, cy = opts.cy || 0;
    pts = pts.map(function (p) {
      var x = p[0] - cx, y = p[1] - cy;
      return [(x * c - y * s) * k, (x * s + y * c) * k, p[2] * k, p[3]];
    });
    pts.sort(function (a, b) { return a[0] - b[0]; });
    var out = new Float32Array(count * 4);
    pts.forEach(function (p, i) { out[i * 4] = p[0]; out[i * 4 + 1] = p[1]; out[i * 4 + 2] = p[2]; out[i * 4 + 3] = p[3]; });
    return out;
  }

  // A Jackson Rhoads (JS32-style, 24 frets), traced from a top-down plan drawing.
  // Coordinates are given in the drawing's pixels (neck to the right, centreline y = 329)
  // and converted with G(); z is the thickness axis.
  function guitar(count) {
    var P = [], n = function (f) { return Math.round(count * f); };
    var S = 700, CX = 734, CY = 329;
    function G(p) { return [(p[0] - CX) / S, (CY - p[1]) / S]; }
    function poly(list) { return list.map(G); }
    function add(px, py, z, w) { P.push([(px - CX) / S, (CY - py) / S, z, w || 0]); }
    function addU(x, y, z, w) { P.push([x, y, z, w || 0]); }
    function disc(cx, cy, r, z, m) {
      for (var i = 0; i < m; i++) { var a = rnd(0, TAU), rr = r * Math.sqrt(Math.random()); add(cx + rr * Math.cos(a), cy + rr * Math.sin(a), z); }
    }
    function ringPx(cx, cy, r, z, m) {
      for (var i = 0; i < m; i++) { var a = rnd(0, TAU); add(cx + r * Math.cos(a), cy + r * Math.sin(a), z); }
    }
    var T = 0.032;                      // half body thickness (1.75 in body)
    var i, x, a;

    // Body: the bass wing's leading edge runs straight from the neck to a far tip, its trailing
    // edge sweeps concavely into the rear V; the treble wing is shorter with a straight edge.
    var body = poly([
      [670, 296], [664, 280], [652, 269],
      [20, 43],
      [70, 78], [120, 118], [170, 165], [215, 215], [250, 260], [275, 300], [292, 330], [300, 345],
      [290, 380], [275, 425], [258, 475], [242, 520], [232, 538], [237, 541],
      [648, 392], [661, 384], [668, 368]
    ]);
    fillPoly(body, n(0.24), function (x, y) { addU(x, y, T); });
    fillPoly(body, n(0.04), function (x, y) { addU(x, y, -T); });
    alongPoly(body, n(0.10), function (x, y) { addU(x, y, rnd(-T, T)); });
    alongPoly(body, n(0.045), function (x, y) { addU(x, y, T); });

    // Neck and 24-fret fretboard: nut at x = 1203, saddles at x = 416 (one scale length)
    var NUT = 1203, SADDLE = 416, HEEL = 606, SCALE = NUT - SADDLE, FB = T + 0.014;
    function fretX(k) { return NUT - SCALE * (1 - Math.pow(2, -k / 12)); }
    function hw(px) { return 25 + (NUT - px) / (NUT - HEEL) * 8; }
    for (i = 0; i < n(0.06); i++) { x = rnd(HEEL, NUT); add(x, CY + rnd(-hw(x), hw(x)), FB); }
    for (i = 0; i < n(0.025); i++) { x = rnd(HEEL + 40, NUT); a = rnd(Math.PI, TAU); add(x, CY + hw(x) * Math.cos(a), FB - 0.004 + 0.026 * Math.sin(a)); }
    for (i = 0; i < n(0.05); i++) {
      var k = 1 + ((Math.random() * 24) | 0); x = fretX(k);
      add(x, CY + rnd(-hw(x), hw(x)), FB + 0.004);
    }
    // Shark-fin inlays
    [1, 3, 5, 7, 9, 12, 15, 17, 19, 21, 24].forEach(function (k, idx) {
      var x0 = fretX(k) + 3, x1 = fretX(k - 1) - 3, w = (x1 - x0) * (0.35 + idx * 0.045);
      var top = CY - hw(x0) + 4, bot = CY + hw(x0) - 4;
      // right triangle: vertical side on the fret, pointing toward the nut along the top edge
      for (var j = 0; j < n(0.003); j++) {
        var u = Math.random(), v = Math.random();
        if (u + v > 1) { u = 1 - u; v = 1 - v; }
        add(x0 + w * v, top + (bot - top) * u, FB + 0.002);
      }
    });

    // Pointed, drooping headstock, pitched back
    var headPx = [[1203, 304], [1222, 301], [1242, 292], [1258, 280], [1272, 271], [1447, 431], [1449, 437],
      [1440, 438], [1400, 416], [1350, 394], [1300, 374], [1255, 362], [1222, 356], [1203, 354]];
    var head = poly(headPx);
    function headZ(xu) { return FB - 0.006 - Math.max(0, xu - G([NUT, 0])[0]) * 0.21; }
    fillPoly(head, n(0.045), function (x, y) { addU(x, y, headZ(x)); });
    alongPoly(head, n(0.02), function (x, y) { addU(x, y, headZ(x) - rnd(0, 0.02)); });
    var posts = [[1275, 293], [1300, 309], [1323, 325], [1347, 341], [1372, 356], [1397, 372]];
    var nx = 0.675, ny = -0.738; // outward normal of the tuner edge (drawing pixels)
    posts.forEach(function (pp) {
      var z = headZ((pp[0] - CX) / S);
      ringPx(pp[0], pp[1], 6, z + 0.006, n(0.002));
      disc(pp[0] + nx * 36, pp[1] + ny * 36, 9, z - 0.01, n(0.002));
    });

    // Strings: saddles to nut (these vibrate in the shader), through-body behind the bridge,
    // and from the nut out to the tuner posts.
    var ST = FB + 0.012;
    for (i = 0; i < n(0.13); i++) {
      k = (Math.random() * 6) | 0;
      var sAlong = Math.random();
      x = SADDLE + (NUT - SADDLE) * sAlong;
      var yS = CY - 23 + k * 9.2, yN = CY - 18 + k * 7.2;
      add(x, yS + (yN - yS) * sAlong, ST - 0.008 * (1 - sAlong), 1 + sAlong);
    }
    for (i = 0; i < n(0.01); i++) { k = (Math.random() * 6) | 0; add(rnd(372, SADDLE), CY - 23 + k * 9.2, T + 0.006); }
    for (i = 0; i < n(0.015); i++) {
      k = (Math.random() * 6) | 0; var t = Math.random(), yN0 = CY - 18 + k * 7.2;
      var px1 = NUT + (posts[5 - k][0] - NUT) * t, py1 = yN0 + (posts[5 - k][1] - yN0) * t;
      add(px1, py1, ST + (headZ((posts[5 - k][0] - CX) / S) - ST) * t);
    }

    // Bridge (with its two posts), string-through ferrules, two humbuckers
    for (i = 0; i < n(0.016); i++) add(rnd(406, 427), rnd(298, 360), T + 0.016);
    disc(416, 284, 6, T + 0.01, n(0.002)); disc(416, 374, 6, T + 0.01, n(0.002));
    for (k = 0; k < 6; k++) disc(372, CY - 23 + k * 9.2, 3, T + 0.003, n(0.0008));
    [[440, 488], [548, 598]].forEach(function (pu) {
      for (i = 0; i < n(0.02); i++) add(rnd(pu[0], pu[1]), rnd(286, 372), T + 0.01);
      for (i = 0; i < n(0.008); i++) {
        var edge = Math.random() * 4 | 0;
        if (edge < 2) add(edge ? pu[0] - 6 : pu[1] + 6, rnd(278, 380), T + 0.006);
        else add(rnd(pu[0] - 6, pu[1] + 6), edge === 2 ? 278 : 380, T + 0.006);
      }
      for (k = 0; k < 6; k++) {
        disc(pu[0] + 12, CY - 23 + k * 9.2, 2.6, T + 0.014, n(0.0006));
        disc(pu[1] - 12, CY - 23 + k * 9.2, 2.6, T + 0.014, n(0.0006));
      }
    });

    // Triangular control plate on the treble wing: three knobs and the pickup selector
    alongPoly(poly([[322, 397], [598, 397], [272, 497]]), n(0.02), function (x, y) { addU(x, y, T + 0.003); });
    [[370, 415], [442, 415], [405, 434]].forEach(function (c) {
      disc(c[0], c[1], 11, T + 0.02, n(0.004));
      ringPx(c[0], c[1], 11, T + 0.008, n(0.002));
    });
    disc(314, 462, 6, T + 0.025, n(0.002));

    return pack(P, count, { rot: 0.2, scale: 1.02 });
  }

  // An open book with a page mid-turn (tutoring), lying in the xz-plane, y up.
  function book(count) {
    var P = [], n = function (f) { return Math.round(count * f); };
    function add(x, y, z) { P.push([x, y, z, 0]); }
    var W = 0.84, D = 0.58;
    function h(x) { return 0.2 * Math.pow(Math.sin(Math.PI * 0.86 * Math.min(1, Math.abs(x) / W)), 0.7) + 0.01; }
    var i, x, z;
    for (i = 0; i < n(0.34); i++) { x = rnd(-W, W); z = rnd(-D, D); add(x, h(x), z); }
    // lines of "text": rows of points with gaps between words
    var rows = 13, k = 0, guard = n(0.26) * 8;
    while (k < n(0.26) && guard-- > 0) {
      var r = (Math.random() * rows) | 0, side = Math.random() < 0.5 ? -1 : 1;
      x = side * rnd(0.09, W - 0.09);
      if (r === 0 && Math.abs(x) > 0.5) continue;
      if (((Math.abs(x) * 8.3 + r * 0.61 + (side > 0 ? 0.3 : 0)) % 1) > 0.76) continue;
      z = -D + 0.08 + r * (2 * D - 0.16) / (rows - 1) + rnd(-0.008, 0.008);
      add(x, h(x) + 0.012, z); k++;
    }
    // page block edges and cover
    for (i = 0; i < n(0.08); i++) { var s = Math.random() < 0.5 ? -1 : 1; x = s * W; add(x, rnd(-0.06, h(x)), rnd(-D, D)); }
    for (i = 0; i < n(0.06); i++) { x = rnd(-W, W); add(x, rnd(-0.06, h(x)), (Math.random() < 0.5 ? -D : D)); }
    for (i = 0; i < n(0.12); i++) add(rnd(-W - 0.05, W + 0.05), -0.07, rnd(-D - 0.04, D + 0.04));
    // a page mid-turn, curling over from the right
    for (i = 0; i < n(0.14); i++) {
      var a = Math.random(), phi = 1.35 - 0.75 * a;
      add(W * a * Math.cos(phi) * 0.98, 0.02 + W * a * Math.sin(phi) * 0.98, rnd(-D, D));
    }
    return pack(P, count, { scale: 1.02, cy: 0.12 });
  }

  // A dumbbell with three plates a side (the gym), along the x-axis.
  function dumbbell(count) {
    var P = [], n = function (f) { return Math.round(count * f); };
    function add(x, y, z) { P.push([x, y, z, 0]); }
    function ring(x0, x1, r0, r1, m, faces) {
      // m points: rims on the outside, filled annuli on the two faces
      for (var i = 0; i < m; i++) {
        var a = rnd(0, TAU), x, r;
        if (Math.random() < (faces ? 0.35 : 1)) { x = rnd(x0, x1); r = r1; }
        else { x = Math.random() < 0.5 ? x0 : x1; r = Math.sqrt(rnd(r0 * r0, r1 * r1)); }
        add(x, r * Math.cos(a), r * Math.sin(a));
      }
    }
    var i, a, x;
    // knurled handle
    for (i = 0; i < n(0.15); i++) {
      x = rnd(-0.40, 0.40); a = rnd(0, TAU);
      var rr = 0.05 + (Math.abs(x) < 0.3 && ((x * 60 + a * 3) % 1 + 1) % 1 < 0.5 ? 0.004 : 0);
      add(x, rr * Math.cos(a), rr * Math.sin(a));
    }
    var plates = [[0.44, 0.075, 0.43], [0.525, 0.075, 0.36], [0.61, 0.065, 0.29]];
    var total = plates.reduce(function (t, p) { return t + p[2]; }, 0);
    [-1, 1].forEach(function (s) {
      ring(s * 0.405, s * 0.435, 0.05, 0.075, n(0.02), true);            // inner collar
      plates.forEach(function (p) {
        var x0 = s * p[0], x1 = s * (p[0] + p[1]);
        ring(Math.min(x0, x1), Math.max(x0, x1), 0.06, p[2], n(0.33 * p[2] / total), true);
        // raised lip on the outer face
        for (var j = 0; j < n(0.018 * p[2] / total * 3); j++) { a = rnd(0, TAU); add(s > 0 ? Math.max(x0, x1) + 0.004 : Math.min(x0, x1) - 0.004, p[2] * 0.82 * Math.cos(a), p[2] * 0.82 * Math.sin(a)); }
      });
      ring(s * 0.675, s * 0.725, 0.05, 0.07, n(0.025), true);             // outer collar
    });
    return pack(P, count, { rot: 0.32, scale: 1.18 });
  }

  var CUSTOM = { guitar: guitar, book: book, dumbbell: dumbbell };
  // Flat objects read best face-on, so they sway instead of spinning all the way round.
  var FLAT = { guitar: true };
  // Long objects shrink a little on narrow screens so they stay in frame.
  var NARROW_SCALE = { guitar: 0.88, dumbbell: 0.9 };

  function compile(gl, type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      var log = gl.getShaderInfoLog(s);
      gl.deleteShader(s);
      throw new Error(log);
    }
    return s;
  }

  function hexToRgb(hex, fallback) {
    var m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
    if (!m) return fallback;
    var n = parseInt(m[1], 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }

  // Row-major 3x3 rotation R = Rx(pitch) * Ry(yaw), packed column-major for GL.
  function rotation(yaw, pitch) {
    var cy = Math.cos(yaw), sy = Math.sin(yaw), cx = Math.cos(pitch), sx = Math.sin(pitch);
    return new Float32Array([
      cy, sx * sy, -cx * sy,
      0, cx, sx,
      sy, -sx * cy, cx * cy
    ]);
  }

  function SurfaceField(canvas, opts) {
    opts = opts || {};
    this.canvas = canvas;
    var names = opts.shapes || ['torus'];
    this.onChange = opts.onChange || function () {};
    this.hold = opts.hold || 5200;
    this.lift = opts.lift || 0;
    this.morphMs = opts.morph || 1900;
    this.reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    var gl = canvas.getContext('webgl', { antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: 'low-power' });
    if (!gl) throw new Error('WebGL unavailable');
    this.gl = gl;

    var prog = gl.createProgram();
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    this.prog = prog;

    // Points: a (u, v) grid, slightly jittered so the lattice reads as texture, not a mesh.
    var small = Math.min(window.innerWidth, window.innerHeight) < 700;
    var NU = small ? 150 : 210, NV = small ? 60 : 84;
    var count = NU * NV;
    var uv = new Float32Array(count * 2);
    var seed = new Float32Array(count);
    var k = 0;
    for (var i = 0; i < NU; i++) {
      for (var j = 0; j < NV; j++) {
        var r1 = Math.random(), r2 = Math.random();
        uv[k * 2] = (i + 0.5 + (r1 - 0.5) * 0.35) / NU;
        uv[k * 2 + 1] = (j + 0.5 + (r2 - 0.5) * 0.35) / NV;
        seed[k] = Math.random();
        k++;
      }
    }
    this.count = count;
    this._attr('aUV', uv, 2);
    this._attr('aSeed', seed, 1);

    var self = this, slot = 0;
    this.flat = names.map(function (name) { return !!FLAT[name]; });
    this.narrowScale = names.map(function (name) { return NARROW_SCALE[name] || 1; });
    this.scaleNow = 1;
    this.shapes = names.map(function (name) {
      if (CUSTOM[name] && slot < MAX_CUSTOM) {
        self._attr('aP' + slot, CUSTOM[name](count), 4);
        return 10 + slot++;
      }
      return SHAPE_IDS[name] || 0;
    });

    var uniforms = ['uLift', 'uFrom', 'uTo', 'uMix', 'uTime', 'uRot', 'uAspect', 'uScale', 'uPoint', 'uColorA', 'uColorB', 'uAlpha'];
    this.u = {};
    for (var n = 0; n < uniforms.length; n++) this.u[uniforms[n]] = gl.getUniformLocation(prog, uniforms[n]);

    gl.enable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);

    // State
    this.index = 0;
    this.from = this.shapes[0];
    this.to = this.shapes[0];
    this.mix = 1;
    this.morphStart = -1;
    this.lastSwitch = performance.now();
    this.yaw = 0.6; this.pitch = 0.42;
    this.vYaw = 0; this.vPitch = 0;
    this.hoverX = 0; this.hoverY = 0;
    this.scrollTilt = 0;
    this.dragging = false;
    this.visible = true;
    this.t0 = performance.now();
    this.running = false;

    this.readTheme();
    this.resize();
    this._bind();
    this.onChange(0);
    if (this.reduced) this.draw(performance.now());
    else this.start();
  }

  SurfaceField.prototype._attr = function (name, data, size) {
    var gl = this.gl;
    var loc = gl.getAttribLocation(this.prog, name);
    if (loc < 0) return;
    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
  };

  SurfaceField.prototype.readTheme = function () {
    var cs = getComputedStyle(this.canvas);
    this.dark = document.documentElement.getAttribute('data-theme') === 'dark';
    this.colorA = hexToRgb(cs.getPropertyValue('--gl-a'), [0.04, 0.36, 0.36]);
    this.colorB = hexToRgb(cs.getPropertyValue('--gl-b'), [0.36, 0.36, 0.04]);
    if (this.reduced) this.draw(performance.now());
  };

  SurfaceField.prototype.resize = function () {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.max(1, Math.round(this.canvas.clientWidth * dpr));
    var h = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.dpr = dpr;
    this.gl.viewport(0, 0, w, h);
    if (this.reduced) this.draw(performance.now());
  };

  SurfaceField.prototype.goTo = function (i) {
    var n = this.shapes.length;
    i = ((i % n) + n) % n;
    if (i === this.index && this.mix >= 1) return;
    // If a morph is in flight, start the next one from where the points are heading.
    this.from = this.mix >= 0.5 ? this.to : this.from;
    this.to = this.shapes[i];
    this.index = i;
    this.mix = 0;
    this.morphStart = performance.now();
    this.lastSwitch = this.morphStart;
    this.onChange(i);
    if (this.reduced) { this.mix = 1; this.from = this.to; this.draw(performance.now()); }
    else this.start();
  };

  SurfaceField.prototype.next = function () { this.goTo(this.index + 1); };
  SurfaceField.prototype.prev = function () { this.goTo(this.index - 1); };

  SurfaceField.prototype._bind = function () {
    var self = this, c = this.canvas;
    var startX = 0, startY = 0, lastX = 0, lastY = 0, moved = 0, lastT = 0;

    c.addEventListener('pointerdown', function (e) {
      self.dragging = true; moved = 0;
      startX = lastX = e.clientX; startY = lastY = e.clientY; lastT = performance.now();
      try { c.setPointerCapture(e.pointerId); } catch (err) {}
      c.classList.add('is-dragging');
    });
    c.addEventListener('pointermove', function (e) {
      var rect = c.getBoundingClientRect();
      self.hoverX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      self.hoverY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      if (!self.dragging) return;
      var dx = e.clientX - lastX, dy = e.clientY - lastY;
      var now = performance.now(), dt = Math.max(16, now - lastT);
      moved += Math.abs(dx) + Math.abs(dy);
      self.yaw += dx * 0.008;
      self.pitch = Math.max(-1.3, Math.min(1.3, self.pitch + dy * 0.006));
      self.vYaw = dx * 0.008 / dt * 16;
      self.vPitch = dy * 0.006 / dt * 16;
      lastX = e.clientX; lastY = e.clientY; lastT = now;
      if (self.reduced) self.draw(now);
    });
    function end(e) {
      if (!self.dragging) return;
      self.dragging = false;
      c.classList.remove('is-dragging');
      if (moved < 6 && e.type === 'pointerup') self.next();
      self.lastSwitch = performance.now();
    }
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
    c.addEventListener('pointerleave', function () { self.hoverX = 0; self.hoverY = 0; });

    if ('ResizeObserver' in window) {
      new ResizeObserver(function () { self.resize(); }).observe(c);
    } else {
      window.addEventListener('resize', function () { self.resize(); });
    }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        self.visible = entries[0].isIntersecting;
        if (self.visible && !self.reduced) self.start();
      }).observe(c);
    }
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && !self.reduced) self.start();
    });
    window.addEventListener('scroll', function () {
      self.scrollTilt = Math.min(window.scrollY, 1200) * 0.0011;
    }, { passive: true });
    document.addEventListener('themechange', function () { self.readTheme(); });
  };

  SurfaceField.prototype.start = function () {
    if (this.running) return;
    this.running = true;
    var self = this;
    function frame(now) {
      if (!self.visible || document.hidden) { self.running = false; return; }
      self.step(now);
      self.draw(now);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  };

  SurfaceField.prototype.step = function (now) {
    if (this.morphStart >= 0) {
      this.mix = Math.min(1, (now - this.morphStart) / this.morphMs);
      if (this.mix >= 1) { this.from = this.to; this.morphStart = -1; }
    }
    if (!this.dragging && this.flat[this.index]) {
      var t = (now - this.t0) / 1000;
      var target = Math.round(this.yaw / (Math.PI * 2)) * Math.PI * 2 + 0.38 * Math.sin(t * 0.5);
      this.yaw += (target - this.yaw) * 0.03 + this.vYaw;
      this.vYaw *= 0.9;
      this.pitch += (0.12 - this.pitch) * 0.03;
      if (this.shapes.length > 1 && this.morphStart < 0 && now - this.lastSwitch > this.hold) this.next();
    } else if (!this.dragging) {
      this.yaw += 0.0026 + this.vYaw;
      this.pitch += this.vPitch;
      this.vYaw *= 0.94; this.vPitch *= 0.9;
      // ease pitch back toward a pleasant three-quarter view
      this.pitch += (0.42 - this.pitch) * 0.012;
      if (this.shapes.length > 1 && this.morphStart < 0 && now - this.lastSwitch > this.hold) this.next();
    }
  };

  SurfaceField.prototype.draw = function (now) {
    var gl = this.gl, u = this.u;
    var time = (now - this.t0) / 1000;
    var w = this.canvas.width, h = this.canvas.height;
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (this.dark) gl.blendFunc(gl.ONE, gl.ONE);
    else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    gl.uniform1f(u.uFrom, this.from);
    gl.uniform1f(u.uTo, this.to);
    gl.uniform1f(u.uMix, this.mix);
    gl.uniform1f(u.uTime, this.reduced ? 0.4 : time);
    gl.uniformMatrix3fv(u.uRot, false, rotation(this.yaw + this.hoverX * 0.12, this.pitch + this.hoverY * 0.08 + this.scrollTilt));
    gl.uniform1f(u.uAspect, w / h);
    var narrow = this.canvas.clientWidth < 520;
    var targetScale = narrow ? this.narrowScale[this.index] : 1;
    this.scaleNow += (targetScale - this.scaleNow) * (this.reduced ? 1 : 0.06);
    gl.uniform1f(u.uScale, this.scaleNow);
    gl.uniform1f(u.uPoint, (this.dark ? 3.0 : 3.5) * Math.min(w, h) / 560);
    gl.uniform3fv(u.uColorA, this.colorA);
    gl.uniform3fv(u.uColorB, this.colorB);
    gl.uniform1f(u.uAlpha, this.dark ? 0.55 : 0.8);
    gl.uniform1f(u.uLift, this.lift);
    gl.drawArrays(gl.POINTS, 0, this.count);
  };

  window.SurfaceField = SurfaceField;
})();
