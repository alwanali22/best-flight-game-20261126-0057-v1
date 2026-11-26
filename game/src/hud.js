// Cockpit instruments, one job: turn flight state into the HUD the pilot reads.
// The HUD is DOM plus a small canvas artificial horizon.

export function createHud() {
  const el = (id) => document.getElementById(id);
  const alt = el('alt');
  const spd = el('spd');
  const vs = el('vs');
  const hdg = el('hdg');
  const strip = el('compass-strip');
  const score = el('score');
  const time = el('time');
  const rings = el('rings');
  const thrFill = el('thr-fill');
  const thrVal = el('thr');
  const fuelFill = el('fuel-fill');
  const fuelVal = el('fuel');
  const warning = el('warning');
  const missionName = el('mission-name');
  const objective = el('objective');
  const horizon = el('horizon');
  const hctx = horizon.getContext('2d');

  function fmtTime(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function drawHorizon(pitch, roll) {
    const w = 160;
    const h = 160;
    const cx = w / 2;
    const cy = h / 2;
    hctx.save();
    hctx.clearRect(0, 0, w, h);
    hctx.beginPath();
    hctx.arc(cx, cy, 78, 0, Math.PI * 2);
    hctx.clip();
    hctx.translate(cx, cy);
    hctx.rotate(-roll);
    const yOff = pitch * 120;
    hctx.fillStyle = '#2f7fc2';
    hctx.fillRect(-90, -90 + yOff, 180, 90);
    hctx.fillStyle = '#7a5a34';
    hctx.fillRect(-90, yOff, 180, 90);
    hctx.fillStyle = '#ffffff';
    hctx.fillRect(-90, yOff - 1, 180, 2);
    hctx.restore();
    // Fixed aircraft symbol.
    hctx.strokeStyle = '#ffb340';
    hctx.lineWidth = 3;
    hctx.beginPath();
    hctx.moveTo(cx - 34, cy);
    hctx.lineTo(cx - 10, cy);
    hctx.moveTo(cx + 10, cy);
    hctx.lineTo(cx + 34, cy);
    hctx.moveTo(cx, cy);
    hctx.lineTo(cx, cy + 8);
    hctx.stroke();
    hctx.beginPath();
    hctx.arc(cx, cy, 78, 0, Math.PI * 2);
    hctx.strokeStyle = 'rgba(140,220,255,0.5)';
    hctx.lineWidth = 2;
    hctx.stroke();
  }

  function compassText(headingDeg) {
    const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const idx = Math.round(headingDeg / 45) % 8;
    const ticks = [];
    for (let d = -90; d <= 90; d += 30) {
      const a = (headingDeg + d + 360) % 360;
      const label = a % 45 === 0 ? points[Math.round(a / 45) % 8] : String(a).padStart(3, '0');
      ticks.push(label);
    }
    return ticks.join('  ·  ');
  }

  return {
    setMission(name, obj) {
      missionName.textContent = name;
      objective.textContent = obj;
    },
    update(state, vy, mission) {
      const altFt = Math.max(0, Math.round(state.position.y * 3.28084));
      const spdKt = Math.round(state.speed * 1.94384);
      const vsFpm = Math.round(vy * 196.85);
      const headingDeg = Math.round(((-state.yaw * 180) / Math.PI % 360 + 360) % 360);
      alt.textContent = altFt.toLocaleString('en-US');
      spd.textContent = spdKt;
      vs.textContent = (vsFpm >= 0 ? '+' : '') + vsFpm;
      hdg.textContent = String(headingDeg).padStart(3, '0');
      strip.textContent = compassText(headingDeg);
      score.textContent = mission.score.toLocaleString('en-US');
      time.textContent = fmtTime(mission.time);
      rings.textContent = `${mission.ringsDone}/${mission.ringsTotal}`;
      thrFill.style.width = `${Math.round(state.throttle * 100)}%`;
      thrVal.textContent = `${Math.round(state.throttle * 100)}%`;
      fuelFill.style.width = `${Math.round(state.fuel)}%`;
      fuelVal.textContent = `${Math.round(state.fuel)}%`;
      fuelFill.style.background = state.fuel < 20
        ? 'linear-gradient(90deg,#ff5d47,#ff2f1e)'
        : 'linear-gradient(90deg,#ffb340,#ff7847)';
      drawHorizon(state.pitch, state.roll);
    },
    warn(text) {
      warning.textContent = text || '';
    },
  };
}
