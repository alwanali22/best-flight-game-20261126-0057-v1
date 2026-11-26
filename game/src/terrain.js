// Valley terrain, one job: the world the plane flies over — heightfield,
// runway strip, trees, houses, river, clouds, sky and lights.

import * as THREE from 'three';
import { fbm2, mulberry32 } from './random.js';

export const WORLD = {
  size: 4000,
  runway: { x: 0, z: 0, length: 700, width: 56 },
  seed: 20261126,
};

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

// The one height function: the mesh, the physics and the screenshots all use it.
export function heightAt(x, z) {
  const seed = WORLD.seed;
  let h = fbm2(x * 0.0016 + 31.7, z * 0.0016 + 11.3, seed, 4) * 26;
  const side = smoothstep(550, 1600, Math.abs(x));
  h += Math.pow(side, 1.6) * (260 + fbm2(x * 0.001 + 7.1, z * 0.001 + 3.7, seed + 7, 3) * 220);
  const ends = smoothstep(1500, 2200, Math.abs(z));
  h += ends * 200;
  // River channel carving along the valley floor.
  const riverX = 230 + 70 * Math.sin(z * 0.002);
  const riverD = Math.abs(x - riverX);
  h -= (1 - smoothstep(6, 34, riverD)) * 7;
  // Flatten the runway strip and its shoulders: fully flat across the whole
  // 700 m strip (|z| < 368, |x| < 68), blending out by |z| < 575.
  const flat = smoothstep(0.8, 1.25, Math.max(Math.abs(x) / 85, Math.abs(z) / 460));
  return h * flat;
}

function terrainColor(h, x, z, seed) {
  const n = fbm2(x * 0.02 + 5, z * 0.02 + 9, seed + 21, 2);
  const c = new THREE.Color();
  if (h < 2.5) c.setHex(0x9aa864); // riverbank sand-grass
  else if (h < 55) c.setHex(0x5d8f4a).offsetHSL(0, 0, (n - 0.5) * 0.08); // valley grass
  else if (h < 170) c.setHex(0x4a6b3a).offsetHSL(0, 0, (n - 0.5) * 0.06); // forest slopes
  else if (h < 320) c.setHex(0x7a6a58).offsetHSL(0, 0, (n - 0.5) * 0.07); // rock
  else c.setHex(0xe8eef2); // snow caps
  return c;
}

export function createTerrain(scene) {
  const seed = WORLD.seed;
  const rand = mulberry32(seed);

  // Sky, fog and light.
  scene.background = new THREE.Color(0x9fcdee);
  scene.fog = new THREE.Fog(0xcfe4f2, 900, 3600);
  const hemi = new THREE.HemisphereLight(0xbfd9ff, 0x5d7a4a, 0.95);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2d0, 2.1);
  sun.position.set(600, 900, 400);
  scene.add(sun);

  // Heightfield mesh with vertex colours.
  const SEG = 128;
  const SIZE = WORLD.size;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const col = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);
    col.copy(terrainColor(h, x, z, seed));
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }),
  );
  scene.add(ground);

  // River ribbon following the carved channel.
  const riverPts = [];
  for (let z = -1900; z <= 1900; z += 100) {
    riverPts.push(new THREE.Vector3(230 + 70 * Math.sin(z * 0.002), 1.4, z));
  }
  const riverCurve = new THREE.CatmullRomCurve3(riverPts);
  const riverGeo = new THREE.TubeGeometry(riverCurve, 64, 13, 6, false);
  riverGeo.scale(1, 0.12, 1);
  const river = new THREE.Mesh(
    riverGeo,
    new THREE.MeshStandardMaterial({ color: 0x3f7fb8, roughness: 0.25, metalness: 0.1 }),
  );
  scene.add(river);

  // Runway: asphalt strip, centreline dashes, threshold bars, windsock.
  const rw = WORLD.runway;
  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(rw.width, 1.2, rw.length),
    new THREE.MeshStandardMaterial({ color: 0x33373c, roughness: 0.9 }),
  );
  strip.position.set(rw.x, 0.6, rw.z);
  scene.add(strip);
  const dashMat = new THREE.MeshStandardMaterial({ color: 0xf2f2e8, roughness: 0.8 });
  for (let z = -rw.length / 2 + 40; z < rw.length / 2 - 20; z += 60) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.3, 28), dashMat);
    dash.position.set(rw.x, 1.35, z);
    scene.add(dash);
  }
  for (const zs of [-rw.length / 2 + 18, rw.length / 2 - 18]) {
    for (let k = -2; k <= 2; k++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(6, 0.3, 10), dashMat);
      bar.position.set(rw.x + k * 9, 1.35, zs);
      scene.add(bar);
    }
  }
  const sockPole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.35, 12, 6),
    new THREE.MeshStandardMaterial({ color: 0xd8d8d8 }),
  );
  sockPole.position.set(rw.x + 42, 6, rw.z + 120);
  scene.add(sockPole);
  const sock = new THREE.Mesh(
    new THREE.ConeGeometry(2.2, 7, 8),
    new THREE.MeshStandardMaterial({ color: 0xff7a2f, roughness: 0.7 }),
  );
  sock.rotation.z = Math.PI / 2;
  sock.position.set(rw.x + 46, 11.4, rw.z + 120);
  scene.add(sock);

  // Trees: cones on cylinders, scattered on the valley floor, off the strip.
  const treeGeo = new THREE.ConeGeometry(4.5, 14, 7);
  const treeMat = new THREE.MeshStandardMaterial({ color: 0x2f5d2e, roughness: 0.9 });
  const trunkGeo = new THREE.CylinderGeometry(0.8, 1.1, 4, 5);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 0.9 });
  const trees = new THREE.InstancedMesh(treeGeo, treeMat, 320);
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, 320);
  const m4 = new THREE.Matrix4();
  let placed = 0;
  let guard = 0;
  while (placed < 320 && guard++ < 4000) {
    const x = (rand() - 0.5) * 3200;
    const z = (rand() - 0.5) * 3600;
    const h = heightAt(x, z);
    if (h > 60 || h < 3) continue;
    if (Math.abs(x) < 95 && Math.abs(z) < 420) continue;
    const s = 0.7 + rand() * 0.9;
    m4.makeScale(s, s, s);
    m4.setPosition(x, h + 8 * s, z);
    trees.setMatrixAt(placed, m4);
    m4.makeScale(s, s, s);
    m4.setPosition(x, h + 2 * s, z);
    trunks.setMatrixAt(placed, m4);
    placed++;
  }
  trees.count = placed;
  trunks.count = placed;
  scene.add(trees);
  scene.add(trunks);

  // Houses: small boxes with pyramid roofs near the strip.
  const houseMat = new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.85 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xa44a2e, roughness: 0.85 });
  for (let i = 0; i < 16; i++) {
    const x = 120 + rand() * 260;
    const z = -500 + rand() * 1000;
    const h = heightAt(x, z);
    if (h > 40) continue;
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(14, 7, 11), houseMat);
    base.position.y = 3.5;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(10, 5, 4), roofMat);
    roof.position.y = 9.5;
    roof.rotation.y = Math.PI / 4;
    g.add(base, roof);
    g.position.set(x, h, z);
    g.rotation.y = rand() * Math.PI;
    scene.add(g);
  }

  // Clouds: puffs of white spheres drifting slowly. Basic material keeps
  // them bright white against the sky instead of shading grey.
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.88 });
  const clouds = [];
  for (let i = 0; i < 22; i++) {
    const g = new THREE.Group();
    const n = 3 + Math.floor(rand() * 3);
    for (let k = 0; k < n; k++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(18 + rand() * 22, 10, 8), cloudMat);
      s.position.set((rand() - 0.5) * 70, (rand() - 0.5) * 8, (rand() - 0.5) * 30);
      s.scale.y = 0.6;
      g.add(s);
    }
    g.position.set((rand() - 0.5) * 3600, 300 + rand() * 160, (rand() - 0.5) * 3600);
    g.userData.speed = 2 + rand() * 3;
    scene.add(g);
    clouds.push(g);
  }

  // Distant peaks ringing the horizon.
  const peakMat = new THREE.MeshStandardMaterial({ color: 0x6e7f92, roughness: 1 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf2f6fa, roughness: 1 });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + rand() * 0.3;
    const r = 2300 + rand() * 500;
    const hgt = 500 + rand() * 420;
    const peak = new THREE.Mesh(new THREE.ConeGeometry(420 + rand() * 260, hgt, 6), peakMat);
    peak.position.set(Math.cos(a) * r, hgt / 2 - 40, Math.sin(a) * r);
    scene.add(peak);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(120 + rand() * 70, hgt * 0.26, 6), snowMat);
    cap.position.set(peak.position.x, hgt - 40 - hgt * 0.13, peak.position.z);
    scene.add(cap);
  }

  return {
    heightAt,
    update(dt) {
      for (const c of clouds) {
        c.position.x += c.userData.speed * dt;
        if (c.position.x > 1900) c.position.x = -1900;
      }
    },
  };
}
