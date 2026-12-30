import {
  BoxGeometry, BufferGeometry, CapsuleGeometry, CatmullRomCurve3, Color, ConeGeometry, CylinderGeometry, DirectionalLight, Group, HemisphereLight, IcosahedronGeometry,
  InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, Object3D, PCFShadowMap, PerspectiveCamera, Raycaster, Scene, SphereGeometry, SRGBColorSpace, Vector2, Vector3, WebGLRenderer
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// A cutaway model of the hospital, built from simple shapes so there is no model file to download.
// It draws only while something moves. Names and explanations stay in the page, not in the canvas.
const C = {
  ground: '#dcebe6', plaza: '#f4f8f7', wall: '#ffffff', wallEdge: '#c9dcdc', navy: '#17324d', teal: '#11706c', aqua: '#79cfc5', mist: '#cfe7e4', wood: '#c98f5b', maize: '#f0b429',
  leaf: '#4f9a72', leafDark: '#3c8060', trunk: '#8a6446', skin: '#8d5a3b', glass: '#a9d6dc', rose: '#d96c75', grey: '#93a7b1', stone: '#c5d5d5'
};
type Colour = keyof typeof C;

/** Room centres, in the order of a visit. */
export const ROOMS = [
  { x: -5.3, z: 2.5 }, { x: -5.3, z: -2.4 }, { x: 0, z: -2.4 }, { x: 5.3, z: -2.4 }, { x: 5.3, z: 2.5 }
];
const ROUTE = [[0.2, 7.2], [-0.6, 5], [-3, 3.4], [-4.6, 2.9], [-3.2, 1], [-3.4, -0.6], [-4.5, -1.6], [-2.6, -0.4], [-1, -0.7], [-0.1, -1.6], [1.2, -0.5], [3.2, -0.5], [4.6, -1.6], [3.4, 0.2], [3.3, 1.8], [4.6, 2.9]];
const STOPS = [3, 6, 9, 12, 15].map(i => i / (ROUTE.length - 1));

export interface Hospital { go: (station: number) => void; snapshot: () => string; dispose: () => void }

export const createHospital = (box: HTMLElement, options: { labels: HTMLElement[]; onPick: (station: number) => void; onReady: () => void; still: boolean }): Hospital => {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  box.append(canvas);

  const scene = new Scene();
  const camera = new PerspectiveCamera(24, 1, 1, 120);
  scene.add(new HemisphereLight('#ffffff', '#c3d9d6', 2.15));
  const sun = new DirectionalLight('#fff4e2', 1.75);
  sun.position.set(-9, 16, 11);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 50 });
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 3;
  scene.add(sun);

  // Every shape of one colour is joined into one mesh, so the whole building is about twenty draw calls.
  const parts = new Map<Colour, BufferGeometry[]>();
  const put = (colour: Colour, geometry: BufferGeometry, x: number, y: number, z: number, turn = 0) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    g.deleteAttribute('uv');
    g.rotateY(turn).translate(x, y, z);
    parts.set(colour, [...(parts.get(colour) || []), g]);
  };
  /** A box that stands on height y. */
  const block = (colour: Colour, x: number, y: number, z: number, w: number, h: number, d: number, round = 0) =>
    put(colour, round ? new RoundedBoxGeometry(w, h, d, 3, Math.min(round, w / 2, h / 2, d / 2)) : new BoxGeometry(w, h, d), x, y + h / 2, z);
  const post = (colour: Colour, x: number, y: number, z: number, r: number, h: number, top = r) => put(colour, new CylinderGeometry(top, r, h, 20), x, y + h / 2, z);
  const person = (colour: Colour, x: number, y: number, z: number) => { put(colour, new CapsuleGeometry(0.2, 0.42, 4, 12), x, y + 0.42, z); put('skin', new SphereGeometry(0.17, 16, 12), x, y + 1.02, z); };
  const cross = (colour: Colour, x: number, y: number, z: number, s: number) => { block(colour, x, y - s / 6, z, s, s / 3, 0.12); block(colour, x, y - s / 2, z, s / 3, s, 0.12); };

  block('ground', 0, -0.5, 0.2, 19, 0.5, 16.4, 0.24);
  block('plaza', 0, 0, 1.6, 6, 0.06, 10.2, 0.03);
  block('plaza', 0, 0, 0, 16.6, 0.05, 1.6, 0.02);

  ROOMS.forEach((r, i) => {
    const w = 4.8, d = 3.9, back = r.z - d / 2, side = r.x < 0 ? r.x - w / 2 : r.x + w / 2;
    block('mist', r.x, 0, r.z, w, 0.12, d);
    block('wall', r.x, 0.12, back, w + 0.16, 1.75, 0.16);
    block('wallEdge', r.x, 1.87, back, w + 0.16, 0.05, 0.18);
    if (r.x) { block('wall', side, 0.12, r.z, 0.16, 1.75, d); block('wallEdge', side, 1.87, r.z, 0.18, 0.05, d + 0.16); }
    if (i === 2) [-1, 1].forEach(s => { block('wall', s * w / 2, 0.12, r.z - 0.9, 0.16, 1.75, d - 1.8); block('wallEdge', s * w / 2, 1.87, r.z - 0.9, 0.18, 0.05, d - 1.8); });
    block('aqua', r.x, 0.7, back + 0.1, w * 0.92, 0.09, 0.04);
  });
  const [reception, triage, doctor, lab, pharmacy] = ROOMS;
  const y = 0.12;

  // Reception: the desk, a clerk and the waiting chairs.
  block('teal', reception.x - 0.7, y, reception.z - 0.7, 2.4, 0.72, 0.55, 0.08);
  block('wall', reception.x - 0.7, y + 0.72, reception.z - 0.7, 2.56, 0.07, 0.68, 0.03);
  block('navy', reception.x - 1.1, y + 0.79, reception.z - 0.75, 0.5, 0.36, 0.05);
  person('navy', reception.x - 0.7, y, reception.z - 1.35);
  [0, 1, 2].forEach(n => { block('aqua', reception.x - 1.75 + n * 0.72, y + 0.28, reception.z + 1.35, 0.56, 0.1, 0.5, 0.04); block('aqua', reception.x - 1.75 + n * 0.72, y + 0.34, reception.z + 1.6, 0.56, 0.52, 0.09, 0.04); post('grey', reception.x - 1.75 + n * 0.72, y, reception.z + 1.35, 0.05, 0.3); });
  person('rose', reception.x - 1.75, y + 0.1, reception.z + 1.3);

  // Triage: a couch, a scale and a nurse.
  const bed = (x: number, z: number) => { block('grey', x, y, z, 0.8, 0.32, 1.7, 0.05); block('wall', x, y + 0.32, z, 0.92, 0.16, 1.86, 0.07); block('aqua', x, y + 0.48, z - 0.65, 0.62, 0.11, 0.4, 0.05); };
  bed(triage.x - 1.45, triage.z - 0.35);
  block('grey', triage.x + 0.1, y, triage.z - 1.3, 0.62, 0.1, 0.5, 0.04);
  post('grey', triage.x + 0.1, y, triage.z - 1.52, 0.04, 1.25);
  block('navy', triage.x + 0.1, y + 1.2, triage.z - 1.5, 0.42, 0.28, 0.07, 0.03);
  person('aqua', triage.x - 0.35, y, triage.z - 0.35);
  block('teal', triage.x + 1.4, y, triage.z - 1.35, 0.95, 0.85, 0.5, 0.05);
  block('rose', triage.x + 1.25, y + 0.85, triage.z - 1.35, 0.3, 0.2, 0.25, 0.03);

  // Doctor: desk, screen, chair and examination couch.
  block('wood', doctor.x - 0.55, y + 0.62, doctor.z - 0.55, 1.75, 0.09, 0.8, 0.03);
  [-0.75, 0.75].forEach(s => block('navy', doctor.x - 0.55 + s, y, doctor.z - 0.55, 0.08, 0.62, 0.7));
  block('navy', doctor.x - 0.85, y + 0.78, doctor.z - 0.62, 0.62, 0.4, 0.05, 0.02);
  person('wall', doctor.x - 0.55, y, doctor.z - 1.25);
  bed(doctor.x + 1.55, doctor.z - 0.6);

  // Laboratory: a long bench with a microscope, tubes and a fridge.
  block('teal', lab.x - 0.2, y, lab.z - 1.35, 3.1, 0.7, 0.65, 0.04);
  block('wall', lab.x - 0.2, y + 0.7, lab.z - 1.35, 3.2, 0.07, 0.75, 0.03);
  block('navy', lab.x - 1.1, y + 0.77, lab.z - 1.35, 0.34, 0.07, 0.4, 0.02);
  put('navy', new CylinderGeometry(0.06, 0.06, 0.5, 12).rotateX(0.5), lab.x - 1.1, y + 1.12, lab.z - 1.33);
  block('navy', lab.x - 1.1, y + 0.82, lab.z - 1.5, 0.08, 0.4, 0.08);
  (['rose', 'maize', 'aqua', 'rose', 'teal'] as Colour[]).forEach((c, n) => post(c, lab.x - 0.25 + n * 0.16, y + 0.77, lab.z - 1.3, 0.045, 0.28));
  block('wood', lab.x + 0.07, y + 0.77, lab.z - 1.3, 0.9, 0.1, 0.2, 0.02);
  block('wall', lab.x + 1.75, y, lab.z - 1.3, 0.75, 1.45, 0.7, 0.08);
  block('glass', lab.x + 1.75, y + 0.25, lab.z - 0.95, 0.55, 0.95, 0.04, 0.02);
  person('aqua', lab.x - 1, y, lab.z - 0.55);

  // Pharmacy: shelves of boxes and the counter.
  block('wood', pharmacy.x + 0.1, y, pharmacy.z - 1.7, 3.5, 1.6, 0.26, 0.03);
  [0, 1, 2].forEach(row => { block('wallEdge', pharmacy.x + 0.1, y + 0.18 + row * 0.47, pharmacy.z - 1.5, 3.4, 0.05, 0.3); for (let n = 0; n < 11; n++) block((['teal', 'maize', 'aqua', 'rose', 'wall', 'navy'] as Colour[])[(n * 5 + row * 2) % 6], pharmacy.x - 1.4 + n * 0.3, y + 0.23 + row * 0.47, pharmacy.z - 1.48, 0.2, 0.2 + ((n * 7 + row) % 3) * 0.05, 0.18); });
  block('teal', pharmacy.x + 0.3, y, pharmacy.z - 0.35, 2.7, 0.72, 0.5, 0.08);
  block('wall', pharmacy.x + 0.3, y + 0.72, pharmacy.z - 0.35, 2.86, 0.07, 0.62, 0.03);
  person('teal', pharmacy.x + 0.3, y, pharmacy.z - 0.95);

  // The ward block behind, with its sign and windows.
  block('wall', 0, 0, -6.1, 16.2, 4.3, 2.6, 0.12);
  block('wallEdge', 0, 4.3, -6.1, 16.4, 0.14, 2.8, 0.05);
  block('teal', 0, 0, -6.05, 3.6, 5.6, 2.9, 0.12);
  cross('wall', 0, 4.75, -4.56, 1.1);
  for (const wx of [-7, -5.6, -4.2, -2.8, 2.8, 4.2, 5.6, 7]) block('glass', wx, 2.75, -4.78, 0.86, 0.95, 0.06, 0.03);

  // Garden.
  const tree = (x: number, z: number, s: number) => { post('trunk', x, 0, z, 0.1 * s, 0.75 * s, 0.07 * s); put('leaf', new IcosahedronGeometry(0.68 * s, 1), x, 1.2 * s, z); put('leafDark', new IcosahedronGeometry(0.44 * s, 1), x + 0.36 * s, 0.98 * s, z + 0.22 * s); };
  tree(-1.7, 2.6, 1.15); tree(1.9, 2.9, 1.3); tree(-8.6, 6.4, 1.35); tree(8.5, 6.3, 1.2); tree(8.7, -0.2, 0.9); tree(-8.7, 0, 0.9);
  const cypress = (x: number, z: number) => { post('trunk', x, 0, z, 0.08, 0.35); put('leafDark', new ConeGeometry(0.42, 1.75, 12), x, 1.2, z); };
  cypress(-2.7, 6.3); cypress(2.9, 6.4);
  [-1, 1].forEach(s => block('leaf', s * 5.3, 0, 5.9, 4.4, 0.32, 0.5, 0.15));

  const materials: MeshLambertMaterial[] = [];
  const material = (colour: string) => { const m = new MeshLambertMaterial({ color: colour }); materials.push(m); return m; };
  const geometries: BufferGeometry[] = [];
  parts.forEach((list, colour) => {
    const geometry = mergeGeometries(list);
    list.forEach(g => g.dispose());
    geometries.push(geometry);
    const mesh = new Mesh(geometry, material(C[colour]));
    mesh.castShadow = colour !== 'ground' && colour !== 'plaza';
    mesh.receiveShadow = true;
    scene.add(mesh);
  });

  // The route is a line of tiles that light up as the patient passes.
  const curve = new CatmullRomCurve3(ROUTE.map(([x, z]) => new Vector3(x, 0, z)), false, 'centripetal');
  const inRoom = (p: Vector3) => ROOMS.some(r => Math.abs(p.x - r.x) < 2.4 && Math.abs(p.z - r.z) < 1.95);
  const at = (t: number) => { const p = curve.getPoint(t); p.y = inRoom(p) ? 0.13 : 0.07; return p; };
  const TILES = 78;
  const tile = new CylinderGeometry(0.1, 0.1, 0.03, 14);
  const tiles = new InstancedMesh(tile, material('#ffffff'), TILES);
  const holder = new Object3D(), lit = new Color(C.maize), unlit = new Color('#a9c4c6');
  for (let i = 0; i < TILES; i++) { holder.position.copy(at(i / (TILES - 1))); holder.updateMatrix(); tiles.setMatrixAt(i, holder.matrix); tiles.setColorAt(i, unlit); }
  scene.add(tiles);
  geometries.push(tile);

  const patient = new Group();
  const bodyShape = new CapsuleGeometry(0.24, 0.48, 6, 16), headShape = new SphereGeometry(0.2, 20, 16);
  geometries.push(bodyShape, headShape);
  const body = new Mesh(bodyShape, material(C.maize)), head = new Mesh(headShape, material(C.skin));
  body.position.y = 0.5; head.position.y = 1.2;
  body.castShadow = head.castShadow = true;
  patient.add(body, head);
  scene.add(patient);

  // Camera and movement.
  let turn = 0.42, wantTurn = 0.42, walked = 0, goal = 0, speed = 0, station = -1;
  let width = 0, height = 0, frame = 0, last = 0, visible = true, alive = true;

  // The outermost points of the model. The camera stands exactly far enough back to keep them all in the picture.
  const EDGES = [[-9.6, -0.5, -8.1], [9.6, -0.5, -8.1], [-9.6, -0.5, 8.5], [9.6, -0.5, 8.5], [-8.3, 4.5, -7.5], [8.3, 4.5, -7.5], [-1.9, 5.7, -7.5], [1.9, 5.7, -7.5], [-9.6, 2.4, 6.6], [9.6, 2.2, 6.6]].map(([x, y, z]) => new Vector3(x, y, z));
  const right = new Vector3(), up3 = new Vector3(), toward = new Vector3();
  const place = () => {
    const lift = 0.62, tall = Math.tan((camera.fov * Math.PI) / 360) * 0.97, wide = tall * camera.aspect;
    toward.set(Math.sin(turn) * Math.cos(lift), Math.sin(lift), Math.cos(turn) * Math.cos(lift));
    right.set(Math.cos(turn), 0, -Math.sin(turn));
    up3.crossVectors(toward, right);
    let r = -1e9, l = -1e9, u = -1e9, d = -1e9;
    for (const p of EDGES) {
      const near = p.dot(toward), x = p.dot(right) / wide, y = p.dot(up3) / tall;
      r = Math.max(r, near + x); l = Math.max(l, near - x); u = Math.max(u, near + y); d = Math.max(d, near - y);
    }
    camera.position.copy(toward).multiplyScalar(Math.max(r + l, u + d) / 2).addScaledVector(right, (wide * (r - l)) / 2).addScaledVector(up3, (tall * (u - d)) / 2);
    camera.quaternion.setFromRotationMatrix(basis.makeBasis(right, up3, toward));
    camera.updateMatrixWorld();
  };
  const basis = new Matrix4();
  const spot = new Vector3();
  const draw = () => {
    place();
    patient.position.copy(at(walked));
    const ahead = curve.getTangent(Math.min(0.999, walked));
    patient.rotation.y = Math.atan2(ahead.x, ahead.z);
    const moving = Math.abs(goal - walked) > 0.0008;
    patient.position.y += moving ? Math.abs(Math.sin(walked * 170)) * 0.09 : 0;
    for (let i = 0; i < TILES; i++) tiles.setColorAt(i, i / (TILES - 1) <= walked + 0.004 ? lit : unlit);
    tiles.instanceColor!.needsUpdate = true;
    renderer.render(scene, camera);
    options.labels.forEach((label, i) => {
      // The two front rooms carry their name on the lawn, so it does not cover the room behind.
      const front = ROOMS[i].z > 0;
      spot.set(ROOMS[i].x, front ? 0 : 2.35, ROOMS[i].z + (front ? 2.5 : -1.9)).project(camera);
      label.style.transform = `translate(-50%, ${front ? '-50%' : '-100%'}) translate(${((spot.x + 1) / 2) * width}px, ${((1 - spot.y) / 2) * height}px)`;
    });
  };
  const step = (now: number) => {
    frame = 0;
    if (!alive || !visible) return;
    // On a busy computer the first frame can carry a time from before the start. Time never runs backwards here.
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000) || 0.016);
    last = now;
    const ease = options.still ? 1 : 1 - Math.exp(-4.2 * dt);
    turn += (wantTurn - turn) * ease;
    const left = goal - walked;
    walked = options.still || Math.abs(left) <= speed * dt ? goal : walked + Math.sign(left) * speed * dt;
    draw();
    if (walked !== goal || Math.abs(wantTurn - turn) > 0.0008) wake();
  };
  const wake = () => { if (!frame && alive && visible) { if (performance.now() - last > 100) last = performance.now(); frame = requestAnimationFrame(step); } };

  const go = (i: number) => {
    station = i;
    goal = STOPS[i];
    speed = Math.max(0.1, Math.abs(goal - walked) / 1.7);
    wantTurn = 0.5 - i * 0.06; // A small turn towards the room.
    wake();
  };

  const resize = () => {
    width = box.clientWidth; height = box.clientHeight;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    draw();
  };
  const watchSize = new ResizeObserver(resize);
  watchSize.observe(box);
  const watchView = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) wake(); });
  watchView.observe(box);

  // Sideways drags turn the model. Vertical swipes and the wheel still scroll the page.
  let held: { id: number; x: number; moved: number } | null = null;
  const down = (e: PointerEvent) => { held = { id: e.pointerId, x: e.clientX, moved: 0 }; };
  const move = (e: PointerEvent) => {
    if (!held || held.id !== e.pointerId) return;
    const dx = e.clientX - held.x;
    held.x = e.clientX;
    held.moved += Math.abs(dx);
    if (held.moved > 5 && !canvas.hasPointerCapture(e.pointerId)) canvas.setPointerCapture(e.pointerId);
    wantTurn = Math.max(-0.35, Math.min(1.05, wantTurn - dx * 0.005));
    wake();
  };
  const ray = new Raycaster(), pointer = new Vector2(), hit = new Vector3();
  const up = (e: PointerEvent) => {
    if (held && held.moved < 6) {
      const r = canvas.getBoundingClientRect();
      ray.setFromCamera(pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
      const k = (0.6 - ray.ray.origin.y) / ray.ray.direction.y;
      hit.copy(ray.ray.origin).addScaledVector(ray.ray.direction, k);
      const i = ROOMS.findIndex(q => Math.abs(hit.x - q.x) < 2.5 && Math.abs(hit.z - q.z) < 2.1);
      if (i >= 0 && i !== station) options.onPick(i);
    }
    held = null;
  };
  const cancel = () => { held = null; };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', cancel);
  const lost = (e: Event) => { e.preventDefault(); canvas.style.visibility = 'hidden'; };
  const back = () => { canvas.style.visibility = ''; draw(); };
  canvas.addEventListener('webglcontextlost', lost);
  canvas.addEventListener('webglcontextrestored', back);

  resize();
  options.onReady();

  return {
    go,
    snapshot: () => { draw(); return canvas.toDataURL('image/webp', 0.9); },
    dispose: () => {
      alive = false;
      cancelAnimationFrame(frame);
      watchSize.disconnect();
      watchView.disconnect();
      geometries.forEach(g => g.dispose());
      materials.forEach(m => m.dispose());
      tiles.dispose();
      sun.shadow.map?.dispose();
      renderer.dispose();
      canvas.remove();
    }
  };
};
