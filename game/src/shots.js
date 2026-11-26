// Screenshot poses, one job: read ?shot= from the URL and describe the exact
// frozen scene the screenshot should show. The game renders its own code;
// the pose only picks the mission, the aircraft state and the camera.

export function getShotPose() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (!shot) return null;

  const poses = {
    // Cover: mid-flight chase view, next ring ahead, full HUD.
    cover: {
      mission: 'rings',
      aircraft: { x: 0, y: 85, z: 840, yaw: 0.52, pitch: 0, speed: 30, throttle: 0.65, fuel: 82, onGround: false },
      camera: 'chase',
    },
    // Final approach: the runway strip ahead, HUD live.
    landing: {
      mission: 'landing',
      aircraft: { x: 0, y: 95, z: 750, yaw: 0, pitch: -0.06, speed: 30, throttle: 0.3, fuel: 88, onGround: false },
      camera: 'chase',
    },
    // Cockpit camera: ring ahead through the windshield, instruments lit.
    cockpit: {
      mission: 'rings',
      aircraft: { x: 60, y: 95, z: 480, yaw: -0.22, pitch: 0, speed: 32, throttle: 0.7, fuel: 76, onGround: false },
      camera: 'cockpit',
    },
    // Parked on the strip: the aircraft up close, mountains behind.
    parked: {
      mission: 'landing',
      aircraft: { x: 0, y: 2, z: 260, yaw: 0, pitch: 0, speed: 0, throttle: 0, fuel: 100, onGround: true },
      camera: 'chase',
      cameraClose: true,
    },
  };
  return poses[shot] || null;
}
