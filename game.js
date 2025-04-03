import * as THREE from 'three';
import nipplejs from 'nipplejs';
import * as CANNON from 'cannon-es';
import CannonDebugger from 'https://cdn.jsdelivr.net/npm/cannon-es-debugger@1.0.0/dist/cannon-es-debugger.mjs';

const room = new WebsimSocket();

// Basic THREE.js setup
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('gameCanvas') });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;

// Physics world setup
const world = new CANNON.World({
  gravity: new CANNON.Vec3(0, -9.82, 0), // m/s²
});
// const cannonDebugger = new CannonDebugger(scene, world); // Optional: for debugging physics

// Ground
const groundGeometry = new THREE.PlaneGeometry(100, 100);
const groundMaterial = new THREE.MeshStandardMaterial({ color: 0x888888, side: THREE.DoubleSide });
const groundMesh = new THREE.Mesh(groundGeometry, groundMaterial);
groundMesh.rotation.x = -Math.PI / 2;
groundMesh.receiveShadow = true;
scene.add(groundMesh);

const groundBody = new CANNON.Body({
  type: CANNON.Body.STATIC,
  shape: new CANNON.Plane(),
});
groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0); // Rotate the physics plane to match the visual one
world.addBody(groundBody);

// Lighting
const ambientLight = new THREE.AmbientLight(0x404040);
scene.add(ambientLight);
const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
directionalLight.position.set(5, 10, 7.5);
directionalLight.castShadow = true;
scene.add(directionalLight);

// Skate park elements (Example: a simple ramp)
const rampShape = new CANNON.Box(new CANNON.Vec3(2, 0.5, 5));
const rampBody = new CANNON.Body({ mass: 0, shape: rampShape });
rampBody.position.set(0, 0.5, -10); // Position the ramp
rampBody.quaternion.setFromEuler(0, 0, -Math.PI / 12); // Tilt the ramp
world.addBody(rampBody);

const rampGeometry = new THREE.BoxGeometry(4, 1, 10); // Double the size for visuals
const rampMaterial = new THREE.MeshStandardMaterial({ color: 0x666666 });
const rampMesh = new THREE.Mesh(rampGeometry, rampMaterial);
rampMesh.position.copy(rampBody.position);
rampMesh.quaternion.copy(rampBody.quaternion);
rampMesh.castShadow = true;
rampMesh.receiveShadow = true;
scene.add(rampMesh);


// Player representation (Tiny Hawk)
const players = {}; // Store player objects { id: { mesh, body } }

function createPlayer(clientId) {
  const playerGroup = new THREE.Group(); // Use a group to easily rotate the model + board

  // Skateboard mesh
  const boardGeometry = new THREE.BoxGeometry(0.8, 0.05, 0.2);
  const boardMaterial = new THREE.MeshStandardMaterial({ color: 0x333333 });
  const boardMesh = new THREE.Mesh(boardGeometry, boardMaterial);
  boardMesh.position.y = 0.025; // Slightly above the physics body center
  playerGroup.add(boardMesh);

  // Tiny Hawk model (simplified as a capsule for now)
  const hawkGeometry = new THREE.CapsuleGeometry(0.15, 0.5, 4, 8);
  const hawkMaterial = new THREE.MeshStandardMaterial({ color: Math.random() * 0xffffff });
  const hawkMesh = new THREE.Mesh(hawkGeometry, hawkMaterial);
  hawkMesh.position.y = 0.3 + 0.05; // Position hawk on the board
  hawkMesh.castShadow = true;
  playerGroup.add(hawkMesh);

  scene.add(playerGroup);

  // Skateboard physics body
  const playerShape = new CANNON.Box(new CANNON.Vec3(0.4, 0.05, 0.1)); // Half extents
  const playerBody = new CANNON.Body({
    mass: 1, // mass of the player + board
    shape: playerShape,
    position: new CANNON.Vec3(Math.random() * 10 - 5, 1, Math.random() * 10 - 5),
    material: new CANNON.Material({ friction: 0.01, restitution: 0.3 }), // Low friction for sliding
    linearDamping: 0.1, // Simulate air resistance/friction
    angularDamping: 0.5, // Prevent infinite spinning
  });
  world.addBody(playerBody);

  return { mesh: playerGroup, body: playerBody, hawk: hawkMesh };
}

// Input state
const input = {
  forward: 0,
  turn: 0,
  jump: false,
  trickX: 0,
  trickY: 0,
};

// Joysticks
const joystickLeft = nipplejs.create({
  zone: document.getElementById('joystick-left'),
  mode: 'static',
  position: { left: '70px', bottom: '70px' },
  color: 'blue'
});

const joystickRight = nipplejs.create({
  zone: document.getElementById('joystick-right'),
  mode: 'static',
  position: { right: '70px', bottom: '70px' },
  color: 'red'
});

joystickLeft.on('move', (evt, data) => {
  const angle = data.angle.radian;
  const force = data.force;
  input.forward = Math.sin(angle) * force;
  input.turn = -Math.cos(angle) * force; // Negate for intuitive turning
});
joystickLeft.on('end', () => {
  input.forward = 0;
  input.turn = 0;
});

joystickRight.on('move', (evt, data) => {
    const angle = data.angle.radian;
    const force = data.force;
    input.trickX = Math.cos(angle) * force;
    input.trickY = Math.sin(angle) * force;
    // Trigger trick animations or states based on trickX/trickY
});
joystickRight.on('end', () => {
    input.trickX = 0;
    input.trickY = 0;
});


// Keyboard/Mouse controls
document.addEventListener('keydown', (event) => {
  switch (event.code) {
    case 'KeyW': case 'ArrowUp': input.forward = 1; break;
    case 'KeyS': case 'ArrowDown': input.forward = -1; break;
    case 'KeyA': case 'ArrowLeft': input.turn = 1; break;
    case 'KeyD': case 'ArrowRight': input.turn = -1; break;
    case 'Space': input.jump = true; break;
  }
});
document.addEventListener('keyup', (event) => {
  switch (event.code) {
    case 'KeyW': case 'ArrowUp': if (input.forward > 0) input.forward = 0; break;
    case 'KeyS': case 'ArrowDown': if (input.forward < 0) input.forward = 0; break;
    case 'KeyA': case 'ArrowLeft': if (input.turn > 0) input.turn = 0; break;
    case 'KeyD': case 'ArrowRight': if (input.turn < 0) input.turn = 0; break;
    case 'Space': input.jump = false; break;
  }
});

let lastMouseX = 0;
let lastMouseY = 0;
let isMouseDown = false;

document.addEventListener('mousedown', (e) => {
    isMouseDown = true;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
});

document.addEventListener('mouseup', () => {
    isMouseDown = false;
    input.trickX = 0;
    input.trickY = 0;
});

document.addEventListener('mousemove', (e) => {
    if (!isMouseDown) return;
    const deltaX = e.clientX - lastMouseX;
    const deltaY = e.clientY - lastMouseY;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;

    // Map mouse movement to trick input (adjust sensitivity as needed)
    input.trickX += deltaX * 0.05;
    input.trickY += deltaY * 0.05;

    // Clamp values if needed
    input.trickX = Math.max(-1, Math.min(1, input.trickX));
    input.trickY = Math.max(-1, Math.min(1, input.trickY));
});


// Websim setup
async function initializeGame() {
  await room.initialize();

  // Initialize self
  if (!players[room.clientId]) {
      players[room.clientId] = createPlayer(room.clientId);
      camera.position.set(0, 5, 10); // Initial camera offset
      camera.lookAt(players[room.clientId].mesh.position);
  }

  room.subscribePresence((presence) => {
    // Add new players / update existing ones
    for (const clientId in presence) {
      if (!players[clientId]) {
        players[clientId] = createPlayer(clientId);
         console.log(`Player ${room.peers[clientId]?.username || clientId} joined`);
      }
      const playerState = presence[clientId];
      const player = players[clientId];
      if (player && playerState) {
          // Directly set position and rotation from presence ONLY for remote players
          if (clientId !== room.clientId) {
              if (playerState.position) {
                 player.body.position.set(playerState.position.x, playerState.position.y, playerState.position.z);
              }
              if(playerState.quaternion) {
                  player.body.quaternion.set(playerState.quaternion.x, playerState.quaternion.y, playerState.quaternion.z, playerState.quaternion.w);
              }
          }
          // Update visual trick state (e.g., hawk rotation) for all players
          if (playerState.trickRotation) {
            player.hawk.rotation.set(playerState.trickRotation.x, playerState.trickRotation.y, playerState.trickRotation.z);
          }
      }
    }

    // Remove disconnected players
    for (const clientId in players) {
      if (!presence[clientId]) {
        console.log(`Player ${room.peers[clientId]?.username || clientId} left`);
        scene.remove(players[clientId].mesh);
        world.removeBody(players[clientId].body);
        delete players[clientId];
      }
    }
  });

    // No room state needed for this example yet
    // room.subscribeRoomState((currentRoomState) => { ... });

    // No presence requests needed yet
    // room.subscribePresenceUpdateRequests((updateRequest, fromClientId) => { ... });

    room.onmessage = (event) => {
        // Handle custom events if any (e.g., trick sounds)
    };


  // Start the game loop
  animate();
}


const fixedTimeStep = 1 / 60; // seconds
let lastTime;

function applyInputs(player, deltaTime) {
    const body = player.body;
    const forwardDir = new CANNON.Vec3();
    body.quaternion.vmult(new CANNON.Vec3(0, 0, -1), forwardDir); // Get forward direction based on current rotation
    forwardDir.y = 0; // Keep movement horizontal
    forwardDir.normalize();

    const rightDir = new CANNON.Vec3();
    body.quaternion.vmult(new CANNON.Vec3(1, 0, 0), rightDir);
    rightDir.y = 0;
    rightDir.normalize();


    const moveForce = 20; // Force applied for movement
    const turnTorque = 5; // Torque applied for turning

    // Apply forward/backward force
    if (input.forward !== 0) {
        const force = forwardDir.scale(input.forward * moveForce);
        body.applyForce(force, body.position); // Apply force at the center of mass
    }

    // Apply turning torque
    if (input.turn !== 0) {
        const torque = new CANNON.Vec3(0, input.turn * turnTorque, 0);
        body.applyTorque(torque);
    }

    // Apply jump impulse
    if (input.jump) {
        // Simple ground check: check if velocity in y is near zero
        // A more robust check would involve raycasting downwards
        if (Math.abs(body.velocity.y) < 0.1) {
            const jumpImpulse = new CANNON.Vec3(0, 5, 0); // Impulse strength
            body.applyImpulse(jumpImpulse, body.position);
        }
        input.jump = false; // Consume jump input
    }


    // Apply trick rotation visually (not affecting physics directly for simplicity)
    // Rotate the hawk mesh based on trick input
    const trickRotationSpeed = 2;
    player.hawk.rotation.x += input.trickY * trickRotationSpeed * deltaTime;
    player.hawk.rotation.z -= input.trickX * trickRotationSpeed * deltaTime; // Use Z for roll-like rotation

}

let presenceUpdateTimer = 0;
const presenceUpdateInterval = 1 / 20; // Send updates 20 times per second

function animate(time) {
  requestAnimationFrame(animate);

  const deltaTime = lastTime ? (time - lastTime) / 1000 : fixedTimeStep;
  lastTime = time;

  // Apply inputs to the local player
  const localPlayer = players[room.clientId];
  if (localPlayer) {
      applyInputs(localPlayer, deltaTime);
  }

  // Step the physics world
  world.step(fixedTimeStep, deltaTime);

  // Update visual positions and rotations from physics bodies
  for (const clientId in players) {
    const player = players[clientId];
    player.mesh.position.copy(player.body.position);
    player.mesh.quaternion.copy(player.body.quaternion);

     // For remote players, we *could* interpolate here for smoother visuals,
     // but for now, we directly set based on received presence data in the subscription.
  }

  // Update local player presence periodically
  presenceUpdateTimer += deltaTime;
   if (localPlayer && presenceUpdateTimer >= presenceUpdateInterval) {
      room.updatePresence({
          position: { x: localPlayer.body.position.x, y: localPlayer.body.position.y, z: localPlayer.body.position.z },
          quaternion: { x: localPlayer.body.quaternion.x, y: localPlayer.body.quaternion.y, z: localPlayer.body.quaternion.z, w: localPlayer.body.quaternion.w },
          trickRotation: { x: localPlayer.hawk.rotation.x, y: localPlayer.hawk.rotation.y, z: localPlayer.hawk.rotation.z }, // Send visual trick state
      });
      presenceUpdateTimer = 0;
  }


  // Update camera to follow local player
  if (localPlayer) {
      const offset = new THREE.Vector3(0, 3, 5); // Camera offset from player
      const cameraTargetPosition = new THREE.Vector3();
      localPlayer.mesh.getWorldPosition(cameraTargetPosition); // Get world position of the player mesh

      const cameraPosition = cameraTargetPosition.clone().add(offset);

      // Smooth camera movement (optional)
      camera.position.lerp(cameraPosition, 0.1);
      camera.lookAt(cameraTargetPosition);
  }


  // Render the scene
  renderer.render(scene, camera);
  // cannonDebugger.update(); // Update physics debugger if used
}


// Handle window resize
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}, false);


initializeGame();
`````` index.html
<!DOCTYPE html>
<html>
<head>
  <title>Tiny Hawks Pro Skater</title>
  <style>
    body { margin: 0; overflow: hidden; background-color: #f0f0f0; font-family: sans-serif; }
    canvas { display: block; }
    #joystick-left { position: absolute; bottom: 20px; left: 20px; width: 100px; height: 100px; opacity: 0.7; }
    #joystick-right { position: absolute; bottom: 20px; right: 20px; width: 100px; height: 100px; opacity: 0.7;}
    #instructions { position: absolute; top: 10px; left: 10px; background: rgba(0,0,0,0.5); color: white; padding: 10px; border-radius: 5px; font-size: 0.8em;}
  </style>
</head>
<body>
  <div id="instructions">
      <b>Controls:</b><br>
      WASD/Arrows or Left Stick: Move<br>
      Space or Tap Right Stick Area: Jump<br>
      Mouse Drag or Right Stick: Tricks (visual only)<br>
  </div>
  <canvas id="gameCanvas"></canvas>
  <div id="joystick-left"></div>
  <div id="joystick-right"></div>

  <script type="importmap">
    {
      "imports": {
        "three": "https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js",
        "nipplejs": "https://cdn.jsdelivr.net/npm/nipplejs@0.10.1/dist/nipplejs.js",
        "cannon-es": "https://cdn.jsdelivr.net/npm/cannon-es@0.20.0/dist/cannon-es.mjs",
        "cannon-es-debugger": "https://cdn.jsdelivr.net/npm/cannon-es-debugger@1.0.0/dist/cannon-es-debugger.mjs"
      }
    }
  </script>
  <script type="module" src="game.js"></script>
</body>
</html>

import * as THREE from 'three';
import nipplejs from 'nipplejs';
import * as CANNON from 'cannon-es';
import CannonDebugger from 'cannon-es-debugger';

const room = new WebsimSocket();

// Basic THREE.js setup
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xabcdef); // Sky blue background
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('gameCanvas'), antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap; // Softer shadows

// Physics world setup
const world = new CANNON.World({
  gravity: new CANNON.Vec3(0, -9.82 * 2, 0), // Slightly higher gravity for snappier feel
});
world.broadphase = new CANNON.SAPBroadphase(world); // Better performance broadphase
world.allowSleep = true; // Allow bodies to sleep when not moving
// const cannonDebugger = new CannonDebugger(scene, world); // Optional: for debugging physics

// Materials
const concreteMaterial = new CANNON.Material('concrete');
const skaterMaterial = new CANNON.Material('skater');

const contactMaterial = new CANNON.ContactMaterial(concreteMaterial, skaterMaterial, {
    friction: 0.05, // Low friction for sliding
    restitution: 0.2, // A bit of bounce
});
world.addContactMaterial(contactMaterial);


// Ground
const groundGeometry = new THREE.PlaneGeometry(100, 100);
const groundMaterial = new THREE.MeshStandardMaterial({ color: 0xaaaaaa, roughness: 0.8, metalness: 0.2 });
const groundMesh = new THREE.Mesh(groundGeometry, groundMaterial);
groundMesh.rotation.x = -Math.PI / 2;
groundMesh.receiveShadow = true;
scene.add(groundMesh);

const groundBody = new CANNON.Body({
  type: CANNON.Body.STATIC,
  shape: new CANNON.Plane(),
  material: concreteMaterial, // Assign material
});
groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
world.addBody(groundBody);

// Lighting
const ambientLight = new THREE.AmbientLight(0x666666);
scene.add(ambientLight);
const directionalLight = new THREE.DirectionalLight(0xffffff, 1.0);
directionalLight.position.set(10, 15, 10);
directionalLight.castShadow = true;
directionalLight.shadow.mapSize.width = 1024;
directionalLight.shadow.mapSize.height = 1024;
directionalLight.shadow.camera.near = 0.5;
directionalLight.shadow.camera.far = 50;
directionalLight.shadow.camera.left = -25;
directionalLight.shadow.camera.right = 25;
directionalLight.shadow.camera.top = 25;
directionalLight.shadow.camera.bottom = -25;
scene.add(directionalLight);
// const helper = new THREE.CameraHelper( directionalLight.shadow.camera ); // Optional: Debug shadow camera
// scene.add( helper );


// Skate park elements (Example: a simple ramp and a box)
function createRamp(position, rotationY = 0, angle = -Math.PI / 12) {
    const rampShape = new CANNON.Box(new CANNON.Vec3(2, 0.1, 4)); // Thin physics shape
    const rampBody = new CANNON.Body({
        mass: 0,
        shape: rampShape,
        material: concreteMaterial,
        position: new CANNON.Vec3(position.x, position.y + 0.1, position.z), // Adjust position slightly based on thickness
    });
    rampBody.quaternion.setFromEuler(0, rotationY, angle);
    world.addBody(rampBody);

    const rampGeometry = new THREE.BoxGeometry(4, 0.2, 8); // Visual geometry
    const rampMaterial = new THREE.MeshStandardMaterial({ color: 0x777788, roughness: 0.7 });
    const rampMesh = new THREE.Mesh(rampGeometry, rampMaterial);
    rampMesh.position.copy(rampBody.position);
    rampMesh.quaternion.copy(rampBody.quaternion);
    rampMesh.castShadow = true;
    rampMesh.receiveShadow = true;
    scene.add(rampMesh);
}

function createBox(position, size) {
    const boxShape = new CANNON.Box(new CANNON.Vec3(size.x / 2, size.y / 2, size.z / 2));
    const boxBody = new CANNON.Body({
        mass: 0,
        shape: boxShape,
        material: concreteMaterial,
        position: new CANNON.Vec3(position.x, position.y + size.y / 2, position.z),
    });
    world.addBody(boxBody);

    const boxGeometry = new THREE.BoxGeometry(size.x, size.y, size.z);
    const boxMaterial = new THREE.MeshStandardMaterial({ color: 0x886644, roughness: 0.9 });
    const boxMesh = new THREE.Mesh(boxGeometry, boxMaterial);
    boxMesh.position.copy(boxBody.position);
    boxMesh.castShadow = true;
    boxMesh.receiveShadow = true;
    scene.add(boxMesh);
}

createRamp(new THREE.Vector3(0, 0, -10));
createRamp(new THREE.Vector3(0, 0, 10), Math.PI, Math.PI / 12); // Flipped ramp opposite
createBox(new THREE.Vector3(10, 0, 0), new THREE.Vector3(2, 1, 5));
createBox(new THREE.Vector3(-10, 0, 0), new THREE.Vector3(2, 0.5, 2));


// Player representation (Tiny Hawk)
const players = {}; // Store player objects { id: { mesh, body, hawk } }

function createPlayer(clientId) {
    const playerGroup = new THREE.Group();

    // Skateboard mesh
    const boardGeometry = new THREE.BoxGeometry(0.9, 0.04, 0.25); // Slightly larger board
    const boardMaterial = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.4, metalness: 0.1 });
    const boardMesh = new THREE.Mesh(boardGeometry, boardMaterial);
    boardMesh.castShadow = true;
    boardMesh.position.y = 0.05; // Position relative to the group origin (physics center)
    playerGroup.add(boardMesh);

    // Wheels (simple cylinders)
    const wheelGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.05, 8);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.2 });
    const wheelPositions = [
        { x: -0.35, y: 0.0, z: 0.1 }, { x: 0.35, y: 0.0, z: 0.1 },
        { x: -0.35, y: 0.0, z: -0.1 }, { x: 0.35, y: 0.0, z: -0.1 }
    ];
    wheelPositions.forEach(pos => {
        const wheel = new THREE.Mesh(wheelGeo, wheelMat);
        wheel.position.set(pos.x, pos.y, pos.z);
        wheel.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2); // Rotate to align correctly
        wheel.castShadow = true;
        boardMesh.add(wheel); // Add wheels to the board mesh itself for correct positioning
    });


    // Tiny Hawk model (simple representation)
    const hawkBodyGeo = new THREE.CapsuleGeometry(0.12, 0.3, 4, 8);
    const hawkHeadGeo = new THREE.SphereGeometry(0.1, 8, 8);
    // Assign unique color based on clientId hash
    let hash = 0;
    for (let i = 0; i < clientId.length; i++) {
        hash = clientId.charCodeAt(i) + ((hash << 5) - hash);
    }
    const color = new THREE.Color().setHSL((hash % 360) / 360, 0.7, 0.6);
    const hawkMaterial = new THREE.MeshStandardMaterial({ color: color, roughness: 0.6 });

    const hawkBodyMesh = new THREE.Mesh(hawkBodyGeo, hawkMaterial);
    hawkBodyMesh.position.y = 0.15 + 0.05 + 0.04; // Position hawk slightly above the board
    hawkBodyMesh.castShadow = true;
    playerGroup.add(hawkBodyMesh);

    const hawkHeadMesh = new THREE.Mesh(hawkHeadGeo, hawkMaterial);
    hawkHeadMesh.position.y = hawkBodyMesh.position.y + 0.15 + 0.1; // Position head above body
    hawkHeadMesh.castShadow = true;
    playerGroup.add(hawkHeadMesh);

    scene.add(playerGroup);

    // Skateboard physics body - Shape is a simplified box slightly larger than the visual board
    const playerShape = new CANNON.Box(new CANNON.Vec3(0.45, 0.05, 0.15)); // Half extents, center is the body origin
    const playerBody = new CANNON.Body({
        mass: 70, // Approx mass in kg
        shape: playerShape,
        position: new CANNON.Vec3(Math.random() * 10 - 5, 1, Math.random() * 10 - 5),
        material: skaterMaterial, // Assign material
        linearDamping: 0.15, // Simulate friction/air resistance
        angularDamping: 0.8, // Higher angular damping to prevent excessive spinning
        allowSleep: false, // Keep player physics active
    });
    // Adjust center of mass slightly downwards for stability? (Optional)
    // playerBody.centerOfMassOffset.set(0, -0.02, 0);
    world.addBody(playerBody);

    // Return references to main group, body, and the hawk part for tricks
    return { mesh: playerGroup, body: playerBody, hawk: hawkBodyMesh };
}

// Input state
const input = {
  forward: 0,
  turn: 0,
  jump: false,
  jumpRequested: false,
  trickX: 0,
  trickY: 0,
};

// Joysticks
const joystickOptions = {
  mode: 'static',
  size: 100,
  threshold: 0.1, // Minimum movement to trigger
  fadeTime: 250 // Fade out faster
};

const joystickLeft = nipplejs.create({
  ...joystickOptions,
  zone: document.getElementById('joystick-left'),
  position: { left: '70px', bottom: '70px' },
  color: 'blue'
});

const joystickRight = nipplejs.create({
  ...joystickOptions,
  zone: document.getElementById('joystick-right'),
  position: { right: '70px', bottom: '70px' },
  color: 'red'
});

joystickLeft.on('move', (evt, data) => {
  const angle = data.angle.radian;
  const force = Math.min(data.force, 1.0); // Clamp force
  // Map angle to forward/turn, more intuitive mapping
  input.forward = Math.cos(angle) * force;
  input.turn = -Math.sin(angle) * force;
});
joystickLeft.on('end', () => {
  input.forward = 0;
  input.turn = 0;
});

joystickRight.on('move', (evt, data) => {
    const angle = data.angle.radian;
    const force = Math.min(data.force, 1.0);
    // Direct mapping for tricks
    input.trickX = Math.cos(angle) * force;
    input.trickY = Math.sin(angle) * force;
});
joystickRight.on('start', () => { // Treat tap/start as jump on right stick
    input.jumpRequested = true;
});
joystickRight.on('end', () => {
    input.trickX = 0;
    input.trickY = 0;
});


// Keyboard/Mouse controls
document.addEventListener('keydown', (event) => {
  if (event.repeat) return; // Ignore key repeats
  switch (event.code) {
    case 'KeyW': case 'ArrowUp': input.forward = 1; break;
    case 'KeyS': case 'ArrowDown': input.forward = -1; break;
    case 'KeyA': case 'ArrowLeft': input.turn = 1; break;
    case 'KeyD': case 'ArrowRight': input.turn = -1; break;
    case 'Space': input.jumpRequested = true; break;
  }
});
document.addEventListener('keyup', (event) => {
  switch (event.code) {
    case 'KeyW': case 'ArrowUp': if (input.forward > 0) input.forward = 0; break;
    case 'KeyS': case 'ArrowDown': if (input.forward < 0) input.forward = 0; break;
    case 'KeyA': case 'ArrowLeft': if (input.turn > 0) input.turn = 0; break;
    case 'KeyD': case 'ArrowRight': if (input.turn < 0) input.turn = 0; break;
    // No keyup needed for jumpRequested, it's consumed in the physics update
  }
});

let lastMouseX = 0;
let lastMouseY = 0;
let isMouseDown = false;
let mouseMoved = false;

document.addEventListener('mousedown', (e) => {
    // Prevent drag triggering on UI elements
    if (e.target !== renderer.domElement) return;
    isMouseDown = true;
    mouseMoved = false;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
});

document.addEventListener('mouseup', (e) => {
    if (!isMouseDown) return;
    isMouseDown = false;
    input.trickX = 0;
    input.trickY = 0;
     // If mouse didn't move significantly, treat it as a click/jump
    if (!mouseMoved && e.target === renderer.domElement) {
        input.jumpRequested = true;
    }
});

document.addEventListener('mousemove', (e) => {
    if (!isMouseDown) return;
    const deltaX = e.clientX - lastMouseX;
    const deltaY = e.clientY - lastMouseY;

    // Only register as moved if significant movement
    if (Math.abs(deltaX) > 2 || Math.abs(deltaY) > 2) {
       mouseMoved = true;
    }

    lastMouseX = e.clientX;
    lastMouseY = e.clientY;

    // Map mouse movement to trick input (adjust sensitivity)
    const sensitivity = 0.02;
    input.trickX = THREE.MathUtils.clamp(input.trickX + deltaX * sensitivity, -1, 1);
    input.trickY = THREE.MathUtils.clamp(input.trickY - deltaY * sensitivity, -1, 1); // Invert Y

});


// Websim setup
async function initializeGame() {
  await room.initialize();

  // Initialize self
  if (!players[room.clientId]) {
      players[room.clientId] = createPlayer(room.clientId);
      camera.position.set(0, 5, 10); // Initial camera offset
      camera.lookAt(players[room.clientId].mesh.position);
  }

  // Set initial presence
  const initialPlayer = players[room.clientId];
  if (initialPlayer) {
      room.updatePresence({
          position: { x: initialPlayer.body.position.x, y: initialPlayer.body.position.y, z: initialPlayer.body.position.z },
          quaternion: { x: initialPlayer.body.quaternion.x, y: initialPlayer.body.quaternion.y, z: initialPlayer.body.quaternion.z, w: initialPlayer.body.quaternion.w },
          trickRotation: { x: 0, y: 0, z: 0 }, // Initial trick state
      });
  }

  room.subscribePresence((presence) => {
    // Add new players / update existing ones
    for (const clientId in presence) {
      if (!players[clientId]) {
        players[clientId] = createPlayer(clientId);
         console.log(`Player ${room.peers[clientId]?.username || clientId} joined`);
      }
      const playerState = presence[clientId];
      const player = players[clientId];
      if (player && playerState) {
          // Directly set position and rotation for remote players
          if (clientId !== room.clientId) {
              if (playerState.position && player.body) {
                 // Check for NaN or invalid numbers before setting
                 if (isFinite(playerState.position.x) && isFinite(playerState.position.y) && isFinite(playerState.position.z)) {
                     player.body.position.set(playerState.position.x, playerState.position.y, playerState.position.z);
                 } else {
                     console.warn(`Received invalid position for ${clientId}:`, playerState.position);
                 }
              }
              if(playerState.quaternion && player.body) {
                   if (isFinite(playerState.quaternion.x) && isFinite(playerState.quaternion.y) && isFinite(playerState.quaternion.z) && isFinite(playerState.quaternion.w)) {
                       player.body.quaternion.set(playerState.quaternion.x, playerState.quaternion.y, playerState.quaternion.z, playerState.quaternion.w);
                   } else {
                       console.warn(`Received invalid quaternion for ${clientId}:`, playerState.quaternion);
                   }
              }
              // Reset velocity for remote players to prevent physics fighting the network sync
              player.body.velocity.set(0, 0, 0);
              player.body.angularVelocity.set(0, 0, 0);
          }
          // Update visual trick state (e.g., hawk rotation) for all players
          if (playerState.trickRotation && player.hawk) {
             // Apply trick rotation to the hawk mesh (body part)
             player.hawk.rotation.set(playerState.trickRotation.x, playerState.trickRotation.y, playerState.trickRotation.z);
          }
      }
    }

    // Remove disconnected players
    for (const clientId in players) {
      if (!presence[clientId]) {
        console.log(`Player ${room.peers[clientId]?.username || clientId} left`);
        if (players[clientId]) {
            scene.remove(players[clientId].mesh);
            if (players[clientId].body) { // Check if body exists before removing
                world.removeBody(players[clientId].body);
            }
            delete players[clientId];
        }
      }
    }
  });

    // No room state needed yet
    // room.subscribeRoomState((currentRoomState) => { ... });

    // No presence requests needed yet
    // room.subscribePresenceUpdateRequests((updateRequest, fromClientId) => { ... });

    room.onmessage = (event) => {
        // Handle custom events if any (e.g., trick sounds)
         const data = event.data;
          switch (data.type) {
            case "connected":
              console.log(`Client ${data.clientId}, ${data.username} connected`);
              // You could trigger a join effect here if desired
              break;
            case "disconnected":
              console.log(`Client ${data.clientId}, ${data.username} disconnected`);
              // You could trigger a leave effect here if desired
              break;
            // case 'trickSound': // Example for future
            //   playSound(data.soundType, data.position);
            //   break;
            default:
              console.log("Received message:", data);
          }
    };


  // Start the game loop
  animate();
}


const fixedTimeStep = 1 / 60; // seconds
let lastTime;
let accumulatedTime = 0;

// Physics constants
const moveForceMagnitude = 800; // Increased force for better acceleration
const turnTorqueMagnitude = 40; // Torque for turning
const jumpImpulseMagnitude = 400; // Impulse for jumping
const maxSpeed = 10; // Maximum linear speed (m/s)
const maxAngularSpeed = 5; // Maximum angular speed (rad/s)
const groundCheckDistance = 0.2; // Distance to check below the board for ground contact

function applyInputsAndPhysics(player, deltaTime) {
    const body = player.body;
    if (!body) return; // Skip if body doesn't exist

    // --- Ground Check ---
    const rayFrom = body.position.clone();
    const rayTo = body.position.clone();
    rayTo.y -= groundCheckDistance;
    const ray = new CANNON.Ray(rayFrom, rayTo);
    const result = new CANNON.RaycastResult();
    const isOnGround = world.raycastClosest(rayFrom, rayTo, {}, result);


    // --- Calculate Forward/Right Vectors based on Board Orientation ---
    const forwardDir = new CANNON.Vec3();
    body.quaternion.vmult(new CANNON.Vec3(1, 0, 0), forwardDir); // Assuming +X is forward on the model/physics body
    forwardDir.y = 0; // Project onto horizontal plane
    forwardDir.normalize();

    const rightDir = new CANNON.Vec3();
    body.quaternion.vmult(new CANNON.Vec3(0, 0, 1), rightDir); // Assuming +Z is right on the model/physics body
    rightDir.y = 0;
    rightDir.normalize();


    // --- Apply Movement Force (only if on ground) ---
    if (isOnGround && input.forward !== 0) {
        // Scale force based on current speed to reach maxSpeed quicker but not exceed it easily
        const currentSpeedAlongForceDir = body.velocity.dot(forwardDir);
        const speedFactor = Math.max(0, 1 - Math.abs(currentSpeedAlongForceDir) / maxSpeed); // Reduce force near max speed
        const force = forwardDir.scale(input.forward * moveForceMagnitude * speedFactor);
        body.applyForce(force, body.position); // Apply force at the center of mass
    }

    // --- Apply Turning Torque (only if on ground) ---
    if (isOnGround && input.turn !== 0) {
        // Scale torque based on angular speed
        const currentAngularSpeed = body.angularVelocity.y;
        const angularSpeedFactor = Math.max(0, 1 - Math.abs(currentAngularSpeed) / maxAngularSpeed);
        const torque = new CANNON.Vec3(0, -input.turn * turnTorqueMagnitude * angularSpeedFactor, 0); // Apply torque around Y axis
        body.applyTorque(torque);
    } else if (!isOnGround) {
        // Allow some air control (reduced torque)
        const airTurnTorque = turnTorqueMagnitude * 0.1;
         const torque = new CANNON.Vec3(0, -input.turn * airTurnTorque, 0);
         body.applyTorque(torque);
    }

    // --- Apply Jump Impulse ---
    if (input.jumpRequested && isOnGround) {
        // Apply impulse upwards
        const jumpImpulse = new CANNON.Vec3(0, jumpImpulseMagnitude, 0);
        body.applyImpulse(jumpImpulse, body.position); // Apply at center of mass
        input.jumpRequested = false; // Consume jump request
    } else {
        input.jumpRequested = false; // Consume if not on ground
    }

    // --- Speed Limiting ---
    if (body.velocity.lengthSquared() > maxSpeed * maxSpeed) {
        body.velocity.normalize();
        body.velocity.scale(maxSpeed, body.velocity);
    }
    // Optional: Limit vertical speed separately if needed

    // --- Angular Speed Limiting (around Y axis mainly) ---
     if (Math.abs(body.angularVelocity.y) > maxAngularSpeed) {
        body.angularVelocity.y = Math.sign(body.angularVelocity.y) * maxAngularSpeed;
     }


    // --- Apply Visual Trick Rotation ---
    // Rotate the hawk mesh based on trick input (visual only)
    const trickRotationSpeed = 5; // Increased speed for visual flair
    if (player.hawk) { // Check if hawk mesh exists
        // Apply rotations additively, but use lerp for smoothing towards target? Or just direct set?
        // Direct setting might look jerky. Additive feels more like control.
        player.hawk.rotation.x += input.trickY * trickRotationSpeed * deltaTime;
        player.hawk.rotation.z += input.trickX * trickRotationSpeed * deltaTime; // Use Z for roll-like rotation

         // Optional: Lerp back to zero when no input?
        if (input.trickX === 0 && input.trickY === 0) {
             player.hawk.rotation.x = THREE.MathUtils.lerp(player.hawk.rotation.x, 0, 0.1);
             player.hawk.rotation.z = THREE.MathUtils.lerp(player.hawk.rotation.z, 0, 0.1);
        }
    }
}

let presenceUpdateTimer = 0;
const presenceUpdateInterval = 1 / 30; // Send updates 30 times per second for smoother remote view

function animate(time) {
  requestAnimationFrame(animate);

  const rawDeltaTime = lastTime ? (time - lastTime) / 1000 : fixedTimeStep;
  lastTime = time;
  const deltaTime = Math.min(rawDeltaTime, 1/30); // Clamp delta time to prevent large physics steps if tabbed out

  accumulatedTime += deltaTime;

   // Apply inputs to the local player before stepping physics
   const localPlayer = players[room.clientId];
   if (localPlayer) {
       applyInputsAndPhysics(localPlayer, deltaTime); // Pass deltaTime for physics calculations
   }

  // Step the physics world with fixed timestep
  while (accumulatedTime >= fixedTimeStep) {
      world.step(fixedTimeStep);
      accumulatedTime -= fixedTimeStep;
  }


  // Update visual positions and rotations from physics bodies AFTER physics step
  for (const clientId in players) {
    const player = players[clientId];
    if (player && player.body && player.mesh) { // Ensure all parts exist
        // Interpolate visual position for smoothness (optional but recommended)
        // For simplicity here, direct copy:
        player.mesh.position.copy(player.body.position);
        player.mesh.quaternion.copy(player.body.quaternion);

        // Ensure the hawk part's visual rotation (tricks) is also applied
        // (it's handled within applyInputsAndPhysics for local, and via presence for remote)
    }
  }

  // Update local player presence periodically
  presenceUpdateTimer += deltaTime;
   if (localPlayer && localPlayer.body && presenceUpdateTimer >= presenceUpdateInterval) {
      // Check for NaN values before sending
       const pos = localPlayer.body.position;
       const quat = localPlayer.body.quaternion;
       const trickRot = localPlayer.hawk ? localPlayer.hawk.rotation : {x:0, y:0, z:0}; // Handle case where hawk might not exist yet

       if (isFinite(pos.x) && isFinite(pos.y) && isFinite(pos.z) &&
           isFinite(quat.x) && isFinite(quat.y) && isFinite(quat.z) && isFinite(quat.w)) {
           room.updatePresence({
               position: { x: pos.x, y: pos.y, z: pos.z },
               quaternion: { x: quat.x, y: quat.y, z: quat.z, w: quat.w },
               trickRotation: { x: trickRot.x, y: trickRot.y, z: trickRot.z },
           });
       } else {
           console.error("NaN detected in local player physics state, not sending update.");
           // Attempt to reset physics state?
           // localPlayer.body.position.set(0, 2, 0);
           // localPlayer.body.quaternion.set(0, 0, 0, 1);
           // localPlayer.body.velocity.set(0, 0, 0);
           // localPlayer.body.angularVelocity.set(0, 0, 0);
       }
      presenceUpdateTimer = 0;
   }


  // Update camera to follow local player
  if (localPlayer && localPlayer.mesh) {
      const cameraOffset = new THREE.Vector3(0, 4, 7); // Adjusted camera offset
      const playerWorldPos = new THREE.Vector3();
      localPlayer.mesh.getWorldPosition(playerWorldPos);

      // Rotate offset based on player's direction (quaternion)
      const rotatedOffset = cameraOffset.clone().applyQuaternion(localPlayer.mesh.quaternion);
      const cameraTargetPosition = playerWorldPos.clone().add(rotatedOffset);

      // Smooth camera position and lookAt
      const lerpFactor = 0.08;
      camera.position.lerp(cameraTargetPosition, lerpFactor);
      camera.lookAt(playerWorldPos); // Always look at the player's mesh position
  }


  // Render the scene
  renderer.render(scene, camera);
  // cannonDebugger.update(); // Update physics debugger if used
}


// Handle window resize
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}, false);


initializeGame().catch(err => console.error("Initialization failed:", err));


