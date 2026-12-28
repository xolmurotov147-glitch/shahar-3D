import * as THREE from 'three';
const $ = id => document.getElementById(id);
const socket = io();
const renderer = new THREE.WebGLRenderer({ powerPreference: 'high-performance' });
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65, 1, .5, 500);
scene.background = new THREE.Color();
scene.fog = new THREE.Fog(0, 60, 220);
// Night: moonlight from the sky plus a fixed pool of headlight spotlights (cheap for phones)
const moonLight = new THREE.DirectionalLight(0xa9c4ff, 1.1); moonLight.position.set(-50, 60, -60);
scene.add(moonLight, new THREE.HemisphereLight(0x50689c, 0x2a2420, .8));
scene.background.set(0x0b1530); scene.fog.color.set(0x0b1530);
const moon = new THREE.Mesh(new THREE.SphereGeometry(4, 20, 14), new THREE.MeshBasicMaterial({ color: 0xf4f1dc, fog: false }));
scene.add(moon);
const beams = [0, 1].map(() => { const l = new THREE.SpotLight(0xfff1c4, 60, 45, .55, .6, 1); scene.add(l, l.target); return l; });
const mats = new Map();
const mat = c => mats.get(c) ?? mats.set(c, new THREE.MeshLambertMaterial({ color: c })).get(c);
const glow = c => new THREE.MeshBasicMaterial({ color: c });
const lampFront = glow(0xfff6cf), lampBack = glow(0xff3428);
function mesh(geo, color, x, y, z, parent = scene) {
  const m = new THREE.Mesh(geo, mat(color)); m.position.set(x, y, z); parent.add(m); return m;
}
const box = (w, h, d, color, x, y, z, p) => mesh(new THREE.BoxGeometry(w, h, d), color, x, y, z, p);

// City: 10×10 blocks, roads every 40 m
box(410, 1, 410, 0x3d4148, 0, -.5, 0);
const walls = [], unit = new THREE.BoxGeometry(1, 1, 1), o = new THREE.Object3D();
const houses = new THREE.InstancedMesh(unit, mat(0xffffff), 100);
let n = 0;
for (let i = -5; i < 5; i++) for (let j = -5; j < 5; j++) {
  const x = i * 40 + 20, z = j * 40 + 20, seed = Math.abs(i * 7 + j * 13);
  box(31, .2, 31, seed % 6 ? 0xb9ab8f : 0x5f8f4e, x, .05, z);
  if (seed % 6 === 0) {
    for (const [a, b] of [[-9, -9], [9, -9], [-9, 9], [9, 9]]) mesh(new THREE.ConeGeometry(2.5, 7, 6), 0x2f6b3a, x + a, 3.5, z + b);
    continue;
  }
  const h = 6 + seed % 5 * 4;
  o.position.set(x, h / 2, z); o.scale.set(22, h, 22); o.updateMatrix();
  houses.setMatrixAt(n, o.matrix);
  houses.setColorAt(n++, new THREE.Color([0xd8b77a, 0xe8dcc0, 0xc98f65, 0xa9bcc9][seed % 4]));
  walls.push({ x, z });
  if (seed % 4 === 1) mesh(new THREE.SphereGeometry(6, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0x17a2a4, x, h, z);
}
houses.count = n; scene.add(houses);
const marks = new THREE.InstancedMesh(unit, mat(0xf7f3e8), 900);
let m = 0;
for (let k = -4; k <= 4; k++) for (let t = -196; t < 200; t += 8) for (const flip of [false, true]) {
  o.position.set(flip ? t : k * 40, .02, flip ? k * 40 : t); o.scale.set(flip ? 3 : .2, .02, flip ? .2 : 3); o.updateMatrix();
  marks.setMatrixAt(m++, o.matrix);
}
marks.count = m; scene.add(marks);

function makePerson(name) {
  const g = new THREE.Group(), limbs = [];
  const skin = 0xd9a47c;
  box(.66, .75, .36, 0x1f5aa6, 0, 1.2, 0, g);      // shirt
  box(.68, .12, .38, 0x3a2a1c, 0, .82, 0, g);      // belt
  box(.18, .12, .18, skin, 0, 1.63, 0, g);         // neck
  box(.42, .42, .42, skin, 0, 1.88, 0, g);         // head
  box(.46, .12, .46, 0x2a1d14, 0, 2.1, 0, g);      // hair
  box(.38, .14, .38, 0x14161c, 0, 2.22, 0, g);     // cap
  for (const x of [-.09, .09]) box(.07, .06, .02, 0x14161c, x, 1.92, .22, g); // eyes
  for (const [x, y, leg] of [[-.18, .8, true], [.18, .8, true], [-.45, 1.54, false], [.45, 1.54, false]]) {
    const pivot = new THREE.Group(); pivot.position.set(x, y, 0); g.add(pivot); limbs.push(pivot);
    if (leg) {
      box(.26, .66, .28, 0x2b2b33, 0, -.33, 0, pivot);
      box(.28, .14, .42, 0x111114, 0, -.73, .07, pivot);
    } else {
      box(.2, .55, .24, 0x1f5aa6, 0, -.24, 0, pivot);
      box(.17, .2, .2, skin, 0, -.62, 0, pivot);
    }
  }
  const c = document.createElement('canvas'); c.width = 256; c.height = 48;
  const ctx = c.getContext('2d');
  ctx.font = 'bold 30px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#000'; ctx.lineWidth = 4; ctx.strokeText(name, 128, 34); ctx.fillText(name, 128, 34);
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c) }));
  tag.scale.set(3, .56, 1); tag.position.y = 2.7; g.add(tag);
  g.userData.limbs = limbs; scene.add(g); return g;
}
const tyre = new THREE.CylinderGeometry(.46, .46, .34, 14).rotateZ(Math.PI / 2);
const hub = new THREE.CylinderGeometry(.22, .22, .36, 8).rotateZ(Math.PI / 2);
function makeCar(i) {
  const g = new THREE.Group(), paint = [0xf7f3e8, 0xc0392b, 0x17a2a4, 0xe0a526][i % 4];
  const glass = 0x35536e, dark = 0x1b1d22;
  box(2, .5, 4, paint, 0, .75, 0, g);               // body
  box(1.9, .18, 1.2, paint, 0, 1.08, 1.3, g);       // hood
  box(1.9, .25, .8, paint, 0, 1.12, -1.55, g);      // trunk
  box(1.7, .55, 1.8, glass, 0, 1.45, -.3, g);       // windows
  box(1.8, .14, 1.6, paint, 0, 1.8, -.35, g);       // roof
  for (const x of [-.87, .87]) box(.08, .55, .12, paint, x, 1.45, -.3, g); // pillars
  for (const z of [-2.05, 2.05]) box(2.06, .24, .18, dark, 0, .6, z, g);   // bumpers
  box(.8, .2, .06, dark, 0, .84, 2.02, g);          // grille
  for (const x of [-1.1, 1.1]) box(.22, .16, .12, dark, x, 1.3, .65, g);   // mirrors
  for (const x of [-.7, .7]) {
    box(.4, .2, .08, 0, x, .86, 2.02, g).material = lampFront;
    box(.4, .18, .08, 0, x, .86, -2.02, g).material = lampBack;
  }
  for (const x of [-1, 1]) for (const z of [-1.3, 1.3]) {
    mesh(tyre, 0x0e0f12, x, .46, z, g); mesh(hub, 0xb9bec6, x, .46, z, g);
  }
  scene.add(g); return g;
}
const swing = (g, a) => g.userData.limbs.forEach((l, i) => l.rotation.x = (i === 0 || i === 3 ? a : -a));

let me = null, mine = null, yaw = 0, pitch = .35, vy = 0, speed = 0, sent = 0, lastDrag = 0;
const pos = new THREE.Vector3(), others = new Map(), cars = [], keys = {}, joy = { x: 0, y: 0 };
let facing = 0;

function auth(create) {
  const name = $('name').value.trim();
  $('error').textContent = 'Connecting…';
  socket.emit('auth', { name, pass: $('pass').value, create }, r => {
    if (r.error) return $('error').textContent = r.error;
    pos.set(r.x, 0, r.z);
    me = { id: r.id, name, car: null }; mine = makePerson(name);
    $('login').hidden = true; $('hud').hidden = false; document.activeElement.blur();
  });
}
$('signin').onclick = () => auth(false);
$('signup').onclick = () => auth(true);

socket.on('state', s => {
  s.cars.forEach(c => {
    const g = cars[c.id] ??= makeCar(c.id);
    g.userData.net = c;
  });
  const seen = new Set();
  for (const p of s.players) {
    if (p.id === me?.id) continue;
    if (!me) continue;
    seen.add(p.id);
    let g = others.get(p.id);
    if (!g) { g = makePerson(p.name); g.position.set(p.x, p.y, p.z); others.set(p.id, g); }
    g.userData.net = p;
  }
  for (const [id, g] of others) if (!seen.has(id)) { scene.remove(g); others.delete(id); }
  if (me) $('info').textContent = `${me.name}, ${s.players.length} online`;
});
socket.on('fix', p => { pos.x = p.x; pos.z = p.z; speed = 0; });
socket.on('disconnect', () => { if (me) { alert('Connection lost. Sign in again.'); location.reload(); } });
socket.on('chat', m => {
  const line = document.createElement('div');
  line.textContent = m.name ? `${m.name}: ${m.text}` : m.text;
  $('log').append(line);
  while ($('log').children.length > 6) $('log').firstChild.remove();
});

function toggleCar() {
  if (!me) return;
  socket.emit('car', r => {
    if (r.x !== undefined) pos.set(r.x, 0, r.z);
    me.car = r.car; speed = 0; vy = 0;
    if (r.car !== null) facing = r.r;
    mine.visible = r.car === null; driveUI();
  });
}
function driveUI() {
  const driving = me?.car != null;
  document.querySelectorAll('.drive').forEach(b => b.style.visibility = driving ? 'visible' : 'hidden');
  $('jump').disabled = $('run').disabled = driving;
}
driveUI();

const toggleMenu = () => { if (me) { $('menu').hidden = !$('menu').hidden; document.exitPointerLock?.(); for (const k in keys) keys[k] = false; } };
$('menuBtn').onclick = $('resume').onclick = toggleMenu;
$('logout').onclick = () => { me = null; location.reload(); };

addEventListener('keydown', e => {
  if (!me) return;
  if (document.activeElement === $('msg')) {
    if (e.code === 'Enter') { socket.emit('chat', $('msg').value); $('msg').value = ''; $('msg').blur(); }
    if (e.code === 'Escape') $('msg').blur();
    return;
  }
  if (e.code === 'Escape') return toggleMenu();
  if (e.code === 'Enter') { e.preventDefault(); return $('msg').focus(); }
  if ((e.code === 'KeyF' || e.code === 'KeyE') && !e.repeat) toggleCar();
  if (e.code === 'Space') e.preventDefault();
  keys[e.code] = true;
});
addEventListener('keyup', e => keys[e.code] = false);
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

document.querySelectorAll('#pad button').forEach(b => {
  b.onpointerdown = e => { b.setPointerCapture(e.pointerId); if (b.hasAttribute('data-car')) toggleCar(); else keys[b.dataset.key] = true; };
  b.onpointerup = b.onpointercancel = () => { if (b.dataset.key) keys[b.dataset.key] = false; };
});
let stickId = null;
const stick = $('stick');
function moveStick(e) {
  if (e.pointerId !== stickId) return;
  const r = stick.getBoundingClientRect();
  let x = (e.clientX - r.left - 60) / 45, y = -(e.clientY - r.top - 60) / 45;
  const l = Math.max(1, Math.hypot(x, y)); joy.x = x / l; joy.y = y / l;
  $('knob').style.transform = `translate(${joy.x * 38}px,${-joy.y * 38}px)`;
}
stick.onpointerdown = e => { stickId = e.pointerId; stick.setPointerCapture(stickId); moveStick(e); };
stick.onpointermove = moveStick;
stick.onpointerup = stick.onpointercancel = () => { stickId = null; joy.x = joy.y = 0; $('knob').style.transform = ''; };

const cv = renderer.domElement;
let dragId = null, lx = 0, ly = 0;
const look = (dx, dy) => { yaw -= dx * .005; pitch = Math.max(.05, Math.min(1.2, pitch + dy * .004)); lastDrag = performance.now(); };
cv.onpointerdown = e => {
  if (e.pointerType === 'mouse') cv.requestPointerLock?.();
  dragId = e.pointerId; lx = e.clientX; ly = e.clientY; cv.setPointerCapture(e.pointerId);
};
cv.onpointermove = e => {
  if (document.pointerLockElement === cv) return look(e.movementX, e.movementY);
  if (e.pointerId !== dragId) return;
  look(e.clientX - lx, e.clientY - ly); lx = e.clientX; ly = e.clientY;
};
cv.onpointerup = cv.onpointercancel = () => dragId = null;

function quality(q) {
  renderer.setPixelRatio({ low: .7, medium: 1, high: Math.min(devicePixelRatio, 2) }[q]);
  scene.fog.far = { low: 130, medium: 220, high: 380 }[q];
  camera.far = scene.fog.far + 20; resize();
  try { localStorage.setItem('quality', q); } catch {}
}
function resize() { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize);
let q = matchMedia('(pointer:coarse)').matches ? 'low' : 'high';
try { q = localStorage.getItem('quality') || q; } catch {}
$('quality').value = q; quality(q);
$('quality').onchange = e => quality(e.target.value);

const blocked = (x, z, r) => Math.abs(x) > 198 || Math.abs(z) > 198 || walls.some(w => Math.abs(x - w.x) < 11 + r && Math.abs(z - w.z) < 11 + r);
const angle = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
let last = performance.now();

renderer.setAnimationLoop(now => {
  const dt = Math.min((now - last) / 1000, .05); last = now;
  const smooth = Math.min(1, dt * 12);
  if (me) {
    const active = $('menu').hidden;
    const ix = active ? Math.max(-1, Math.min(1, joy.x + !!keys.KeyD - !!keys.KeyA)) : 0;
    const iy = active ? Math.max(-1, Math.min(1, joy.y + !!keys.KeyW - !!keys.KeyS)) : 0;
    if (me.car === null) {
      const v = keys.ShiftLeft || keys.ShiftRight ? 9 : 4.5, l = Math.max(1, Math.hypot(ix, iy));
      const mx = (-Math.sin(yaw) * iy + Math.cos(yaw) * ix) / l, mz = (-Math.cos(yaw) * iy - Math.sin(yaw) * ix) / l;
      const nx = pos.x + mx * v * dt, nz = pos.z + mz * v * dt;
      if (!blocked(nx, pos.z, .4)) pos.x = nx;
      if (!blocked(pos.x, nz, .4)) pos.z = nz;
      if (active && keys.Space && pos.y === 0) vy = 6;
      vy -= 18 * dt; pos.y = Math.max(0, pos.y + vy * dt); if (!pos.y) vy = 0;
      if (mx || mz) facing = Math.atan2(mx, mz);
      swing(mine, mx || mz ? Math.sin(now * .002 * v) * .7 : 0);
    } else {
      speed += iy * 14 * dt; speed *= 1 - dt * (iy ? .3 : 1.5);
      speed = Math.max(-7, Math.min(24, speed));
      facing -= ix * 1.8 * dt * Math.max(-1, Math.min(1, speed / 8));
      const nx = pos.x + Math.sin(facing) * speed * dt, nz = pos.z + Math.cos(facing) * speed * dt;
      if (blocked(nx, nz, 1.5)) speed = 0; else { pos.x = nx; pos.z = nz; }
      if (now - lastDrag > 1500) yaw = angle(yaw, facing + Math.PI, dt * 3);
    }
    mine.position.copy(pos); mine.rotation.y = facing;
    if (now - sent > 66) { sent = now; socket.volatile.emit('move', { x: pos.x, y: pos.y, z: pos.z, r: facing }); }
    const d = me.car === null ? 7 : 11, flat = Math.cos(pitch) * d;
    camera.position.set(pos.x + Math.sin(yaw) * flat, pos.y + 1.5 + Math.sin(pitch) * d, pos.z + Math.cos(yaw) * flat);
    camera.lookAt(pos.x, pos.y + 1.5, pos.z);
  } else {
    camera.position.set(Math.sin(now * .00005) * 90, 45, Math.cos(now * .00005) * 90); camera.lookAt(0, 0, 0);
  }
  for (const g of others.values()) {
    const p = g.userData.net, moving = Math.hypot(p.x - g.position.x, p.z - g.position.z) > .1;
    g.position.lerp(p, smooth); g.rotation.y = angle(g.rotation.y, p.r, smooth);
    g.visible = p.car === null; swing(g, moving ? Math.sin(now * .012) * .7 : 0);
  }
  cars.forEach((g, i) => {
    const c = g.userData.net;
    if (me?.car === i) { g.position.set(pos.x, 0, pos.z); g.rotation.y = facing; return; }
    g.position.x += (c.x - g.position.x) * smooth; g.position.z += (c.z - g.position.z) * smooth;
    g.rotation.y = angle(g.rotation.y, c.r, smooth);
  });
  moon.position.copy(camera.position).add(moonLight.position);
  const eye = me ? pos : camera.position;
  const near = cars.filter(Boolean).sort((a, b) => a.position.distanceToSquared(eye) - b.position.distanceToSquared(eye));
  beams.forEach((l, i) => {
    const c = near[i]; if (!c) return;
    const fx = Math.sin(c.rotation.y), fz = Math.cos(c.rotation.y);
    l.position.set(c.position.x + fx * 2.2, 1.1, c.position.z + fz * 2.2);
    l.target.position.set(c.position.x + fx * 14, 0, c.position.z + fz * 14);
  });
  renderer.render(scene, camera);
});
