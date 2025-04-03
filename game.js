import * as THREE from 'three';
import nipplejs from 'nipplejs';
import * as CANNON from 'cannon-es';
import CannonDebugger from 'cannon-es-debugger'; 

const room = new WebsimSocket();

// Basic THREE.js setup
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xabcdef); 
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('gameCanvas'), antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap; 

// Physics world setup
const world = new CANNON.World({
  gravity: new CANNON.Vec3(0, -9.82 * 2, 0), 
});
world.broadphase = new CANNON.SAPBroadphase(world); 
world.allowSleep = true; 

// Materials
const concreteMaterial = new CANNON.Material('concrete');
const skaterMaterial = new CANNON.Material('skater');

const contactMaterial = new CANNON.ContactMaterial(concreteMaterial, skaterMaterial, {
    friction: 0.05, 
    restitution: 0.2, 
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
  material: concreteMaterial, 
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

// Skate park elements 
function createRamp(position, rotationY = 0, angle = -Math.PI / 12) {
    const rampShape = new CANNON.Box(new CANNON.Vec3(2, 0.1, 4)); 
    const rampBody = new CANNON.Body({
        mass: 0,
        shape: rampShape,
        material: concreteMaterial,
        position: new CANNON.Vec3(position.x, position.y + 0.1, position.z), 
    });
    rampBody.quaternion.setFromEuler(0, rotationY, angle);
    world.addBody(rampBody);

    const rampGeometry = new THREE.BoxGeometry(4, 0.2, 8); 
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
createRamp(new THREE.Vector3(0, 0, 10), Math.PI, Math.PI / 12); 
createBox(new THREE.Vector3(10, 0, 0), new THREE.Vector3(2, 1, 5));
createBox(new THREE.Vector3(-10, 0, 0), new THREE.Vector3(2, 0.5, 2));


// Player representation 
const players = {}; 

function createPlayer(clientId) {
    const playerGroup = new THREE.Group();

    // Skateboard mesh
    const boardGeometry = new THREE.BoxGeometry(0.9, 0.04, 0.25); 
    const boardMaterial = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.4, metalness: 0.1 });
    const boardMesh = new THREE.Mesh(boardGeometry, boardMaterial);
    boardMesh.castShadow = true;
    boardMesh.position.y = 0.05; 
    playerGroup.add(boardMesh);

    // Wheels 
    const wheelGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.05, 8);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.2 });
    const wheelPositions = [
        { x: -0.35, y: 0.0, z: 0.1 }, { x: 0.35, y: 0.0, z: 0.1 },
        { x: -0.35, y: 0.0, z: -0.1 }, { x: 0.35, y: 0.0, z: -0.1 }
    ];
    wheelPositions.forEach(pos => {
        const wheel = new THREE.Mesh(wheelGeo, wheelMat);
        wheel.position.set(pos.x, pos.y, pos.z);
        wheel.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2); 
        wheel.castShadow = true;
        boardMesh.add(wheel); 
    });


    // Tiny Hawk model 
    const hawkBodyGeo = new THREE.CapsuleGeometry(0.12, 0.3, 4, 8);
    const hawkHeadGeo = new THREE.SphereGeometry(0.1, 8, 8);
    let hash = 0;
    for (let i = 0; i < clientId.length; i++) {
        hash = clientId.charCodeAt(i) + ((hash << 5) - hash);
    }
    const color = new THREE.Color().setHSL((hash % 360) / 360, 0.7, 0.6);
    const hawkMaterial = new THREE.MeshStandardMaterial({ color: color, roughness: 0.6 });

    const hawkBodyMesh = new THREE.Mesh(hawkBodyGeo, hawkMaterial);
    hawkBodyMesh.position.y = 0.15 + 0.05 + 0.04; 
    hawkBodyMesh.castShadow = true;
    playerGroup.add(hawkBodyMesh);

    const hawkHeadMesh = new THREE.Mesh(hawkHeadGeo, hawkMaterial);
    hawkHeadMesh.position.y = hawkBodyMesh.position.y + 0.15 + 0.1; 
    hawkHeadMesh.castShadow = true;
    playerGroup.add(hawkHeadMesh);

    scene.add(playerGroup);

    // Skateboard physics body 
    const playerShape = new CANNON.Box(new CANNON.Vec3(0.45, 0.05, 0.15)); 
    const playerBody = new CANNON.Body({
        mass: 70, 
        shape: playerShape,
        position: new CANNON.Vec3(Math.random() * 10 - 5, 1, Math.random() * 10 - 5),
        material: skaterMaterial, 
        linearDamping: 0.15, 
        angularDamping: 0.8, 
        allowSleep: false, 
    });
    playerBody.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), 0); 

    world.addBody(playerBody);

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
  threshold: 0.1, 
  fadeTime: 250 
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
  const force = Math.min(data.force, 1.0); 
  input.forward = Math.sin(angle) * force;
  input.turn = -Math.cos(angle) * force; 
});
joystickLeft.on('end', () => {
  input.forward = 0;
  input.turn = 0;
});

joystickRight.on('move', (evt, data) => {
    const angle = data.angle.radian;
    const force = Math.min(data.force, 1.0);
    input.trickX = Math.cos(angle) * force;
    input.trickY = Math.sin(angle) * force;
});
joystickRight.on('start', () => { 
    input.jumpRequested = true;
});
joystickRight.on('end', () => {
    input.trickX = 0;
    input.trickY = 0;
});


// Keyboard/Mouse controls
document.addEventListener('keydown', (event) => {
  if (event.repeat) return; 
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
  }
});

let lastMouseX = 0;
let lastMouseY = 0;
let isMouseDown = false;
let mouseMoved = false;

document.addEventListener('mousedown', (e) => {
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
     if (!mouseMoved && e.target === renderer.domElement) {
        input.jumpRequested = true;
    }
});

document.addEventListener('mousemove', (e) => {
    if (!isMouseDown) return;
    const deltaX = e.clientX - lastMouseX;
    const deltaY = e.clientY - lastMouseY;

    if (Math.abs(deltaX) > 2 || Math.abs(deltaY) > 2) {
       mouseMoved = true;
    }

    lastMouseX = e.clientX;
    lastMouseY = e.clientY;

    const sensitivity = 0.02;
    input.trickX = THREE.MathUtils.clamp(input.trickX + deltaX * sensitivity, -1, 1);
    input.trickY = THREE.MathUtils.clamp(input.trickY - deltaY * sensitivity, -1, 1); 
});


// Websim setup
async function initializeGame() {
  await room.initialize();

  // Initialize self
  if (!players[room.clientId]) {
      players[room.clientId] = createPlayer(room.clientId);
      camera.position.set(0, 5, 10); 
      camera.lookAt(players[room.clientId].mesh.position);
  }

  // Set initial presence
  const initialPlayer = players[room.clientId];
  if (initialPlayer && initialPlayer.body) {
      room.updatePresence({
          position: { x: initialPlayer.body.position.x, y: initialPlayer.body.position.y, z: initialPlayer.body.position.z },
          quaternion: { x: initialPlayer.body.quaternion.x, y: initialPlayer.body.quaternion.y, z: initialPlayer.body.quaternion.z, w: initialPlayer.body.quaternion.w },
          trickRotation: { x: 0, y: 0, z: 0 }, 
          color: initialPlayer.hawk.material.color.getHex(), 
      });
  }

  room.subscribePresence((presence) => {
    for (const clientId in presence) {
      if (!players[clientId]) {
        players[clientId] = createPlayer(clientId);
         console.log(`Player ${room.peers[clientId]?.username || clientId} joined`);
         if (presence[clientId]?.color && players[clientId].hawk) {
             players[clientId].hawk.material.color.setHex(presence[clientId].color);
             const headMesh = players[clientId].mesh.children.find(child => child.geometry instanceof THREE.SphereGeometry);
             if (headMesh) headMesh.material.color.setHex(presence[clientId].color);
         }
      }
      const playerState = presence[clientId];
      const player = players[clientId];
      if (player && playerState) {
          if (clientId !== room.clientId) {
              if (playerState.position && player.body) {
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
              player.body.velocity.set(0, 0, 0);
              player.body.angularVelocity.set(0, 0, 0);
              player.body.sleep(); 
          }
          if (playerState.trickRotation && player.hawk) {
             player.hawk.rotation.set(playerState.trickRotation.x, playerState.trickRotation.y, playerState.trickRotation.z);
          }
          if (playerState.color && player.hawk && player.hawk.material.color.getHex() !== playerState.color) {
               player.hawk.material.color.setHex(playerState.color);
               const headMesh = player.mesh.children.find(child => child.geometry instanceof THREE.SphereGeometry);
               if (headMesh) headMesh.material.color.setHex(playerState.color);
           }
      }
    }

    for (const clientId in players) {
      if (!presence[clientId]) {
        console.log(`Player ${room.peers[clientId]?.username || clientId} left`);
        if (players[clientId]) {
            scene.remove(players[clientId].mesh);
            if (players[clientId].body) { 
                world.removeBody(players[clientId].body);
            }
            delete players[clientId];
        }
      }
    }
  });

    room.onmessage = (event) => {
        const data = event.data;
          switch (data.type) {
            case "connected":
              console.log(`Client ${data.clientId}, ${data.username} connected`);
              break;
            case "disconnected":
              console.log(`Client ${data.clientId}, ${data.username} disconnected`);
              break;
            default:
              break;
          }
    };


  animate();
}


const fixedTimeStep = 1 / 60; 
let lastTime;
let accumulatedTime = 0;

// Physics constants
const moveForceMagnitude = 1000; 
const turnTorqueMagnitude = 60; 
const jumpImpulseMagnitude = 500; 
const maxSpeed = 12; 
const maxAngularSpeed = 6; 
const groundCheckDistance = 0.25; 
const groundCheckOffset = 0.1; 

function applyInputsAndPhysics(player, deltaTime) {
    const body = player.body;
    if (!body) return; 

    const rayFrom = body.position.clone();
    rayFrom.y += groundCheckOffset; 
    const rayTo = body.position.clone();
    rayTo.y -= groundCheckDistance;
    const ray = new CANNON.Ray(rayFrom, rayTo);
    const result = new CANNON.RaycastResult();
    const isOnGround = world.raycastClosest(rayFrom, rayTo, { skipBackfaces: true }, result);


    const forwardDir = new CANNON.Vec3();
    body.quaternion.vmult(new CANNON.Vec3(0, 0, -1), forwardDir); 
    forwardDir.y = 0; 
    forwardDir.normalize();

    if (isOnGround && input.forward !== 0) {
        const currentSpeedAlongForceDir = body.velocity.dot(forwardDir);
        const speedFactor = Math.max(0, 1 - Math.abs(currentSpeedAlongForceDir) / maxSpeed); 
        const force = forwardDir.scale(input.forward * moveForceMagnitude * speedFactor);
        body.applyForce(force, body.position); 
    }

    if (isOnGround && input.turn !== 0) {
        const currentAngularSpeed = body.angularVelocity.y;
        const angularSpeedFactor = Math.max(0, 1 - Math.abs(currentAngularSpeed) / maxAngularSpeed);
        const torque = new CANNON.Vec3(0, input.turn * turnTorqueMagnitude * angularSpeedFactor, 0); 
        body.applyTorque(torque);
    } else if (!isOnGround) {
        const airTurnTorque = turnTorqueMagnitude * 0.1;
         const torque = new CANNON.Vec3(0, input.turn * airTurnTorque, 0);
         body.applyTorque(torque);
    }

    if (input.jumpRequested && isOnGround) {
        if (body.velocity.y < 1.0) {
            const jumpImpulse = new CANNON.Vec3(0, jumpImpulseMagnitude, 0);
            body.applyImpulse(jumpImpulse, body.position); 
        }
        input.jumpRequested = false; 
    } else if (input.jumpRequested && !isOnGround) {
        input.jumpRequested = false; 
    }

    const horizontalVelocity = new CANNON.Vec3(body.velocity.x, 0, body.velocity.z);
    if (horizontalVelocity.lengthSquared() > maxSpeed * maxSpeed) {
        horizontalVelocity.normalize();
        horizontalVelocity.scale(maxSpeed, horizontalVelocity);
        body.velocity.x = horizontalVelocity.x;
        body.velocity.z = horizontalVelocity.z;
    }

     if (Math.abs(body.angularVelocity.y) > maxAngularSpeed) {
        body.angularVelocity.y = Math.sign(body.angularVelocity.y) * maxAngularSpeed;
     }


    const trickRotationSpeed = 5; 
    if (player.hawk) { 
        const targetRotationX = input.trickY * Math.PI * 0.5; 
        const targetRotationZ = -input.trickX * Math.PI * 0.5; 

        player.hawk.rotation.x = THREE.MathUtils.lerp(player.hawk.rotation.x, targetRotationX, 0.1);
        player.hawk.rotation.y = 0; 
        player.hawk.rotation.z = THREE.MathUtils.lerp(player.hawk.rotation.z, targetRotationZ, 0.1);

         if (input.trickX === 0 && input.trickY === 0) {
             player.hawk.rotation.x = THREE.MathUtils.lerp(player.hawk.rotation.x, 0, 0.1);
             player.hawk.rotation.z = THREE.MathUtils.lerp(player.hawk.rotation.z, 0, 0.1);
        }
    }
}

let presenceUpdateTimer = 0;
const presenceUpdateInterval = 1 / 30; 

function animate(time) {
  requestAnimationFrame(animate);

  const rawDeltaTime = lastTime ? (time - lastTime) / 1000 : fixedTimeStep;
  lastTime = time;
  const deltaTime = Math.min(rawDeltaTime, 1/30); 

  accumulatedTime += deltaTime;

   const localPlayer = players[room.clientId];
   if (localPlayer) {
       applyInputsAndPhysics(localPlayer, deltaTime); 
   }

  while (accumulatedTime >= fixedTimeStep) {
       for (const clientId in players) {
           if (players[clientId] && players[clientId].body && players[clientId].body.sleepState === CANNON.Body.SLEEPING) {
                if (clientId === room.clientId || players[clientId].body.velocity.lengthSquared() > 0.01) {
                      players[clientId].body.wakeUp();
                 }
           }
       }

      world.step(fixedTimeStep);
      accumulatedTime -= fixedTimeStep;
  }


  for (const clientId in players) {
    const player = players[clientId];
    if (player && player.body && player.mesh) { 
        if (clientId !== room.clientId) {
             player.mesh.position.lerp(player.body.position, 0.3);
             player.mesh.quaternion.slerp(player.body.quaternion, 0.3);
        } else {
             player.mesh.position.copy(player.body.position);
             player.mesh.quaternion.copy(player.body.quaternion);
        }
    }
  }

  presenceUpdateTimer += deltaTime;
   if (localPlayer && localPlayer.body && presenceUpdateTimer >= presenceUpdateInterval) {
      const pos = localPlayer.body.position;
       const quat = localPlayer.body.quaternion;
       const trickRot = localPlayer.hawk ? localPlayer.hawk.rotation : {x:0, y:0, z:0}; 

       if (isFinite(pos.x) && isFinite(pos.y) && isFinite(pos.z) &&
           isFinite(quat.x) && isFinite(quat.y) && isFinite(quat.z) && isFinite(quat.w)) {
           room.updatePresence({
               position: { x: pos.x, y: pos.y, z: pos.z },
               quaternion: { x: quat.x, y: quat.y, z: quat.z, w: quat.w },
               trickRotation: { x: trickRot.x, y: trickRot.y, z: trickRot.z },
           });
       } else {
           console.error("NaN detected in local player physics state, not sending update.");
       }
      presenceUpdateTimer = 0;
   }


  if (localPlayer && localPlayer.mesh && localPlayer.body) {
      const cameraOffset = new THREE.Vector3(0, 4, 7); 
      const playerWorldPos = new THREE.Vector3();
      localPlayer.mesh.getWorldPosition(playerWorldPos); 

      const lookAtOffset = localPlayer.body.velocity.clone().normalize().multiplyScalar(2); 
      lookAtOffset.y = 0; 
      const lookAtTarget = playerWorldPos.clone().add(lookAtOffset);
      lookAtTarget.y = playerWorldPos.y + 0.5; 

      const rotatedOffset = cameraOffset.clone().applyQuaternion(localPlayer.mesh.quaternion);
      const cameraTargetPosition = playerWorldPos.clone().add(rotatedOffset);

      const posLerpFactor = 0.08;
      const lookAtLerpFactor = 0.1;
      camera.position.lerp(cameraTargetPosition, posLerpFactor);
      const currentLookAt = new THREE.Vector3(); 
      camera.getWorldDirection(currentLookAt).multiplyScalar(-5).add(camera.position); 
      currentLookAt.lerp(lookAtTarget, lookAtLerpFactor);
      camera.lookAt(currentLookAt);
  }


  renderer.render(scene, camera);
}


window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}, false);


initializeGame().catch(err => console.error("Initialization failed:", err));