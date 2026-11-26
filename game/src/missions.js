// Missions, one job: the three sorties, their goals, rings, beacon, scoring,
// fuel pressure and landing verdicts.

import * as THREE from 'three';

export const MISSION_LIST = [
  {
    id: 'rings',
    name: 'RING RUN',
    objective: 'Fly through the rings in order',
    start: { x: 0, y: 80, z: 1000, yaw: 0, speed: 26, throttle: 0.6, fuel: 100, onGround: false },
  },
  {
    id: 'landing',
    name: 'STRIP LANDING',
    objective: 'Land on the valley strip — soft, slow and straight',
    start: { x: 0, y: 110, z: 900, yaw: 0, speed: 30, throttle: 0.3, fuel: 100, onGround: false },
  },
  {
    id: 'dash',
    name: 'VALLEY DASH',
    objective: 'Reach the far beacon before the fuel runs out',
    start: { x: 0, y: 2, z: 300, yaw: 0, speed: 0, throttle: 0, fuel: 100, onGround: true },
  },
];

const RING_SPOTS = [
  { x: -80, y: 75, z: 700 },
  { x: 90, y: 100, z: 350 },
  { x: -60, y: 70, z: 0 },
  { x: 110, y: 105, z: -350 },
  { x: -90, y: 80, z: -700 },
  { x: 40, y: 95, z: -1050 },
];

export function createMissions(scene, terrain) {
  const ringGroup = new THREE.Group();
  ringGroup.visible = false; // No mission active at load: a clean sky.
  scene.add(ringGroup);
  const ringMeshes = [];
  const ringGeo = new THREE.TorusGeometry(13, 1.3, 10, 40);
  for (const spot of RING_SPOTS) {
    const mat = new THREE.MeshStandardMaterial({
      color: 0x2a4a66, emissive: 0x1a5a8a, emissiveIntensity: 0.7, roughness: 0.4,
    });
    const ring = new THREE.Mesh(ringGeo, mat);
    ring.position.set(spot.x, spot.y, spot.z);
    ringGroup.add(ring);
    ringMeshes.push(ring);
  }

  // Far beacon for the Valley Dash: a lit pylon at the valley's north end.
  const beacon = new THREE.Group();
  const pylon = new THREE.Mesh(
    new THREE.CylinderGeometry(2, 3.5, 120, 8),
    new THREE.MeshStandardMaterial({ color: 0xdddddd, roughness: 0.6 }),
  );
  pylon.position.y = 60;
  const beaconBall = new THREE.Mesh(
    new THREE.SphereGeometry(6, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xff5533, emissive: 0xff3300, emissiveIntensity: 2.4 }),
  );
  beaconBall.position.y = 124;
  beacon.add(pylon, beaconBall);
  beacon.position.set(0, terrain.heightAt(0, -1700), -1700);
  scene.add(beacon);

  let current = null;
  let score = 0;
  let time = 0;
  let ringsDone = 0;
  let lowPassTimer = 0;
  let lowPassCooldown = 0;
  let finished = false;
  let failed = false;
  let detail = '';

  function paintRings() {
    // The rings belong to the Ring Run: other missions fly a clean sky.
    ringGroup.visible = !!current && current.id === 'rings';
    ringMeshes.forEach((ring, i) => {
      const mat = ring.material;
      if (!current || current.id !== 'rings') {
        mat.emissive.setHex(0x1a5a8a);
        mat.emissiveIntensity = 0.7;
        return;
      }
      if (i < ringsDone) {
        mat.emissive.setHex(0x1fae5f);
        mat.emissiveIntensity = 1.2;
      } else if (i === ringsDone) {
        mat.emissive.setHex(0xff8c1a);
        mat.emissiveIntensity = 1.8;
      } else {
        mat.emissive.setHex(0x1a5a8a);
        mat.emissiveIntensity = 0.7;
      }
    });
  }

  return {
    get score() { return score; },
    get time() { return time; },
    get ringsDone() { return ringsDone; },
    get ringsTotal() { return RING_SPOTS.length; },
    get current() { return current; },

    start(id, aircraft) {
      current = MISSION_LIST.find((m) => m.id === id) || MISSION_LIST[0];
      score = 0;
      time = 0;
      ringsDone = 0;
      lowPassTimer = 0;
      lowPassCooldown = 0;
      finished = false;
      failed = false;
      detail = '';
      aircraft.reset(current.start);
      paintRings();
      return current;
    },

    // Called every frame while flying. Events let main.js play sounds/screens.
    update(dt, aircraft, events) {
      if (!current || finished || failed) {
        return { status: finished ? 'finished' : failed ? 'failed' : 'idle', detail, score };
      }
      time += dt;
      const st = aircraft.state;
      const ground = terrain.heightAt(st.position.x, st.position.z);

      // Low pass bonus: fast and close to the deck.
      lowPassCooldown -= dt;
      if (st.position.y - ground < 18 && st.speed > 32 && lowPassCooldown <= 0) {
        lowPassTimer += dt;
        if (lowPassTimer > 2) {
          score += 25;
          lowPassTimer = 0;
          lowPassCooldown = 4;
          events.onLowPass && events.onLowPass();
        }
      } else {
        lowPassTimer = 0;
      }

      if (current.id === 'rings') {
        const spot = RING_SPOTS[ringsDone];
        if (spot) {
          const dx = st.position.x - spot.x;
          const dy = st.position.y - spot.y;
          const dz = st.position.z - spot.z;
          if (Math.sqrt(dx * dx + dy * dy + dz * dz) < 15) {
            ringsDone++;
            score += 500;
            events.onRing && events.onRing(ringsDone);
            paintRings();
            if (ringsDone >= RING_SPOTS.length) {
              finished = true;
              const bonus = Math.max(0, 1500 - Math.round(time) * 10);
              score += bonus;
              detail = `All ${RING_SPOTS.length} rings in ${time.toFixed(1)}s — time bonus +${bonus}.`;
              events.onFinish && events.onFinish(detail, score);
            }
          }
        }
      }

      if (current.id === 'dash') {
        const dx = st.position.x - 0;
        const dz = st.position.z - (-1700);
        if (Math.sqrt(dx * dx + dz * dz) < 70 && st.position.y < 220) {
          finished = true;
          const bonus = Math.round(st.fuel) * 5;
          score += Math.max(0, 3000 - Math.round(time) * 10) + bonus;
          detail = `Beacon reached in ${time.toFixed(1)}s with ${Math.round(st.fuel)}% fuel left.`;
          events.onFinish && events.onFinish(detail, score);
        }
        if (st.fuel <= 0 && st.speed < 5 && st.onGround) {
          failed = true;
          detail = 'Out of fuel before the beacon. The valley keeps its secret.';
          events.onFail && events.onFail(detail);
        }
      }

      // Pulse the next ring so the pilot can find it.
      if (current.id === 'rings' && ringsDone < ringMeshes.length) {
        const s = 1 + 0.08 * Math.sin(time * 5);
        ringMeshes[ringsDone].scale.set(s, s, s);
      }
      return { status: 'flying', detail, score };
    },

    // Called when the aircraft reports landed or crashed.
    onAircraft(status, aircraft) {
      if (!current || finished || failed) return { status: finished ? 'finished' : 'failed', detail, score };
      if (status === 'landed' || status === 'rolling') {
        if (current.id === 'landing') {
          finished = true;
          const align = Math.abs(((aircraft.state.yaw * 180) / Math.PI % 360 + 360) % 360);
          const alignErr = Math.min(align, 360 - align);
          const bonus = Math.max(0, 1000 - Math.round(time) * 8 - Math.round(alignErr) * 10);
          score += 1000 + bonus;
          detail = `Down safe on the strip in ${time.toFixed(1)}s, ${alignErr.toFixed(0)}° off centreline — landing bonus +${bonus}.`;
          return { status: 'finished', detail, score };
        }
        if (current.id === 'dash') {
          failed = true;
          detail = 'You stopped on the ground short of the beacon. The dash is over.';
          return { status: 'failed', detail, score };
        }
        // Ring Run: touching down ends the run.
        failed = true;
        detail = `You put her down with ${RING_SPOTS.length - ringsDone} rings still to fly.`;
        return { status: 'failed', detail, score };
      }
      if (status === 'crashed') {
        failed = true;
        detail = 'The Kestrel-7 is in the dirt. The valley wins this round.';
        return { status: 'failed', detail, score };
      }
      return { status: 'flying', detail, score };
    },
  };
}
