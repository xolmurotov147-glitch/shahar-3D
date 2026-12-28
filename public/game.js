import * as THREE from 'three';
const $ = id => document.getElementById(id);
const socket = io();
const renderer = new THREE.WebGLRenderer({ powerPreference: 'high-performance' });
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65, 1, .5, 500);
scene.background = new THREE.Color();
scene.fog = new THREE.Fog(0, 60, 220);
const sun = new THREE.DirectionalLight(0xfff0d0, 2), sky = new THREE.HemisphereLight(0xbfd9ff, 0x8a7350, 1.2);
scene.add(sun, sky);

const mat = c => new THREE.MeshLambertMaterial({ color: c });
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
for (let k = -4; k <= 4; k++) for (let t = -196; t < 200; t += 8) {
  box(.2, .02, 3, 0xf7f3e8, k * 40, .02, t); box(3, .02, .2, 0xf7f3e8, t, .02, k * 40);
}

function makePerson(name) {
  const g = new THREE.Group(), limbs = [];
  box(.7, .8, .4, 0x123a6b, 0, 1.2, 0, g);
  box(.45, .45, .45, 0xd9a47c, 0, 1.85, 0, g);
  box(.5, .18, .5, 0x111111, 0, 2.15, 0, g);
  for (const [x, y, c] of [[-.2, .8, 0x2b2b33], [.2, .8, 0x2b2b33], [-.48, 1.55, 0xd9a47c], [.48, 1.55, 0xd9a47c]]) {
    const pivot = new THREE.Group(); pivot.position.set(x, y, 0); g.add(pivot); limbs.push(pivot);
    box(.24, .8, .28, c, 0, -.4, 0, pivot);
  }
  const c = document.createElement('canvas'); c.width = 256; c.height = 48;
  const ctx = c.getContext('2d');
  ctx.font = 'bold 30px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#000'; ctx.lineWidth = 4; ctx.strokeText(name, 128, 34); ctx.fillText(name, 128, 34);
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c) }));
  tag.scale.set(3, .56, 1); tag.position.y = 2.7; g.add(tag);
  g.userData.limbs = limbs; scene.add(g); return g;
}
function makeCar(i) {
  const g = new THREE.Group(), color = [0xf7f3e8, 0xc0392b, 0x17a2a4, 0x222831][i % 4];
  box(2, .6, 4, color, 0, .75, 0, g); box(1.8, .6, 2, color, 0, 1.3, -.2, g);
  box(1.82, .4, 1.6, 0x5d7f99, 0, 1.35, -.2, g);
  for (const x of [-1, 1]) for (const z of [-1.3, 1.3]) box(.3, .8, .8, 0x15161a, x, .4, z, g);
  scene.add(g); return g;
}
const swing = (g, a) => g.userData.limbs.forEach((l, i) => l.rotation.x = (i === 0 || i === 3 ? a : -a));

let me = null, mine = null, offset = 0, yaw = 0, pitch = .35, vy = 0, speed = 0, sent = 0, lastDrag = 0;
const pos = new THREE.Vector3(), others = new Map(), cars = [], keys = {}, joy = { x: 0, y: 0 };
let facing = 0;

function auth(create) {
  const name = $('name').value.trim();
  $('error').textContent = 'Connecting…';
  socket.emit('auth', { name, pass: $('pass').value, create }, r => {
    if (r.error) return $('error').textContent = r.error;
    offset = r.time - Date.now(); pos.set(r.x, 0, r.z);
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
const day = new THREE.Color(0x9fd0ee), night = new THREE.Color(0x0b1530);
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
  // 10-minute day shared through server time
  const a = (Date.now() + offset) % 600000 / 600000 * Math.PI * 2, light = Math.max(0, Math.min(1, Math.sin(a) + .5));
  sun.position.set(Math.cos(a) * 100, Math.sin(a) * 100, 40);
  sun.intensity = 2 * light; sky.intensity = .35 + light;
  scene.background.lerpColors(night, day, light); scene.fog.color.copy(scene.background);
  renderer.render(scene, camera);
});
