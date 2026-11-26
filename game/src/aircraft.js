// The Kestrel-7 bush plane, one job: the aircraft model and its flight physics.
// The model is built from primitives; the physics is arcade-simple and stable.

import * as THREE from 'three';

const MAX_SPEED = 62; // m/s at full throttle
const MIN_SPEED = 12; // m/s at idle
const STALL_SPEED = 19; // m/s: below this the wing stops lifting
const MAX_FUEL = 100;

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

export function buildPlaneModel() {
  const group = new THREE.Group();
  const orange = new THREE.MeshStandardMaterial({ color: 0xe86a1e, roughness: 0.55, metalness: 0.15 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf2f0e8, roughness: 0.5, metalness: 0.1 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x4a6a7a, roughness: 0.15, metalness: 0.5 });
  const grey = new THREE.MeshStandardMaterial({ color: 0x8a949c, roughness: 0.6, metalness: 0.3 });

  // Fuselage: nose toward -Z.
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.55, 5.6, 12), orange);
  fuselage.rotation.x = Math.PI / 2;
  group.add(fuselage);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.6, 12), white);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -3.6;
  group.add(nose);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.7, 1.8), dark);
  cabin.position.set(0, 0.7, -0.6);
  group.add(cabin);
  // Main wings and tail.
  const wing = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.22, 1.9), white);
  wing.position.set(0, 0.15, -0.4);
  group.add(wing);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.24, 0.4), orange);
  stripe.position.set(0, 0.15, -1.1);
  group.add(stripe);
  const tailplane = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.16, 1.1), white);
  tailplane.position.set(0, 0.35, 2.6);
  group.add(tailplane);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.7, 1.4), orange);
  fin.position.set(0, 1.0, 2.6);
  group.add(fin);
  // Propeller: hub plus two blades, spins around Z. A faint disc reads as
  // the blur of the spinning blades instead of a dark band in cockpit view.
  const prop = new THREE.Group();
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.5, 8), grey);
  hub.rotation.x = Math.PI / 2;
  prop.add(hub);
  for (const s of [-1, 1]) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.34, 2.6, 0.1), grey);
    blade.position.y = s * 1.3;
    prop.add(blade);
  }
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(1.35, 24),
    new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false }),
  );
  disc.position.z = -0.08;
  prop.add(disc);
  prop.position.z = -4.5;
  group.add(prop);
  // Landing gear.
  for (const s of [-1, 1]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.1, 6), grey);
    strut.position.set(s * 0.9, -0.9, -0.9);
    group.add(strut);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 10), dark);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(s * 0.9, -1.45, -0.9);
    group.add(wheel);
  }
  // Navigation lights: red port, green starboard, white tail.
  const lightMat = (c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 2 });
  const port = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), lightMat(0xff2222));
  port.position.set(-5.8, 0.15, -0.4);
  const star = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), lightMat(0x22ff44));
  star.position.set(5.8, 0.15, -0.4);
  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), lightMat(0xffffff));
  tail.position.set(0, 0.4, 3.1);
  group.add(port, star, tail);
  return { group, prop };
}

export function createAircraft(scene) {
  const { group, prop } = buildPlaneModel();
  scene.add(group);

  const state = {
    position: new THREE.Vector3(0, 2, 300),
    yaw: 0,
    pitch: 0,
    roll: 0,
    speed: 0,
    throttle: 0,
    fuel: MAX_FUEL,
    damage: 0,
    propAngle: 0,
    onGround: true,
    wasAirborne: false,
  };

  function reset(cfg) {
    state.position.set(cfg.x, cfg.y, cfg.z);
    state.yaw = cfg.yaw || 0;
    state.pitch = cfg.pitch || 0;
    state.roll = 0;
    state.speed = cfg.speed || 0;
    state.throttle = cfg.throttle || 0;
    state.fuel = cfg.fuel ?? MAX_FUEL;
    state.damage = 0;
    state.onGround = cfg.onGround ?? true;
    state.wasAirborne = !state.onGround;
    syncModel();
  }

  function syncModel() {
    group.position.copy(state.position);
    group.rotation.set(state.pitch, state.yaw, state.roll, 'YXZ');
    prop.rotation.z = state.propAngle;
  }

  function forwardVector() {
    const cp = Math.cos(state.pitch);
    return new THREE.Vector3(
      -Math.sin(state.yaw) * cp,
      Math.sin(state.pitch),
      -Math.cos(state.yaw) * cp,
    );
  }

  // One physics step. Returns 'flying', 'landed' or 'crashed'.
  function step(dt, input, terrain) {
    if (state.damage >= 100) return 'crashed';
    dt = Math.min(dt, 0.05);

    // Throttle, fuel.
    if (state.fuel > 0) {
      state.throttle = clamp(state.throttle + input.throttle() * 0.55 * dt, 0, 1);
      state.fuel = Math.max(0, state.fuel - (0.05 + state.throttle * 0.42) * dt);
    } else {
      state.throttle = 0;
    }

    // Speed chases the throttle target.
    const target = MIN_SPEED + state.throttle * (MAX_SPEED - MIN_SPEED);
    const rate = target > state.speed ? 7 : 5;
    state.speed += clamp(target - state.speed, -rate * dt, rate * dt);

    // Pitch and roll ease toward the pilot's input, then auto-level.
    const targetPitch = input.pitch() * 0.38;
    const targetRoll = input.roll() * 0.95;
    state.pitch += clamp(targetPitch - state.pitch, -2.2 * dt, 2.2 * dt);
    state.roll += clamp(targetRoll - state.roll, -2.6 * dt, 2.6 * dt);
    if (input.pitch() === 0) state.pitch += clamp(0 - state.pitch, -0.3 * dt, 0.3 * dt);
    if (input.roll() === 0) state.roll += clamp(0 - state.roll, -0.7 * dt, 0.7 * dt);

    // Banked turn: rolling turns the nose.
    const yawRate = -Math.sin(state.roll) * 0.62 * (0.4 + 0.6 * (state.speed / MAX_SPEED));
    state.yaw += yawRate * dt;

    // Move.
    const fwd = forwardVector();
    state.position.addScaledVector(fwd, state.speed * dt);
    // Stall sink: below stall speed the wing quits and the nose drops.
    if (state.speed < STALL_SPEED) {
      state.position.y -= (STALL_SPEED - state.speed) * 0.85 * dt;
    }
    // Gentle descent with the throttle closed even above stall speed.
    if (state.throttle < 0.05 && state.speed > STALL_SPEED) {
      state.position.y -= 0.6 * dt;
    }

    // Propeller spins with the engine.
    state.propAngle += (3 + state.throttle * 42) * dt;

    // Ground contact.
    const ground = terrain.heightAt(state.position.x, state.position.z);
    const clearance = state.position.y - ground;
    if (clearance > 5) state.wasAirborne = true;
    if (clearance <= 1.6) {
      state.position.y = ground + 1.6;
      const vy = Math.sin(state.pitch) * state.speed;
      const onStrip = Math.abs(state.position.x) < 26 && Math.abs(state.position.z) < 340;
      const gentle = Math.abs(vy) < 5 && Math.abs(state.roll) < 0.3;
      if (!state.wasAirborne) {
        // Still on the ground where the sortie began: taxiing, not landing.
        state.onGround = true;
        syncModel();
        return 'grounded';
      }
      if (onStrip && gentle && state.speed < 34) {
        state.onGround = true;
        state.speed = Math.max(0, state.speed - 14 * dt);
        if (state.speed < 0.5) {
          state.speed = 0;
          state.wasAirborne = false;
        }
        syncModel();
        return state.speed <= 0.5 ? 'landed' : 'rolling';
      }
      if (!onStrip && gentle && state.speed < 13) {
        // Rough field ditch: survivable but the sortie is over.
        state.damage = 100;
        state.speed = 0;
        syncModel();
        return 'crashed';
      }
      state.damage = 100;
      state.speed = 0;
      syncModel();
      return 'crashed';
    }
    state.onGround = false;
    syncModel();
    return 'flying';
  }

  return {
    state,
    group,
    prop,
    reset,
    step,
    forwardVector,
    stalled() {
      return state.speed < STALL_SPEED && !state.onGround;
    },
  };
}
