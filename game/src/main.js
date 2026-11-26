// RIDGE RUNNER — bootstrap, game loop and state machine.
// One job: wire the modules together and run the game.

import * as THREE from 'three';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createTerrain } from './terrain.js';
import { createAircraft } from './aircraft.js';
import { createHud } from './hud.js';
import { createMissions, MISSION_LIST } from './missions.js';
import { getShotPose } from './shots.js';

const app = document.getElementById('app');
const hudEl = document.getElementById('hud');
const titleScreen = document.getElementById('title-screen');
const pauseScreen = document.getElementById('pause-screen');
const endScreen = document.getElementById('end-screen');

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true });
} catch (e) {
  document.getElementById('webgl-error').classList.remove('hidden');
  throw e;
}
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.5, 8000);

const input = createInput();
const audio = createAudio();
const terrain = createTerrain(scene);
const aircraft = createAircraft(scene);
const hud = createHud();
const missions = createMissions(scene, terrain);

let mode = 'title'; // title | flying | paused | ended | shot
let cameraMode = 'chase';
let cameraClose = false;
let lastAircraftStatus = 'flying';
let warnTimer = 0;
let orbitAngle = 0;

function showOnly(el) {
  for (const o of [titleScreen, pauseScreen, endScreen]) o.classList.add('hidden');
  if (el) el.classList.remove('hidden');
}

function startMission(id) {
  const mission = missions.start(id, aircraft);
  hud.setMission(mission.name, mission.objective);
  hudEl.classList.remove('hidden');
  showOnly(null);
  mode = 'flying';
  cameraMode = 'chase';
  cameraClose = false;
  lastAircraftStatus = 'flying';
  audio.unlock();
  audio.click();
}

function backToTitle() {
  mode = 'title';
  hudEl.classList.add('hidden');
  showOnly(titleScreen);
  // Park the plane on the strip for the title backdrop.
  aircraft.reset({ x: 0, y: 2, z: 300, yaw: 0.4, speed: 0, throttle: 0, fuel: 100, onGround: true });
  audio.engineOff();
}

function endFlight(title, detail, score) {
  mode = 'ended';
  document.getElementById('end-title').textContent = title;
  document.getElementById('end-detail').textContent = detail;
  document.getElementById('end-score').textContent = `SCORE ${score.toLocaleString('en-US')}`;
  showOnly(endScreen);
  audio.engineOff();
}

function updateCamera(dt) {
  const st = aircraft.state;
  const fwd = aircraft.forwardVector();
  const up = new THREE.Vector3(0, 1, 0);
  if (cameraMode === 'cockpit') {
    // The propeller is hidden in cockpit view: 2.6 m from the camera its
    // blades would fill the frame as a plank; a real pilot sees only a blur.
    aircraft.prop.visible = false;
    // Just ahead of the windshield, over the nose: the cabin stays behind
    // the camera instead of reading as a dark band across the frame.
    const eye = st.position.clone().addScaledVector(fwd, 1.9).addScaledVector(up, 1.45);
    camera.position.copy(eye);
    camera.lookAt(st.position.clone().addScaledVector(fwd, 120).addScaledVector(up, 0.5));
    return;
  }
  aircraft.prop.visible = true;
  const dist = cameraClose ? 9 : 22;
  const height = cameraClose ? 2.8 : 5.5;
  const desired = st.position.clone().addScaledVector(fwd, -dist).addScaledVector(up, height);
  const k = 1 - Math.exp(-4.5 * dt);
  camera.position.lerp(desired, k);
  camera.lookAt(st.position.clone().addScaledVector(fwd, 26).addScaledVector(up, 2));
}

function updateWarnings(dt, vy) {
  warnTimer -= dt;
  const st = aircraft.state;
  const ground = terrain.heightAt(st.position.x, st.position.z);
  const clearance = st.position.y - ground;
  let text = '';
  if (aircraft.stalled()) {
    text = 'STALL — NOSE DOWN, MORE POWER';
    if (warnTimer <= 0) { audio.warning(); warnTimer = 1; }
  } else if (st.fuel < 20 && st.fuel > 0) {
    text = 'LOW FUEL';
    if (warnTimer <= 0) { audio.warning(); warnTimer = 1.5; }
  } else if (clearance < 25 && vy < -2) {
    text = 'PULL UP';
    if (warnTimer <= 0) { audio.warning(); warnTimer = 0.8; }
  }
  hud.warn(text);
}

// Title-screen backdrop: slow orbit around the parked plane.
function updateTitleCamera(dt) {
  orbitAngle += dt * 0.12;
  const st = aircraft.state;
  const r = 26;
  camera.position.set(
    st.position.x + Math.sin(orbitAngle) * r,
    st.position.y + 9,
    st.position.z + Math.cos(orbitAngle) * r,
  );
  camera.lookAt(st.position.x, st.position.y + 2, st.position.z);
}

// Screenshot pose: frozen frame, real render of the game's own code.
const pose = getShotPose();
if (pose) {
  const mission = missions.start(pose.mission, aircraft);
  aircraft.reset(pose.aircraft);
  hud.setMission(mission.name, mission.objective);
  hudEl.classList.remove('hidden');
  showOnly(null);
  mode = 'shot';
  cameraMode = pose.camera;
  cameraClose = !!pose.cameraClose;
  // Paint one HUD frame so the instruments read in the screenshot.
  hud.update(aircraft.state, 0, missions);
  updateCamera(1);
} else {
  backToTitle();
}

const clock = new THREE.Clock();
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  terrain.update(dt);

  if (mode === 'title') {
    updateTitleCamera(dt);
    aircraft.state.propAngle += dt * 2;
    const prop = aircraft.group.children.find((c) => c.position && c.position.z === -4.5);
    if (prop) prop.rotation.z = aircraft.state.propAngle;
    if (input.wasPressed('Digit1')) startMission('rings');
    else if (input.wasPressed('Digit2')) startMission('landing');
    else if (input.wasPressed('Digit3')) startMission('dash');
    input.endFrame();
    renderer.render(scene, camera);
    return;
  }

  if (mode === 'shot') {
    // Frozen pose: spin the prop a touch for life, render, done.
    aircraft.state.propAngle += dt * 8;
    const prop = aircraft.group.children.find((c) => c.position && c.position.z === -4.5);
    if (prop) prop.rotation.z = aircraft.state.propAngle;
    updateCamera(dt);
    input.endFrame();
    renderer.render(scene, camera);
    return;
  }

  if (mode === 'paused') {
    if (input.wasPressed('KeyP', 'Escape')) {
      mode = 'flying';
      showOnly(null);
    }
    input.endFrame();
    renderer.render(scene, camera);
    return;
  }

  if (mode === 'flying') {
    if (input.wasPressed('KeyP', 'Escape')) {
      mode = 'paused';
      showOnly(pauseScreen);
      input.endFrame();
      renderer.render(scene, camera);
      return;
    }
    if (input.wasPressed('KeyM')) {
      backToTitle();
      input.endFrame();
      return;
    }
    if (input.wasPressed('KeyR')) {
      startMission(missions.current.id);
      input.endFrame();
      return;
    }
    if (input.wasPressed('KeyC')) {
      cameraMode = cameraMode === 'chase' ? 'cockpit' : 'chase';
    }

    const vyBefore = Math.sin(aircraft.state.pitch) * aircraft.state.speed;
    const status = aircraft.step(dt, input, terrain);
    const res = missions.update(dt, aircraft, {
      onRing: () => audio.ring(),
      onLowPass: () => audio.ring(),
      onFinish: (detail) => {
        audio.touchdown();
        endFlight('MISSION COMPLETE', detail, missions.score);
      },
      onFail: (detail) => {
        endFlight('SORTIE OVER', detail, missions.score);
      },
    });
    if (status === 'landed' || status === 'crashed') {
      const out = missions.onAircraft(status, aircraft);
      if (out.status === 'finished') {
        audio.touchdown();
        endFlight('MISSION COMPLETE', out.detail, out.score);
      } else if (out.status === 'failed') {
        if (status === 'crashed') audio.crash();
        endFlight(status === 'crashed' ? 'CRASHED' : 'SORTIE OVER', out.detail, out.score);
      }
    }
    lastAircraftStatus = status;
    updateCamera(dt);
    updateWarnings(dt, vyBefore);
    hud.update(aircraft.state, vyBefore, missions);
    audio.engine(aircraft.state.throttle, aircraft.state.speed);
    input.endFrame();
  }

  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

document.querySelectorAll('.mission-btn[data-mission]').forEach((btn) => {
  btn.addEventListener('click', () => startMission(btn.dataset.mission));
});
document.getElementById('resume-btn').addEventListener('click', () => {
  mode = 'flying';
  showOnly(null);
});
document.getElementById('again-btn').addEventListener('click', () => {
  startMission(missions.current.id);
});
document.getElementById('menu-btn').addEventListener('click', () => backToTitle());

frame();
