import * as THREE from "/vendor/three/three.module.js";

const spriteWidth = 192;
const spriteHeight = 288;

function addMesh(parent, geometry, material, position, scale = null) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  if (scale) mesh.scale.set(...scale);
  parent.add(mesh);
  return mesh;
}

function addSegment(parent, start, end, radius, material) {
  const direction = new THREE.Vector3().subVectors(end, start);
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, direction.length(), 10),
    material
  );
  mesh.position.copy(start).add(end).multiplyScalar(.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  parent.add(mesh);
  return mesh;
}

function createModel(scene) {
  const avatar = new THREE.Group();
  scene.add(avatar);

  const jacket = new THREE.MeshStandardMaterial({
    color: "#123d66",
    roughness: .62,
    metalness: .04
  });
  const identityAccent = new THREE.MeshStandardMaterial({ color: "#58dddc", roughness: .5 });
  const jacketTrim = new THREE.MeshStandardMaterial({ color: "#58dddc", roughness: .42, metalness: .12 });
  const pants = new THREE.MeshStandardMaterial({ color: "#102b47", roughness: .82 });
  const skin = new THREE.MeshStandardMaterial({ color: "#d99b73", roughness: .76 });
  const hair = new THREE.MeshStandardMaterial({ color: "#182b3c", roughness: .82 });
  const leather = new THREE.MeshStandardMaterial({ color: "#183449", roughness: .78 });
  const tankMetal = new THREE.MeshStandardMaterial({ color: "#91adb7", roughness: .34, metalness: .58 });
  const eyeWhite = new THREE.MeshStandardMaterial({ color: "#f5eee0", roughness: .36 });
  const eyeDark = new THREE.MeshStandardMaterial({ color: "#27353a", roughness: .4 });
  const bubbleGlow = new THREE.MeshBasicMaterial({
    color: "#40bde5",
    transparent: true,
    opacity: .58,
    depthWrite: false
  });
  const brass = new THREE.MeshStandardMaterial({
    color: "#a9d8dc",
    roughness: .32,
    metalness: .55
  });
  const bootMaterial = new THREE.MeshStandardMaterial({ color: "#102337", roughness: .86 });
  const bubbleParticles = [];

  const torso = addMesh(
    avatar,
    new THREE.CapsuleGeometry(.37, .49, 5, 14),
    jacket,
    [0, 1.42, 0],
    [1, 1, .84]
  );
  addMesh(avatar, new THREE.CylinderGeometry(.31, .33, .13, 24), leather, [0, .86, 0], [1, 1, .84]);
  addMesh(avatar, new THREE.TorusGeometry(.31, .035, 8, 24), brass, [0, .88, 0], [1, 1, .84])
    .rotation.x = Math.PI / 2;
  addMesh(avatar, new THREE.CylinderGeometry(.13, .15, .2, 16), skin, [0, 2.08, 0]);

  const backpack = new THREE.Group();
  backpack.position.set(0, 1.42, -.34);
  avatar.add(backpack);
  addMesh(backpack, new THREE.BoxGeometry(.48, .55, .18), leather, [0, 0, 0]);
  addMesh(backpack, new THREE.BoxGeometry(.34, .18, .08), tankMetal, [0, .28, -.02]);
  addMesh(backpack, new THREE.BoxGeometry(.3, .16, .08), brass, [0, -.3, -.02]);
  for (const side of [-1, 1]) {
    addMesh(backpack, new THREE.CylinderGeometry(.135, .135, .84, 16), tankMetal, [side * .22, 0, -.015]);
    addMesh(backpack, new THREE.CylinderGeometry(.145, .145, .07, 16), jacketTrim, [side * .22, .31, -.015]);
    addMesh(backpack, new THREE.CylinderGeometry(.145, .145, .07, 16), jacketTrim, [side * .22, -.31, -.015]);
    addMesh(backpack, new THREE.CylinderGeometry(.075, .075, .1, 12), brass, [side * .22, .49, -.015]);
    const tankBand = addMesh(backpack, new THREE.TorusGeometry(.136, .015, 6, 18), identityAccent, [side * .22, .08, -.015]);
    tankBand.rotation.x = Math.PI / 2;
  }
  addMesh(backpack, new THREE.BoxGeometry(.12, .32, .11), brass, [0, .34, -.01]);
  for (const side of [-1, 1]) {
    addMesh(
      avatar,
      new THREE.BoxGeometry(.065, .76, .045),
      leather,
      [side * .21, 1.42, .29]
    ).rotation.z = side * -.2;
  }
  addMesh(avatar, new THREE.BoxGeometry(.08, .1, .06), brass, [0, 1.51, .33]);
  addMesh(avatar, new THREE.BoxGeometry(.13, .22, .05), identityAccent, [-.24, 1.57, .31]);
  const pressureGauge = addMesh(avatar, new THREE.CylinderGeometry(.095, .095, .05, 18), brass, [.31, 1.13, .3]);
  pressureGauge.rotation.x = Math.PI / 2;
  addMesh(avatar, new THREE.CircleGeometry(.069, 18), bubbleGlow, [.31, 1.13, .328]);
  addSegment(avatar, new THREE.Vector3(-.18, 2.0, -.26), new THREE.Vector3(-.31, 1.62, .05), .022, leather);

  const legs = [];
  const arms = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * .18, .83, 0);
    avatar.add(leg);
    addMesh(leg, new THREE.CapsuleGeometry(.145, .48, 4, 10), pants, [0, -.32, 0]);
    addMesh(leg, new THREE.BoxGeometry(.27, .16, .43), bootMaterial, [0, -.69, .1]);
    addMesh(leg, new THREE.BoxGeometry(.23, .045, .12), jacketTrim, [0, -.58, .27]);
    addMesh(leg, new THREE.BoxGeometry(.25, .06, .38), leather, [0, -.76, .3]);
    legs.push(leg);

    const arm = new THREE.Group();
    arm.position.set(side * .4, 1.79, 0);
    avatar.add(arm);
    addMesh(arm, new THREE.CapsuleGeometry(.135, .49, 4, 10), jacket, [0, -.3, 0]);
    addMesh(arm, new THREE.CylinderGeometry(.12, .13, .12, 12), jacketTrim, [0, -.54, .01]);
    addMesh(arm, new THREE.SphereGeometry(.13, 16, 12), leather, [0, -.68, .04]);
    addMesh(arm, new THREE.BoxGeometry(.16, .07, .13), brass, [0, -.36, .12]);
    arms.push(arm);
  }

  addMesh(avatar, new THREE.SphereGeometry(.34, 24, 18), skin, [0, 2.37, .02], [1, 1.08, .88]);
  addMesh(avatar, new THREE.SphereGeometry(.32, 20, 14), hair, [0, 2.52, -.035], [1, .64, .9]);
  const helmetGlass = new THREE.MeshPhysicalMaterial({
    color: "#89e8ed",
    roughness: .12,
    metalness: .16,
    transparent: true,
    opacity: .32,
    clearcoat: 1,
    depthWrite: false
  });
  const helmet = addMesh(avatar, new THREE.SphereGeometry(.38, 32, 24), helmetGlass, [0, 2.38, .015], [1, 1.08, .98]);
  helmet.renderOrder = 1;
  const helmetRim = addMesh(avatar, new THREE.TorusGeometry(.345, .035, 8, 28), brass, [0, 2.39, .18]);
  helmetRim.renderOrder = 2;
  addMesh(avatar, new THREE.BoxGeometry(.17, .08, .1), leather, [0, 2.76, -.015]);
  addMesh(avatar, new THREE.SphereGeometry(.055, 12, 10), bubbleGlow, [0, 2.79, .035]);
  for (const side of [-1, 1]) {
    addMesh(avatar, new THREE.SphereGeometry(.033, 10, 8), eyeWhite, [side * .115, 2.38, .311], [1, .85, .7]);
    addMesh(avatar, new THREE.SphereGeometry(.017, 8, 6), eyeDark, [side * .115, 2.38, .332]);
  }
  addMesh(avatar, new THREE.SphereGeometry(.035, 10, 8), skin, [0, 2.31, .315], [.8, .8, .8]);
  for (const side of [-1, 1]) {
    addMesh(avatar, new THREE.CapsuleGeometry(.018, .06, 3, 6), hair, [side * .115, 2.435, .305]).rotation.z = side * -.15;
  }
  addSegment(avatar, new THREE.Vector3(-.045, 2.28, .3), new THREE.Vector3(.045, 2.28, .3), .012, leather);
  addMesh(avatar, new THREE.TorusGeometry(.17, .035, 8, 24), jacketTrim, [0, 1.98, 0], [1, .55, .8]);
  addMesh(avatar, new THREE.BoxGeometry(.13, .25, .07), brass, [.13, 1.78, .27], [1, 1, .5]).rotation.z = -.16;

  for (let index = 0; index < 7; index += 1) {
    const bubble = addMesh(
      avatar,
      new THREE.SphereGeometry(index % 3 === 0 ? .043 : .031, 12, 10),
      bubbleGlow,
      [0, 0, 0]
    );
    addMesh(bubble, new THREE.SphereGeometry(.012, 8, 6), eyeWhite, [.012, .012, .031], [.7, .7, .45]);
    bubbleParticles.push(bubble);
  }

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(.48, 28),
    new THREE.MeshBasicMaterial({ color: "#061a27", transparent: true, opacity: .25, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = .035;
  shadow.scale.set(1, .58, 1);
  avatar.add(shadow);

  return {
    avatar,
    jacket,
    identityAccent,
    torso,
    arms,
    legs,
    bubbleParticles
  };
}

export function createCharacterRenderer() {
  const canvas = document.createElement("canvas");
  canvas.width = spriteWidth;
  canvas.height = spriteHeight;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
    powerPreference: "low-power"
  });
  renderer.setSize(spriteWidth, spriteHeight, false);
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xdff6ff, 0x233640, 2.1));
  const keyLight = new THREE.DirectionalLight(0xffe1c0, 3.2);
  keyLight.position.set(-3, 6, 5);
  scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight(0x76dce2, 1.9);
  fillLight.position.set(4, 3, 2);
  scene.add(fillLight);
  const rimLight = new THREE.DirectionalLight(0x6da9ff, 2.3);
  rimLight.position.set(1, 4, -4);
  scene.add(rimLight);

  const camera = new THREE.PerspectiveCamera(31, spriteWidth / spriteHeight, .1, 30);
  camera.position.set(2.15, 2.2, 6.35);
  camera.lookAt(0, 1.47, 0);
  const model = createModel(scene);
  const sprites = new Map();
  const spriteContext = (sprite) => sprite.getContext("2d");

  return {
    getSprite(player, visual, time, backView = false) {
      const key = `${player.id}:${backView ? "back" : "front"}`;
      let sprite = sprites.get(key);
      if (!sprite) {
        sprite = document.createElement("canvas");
        sprite.width = spriteWidth;
        sprite.height = spriteHeight;
        sprite.lastPose = "";
        sprites.set(key, sprite);
      }

      const moving = visual.movement > .08;
      const frameRate = moving ? 18 : 10;
      const pose = [
        player.color || "#56b69d",
        player.alive,
        Math.round(visual.movement * 5),
        Math.floor(time * frameRate)
      ].join(":");
      if (sprite.lastPose === pose) return sprite;

      model.identityAccent.color.set(player.color || "#56b69d");
      model.avatar.rotation.y = backView ? Math.PI : 0;
      model.avatar.rotation.z = player.alive ? 0 : -.3;
      const phase = time * (moving ? 10 : 2.2);
      const stride = moving ? Math.sin(phase) * .48 : Math.sin(phase) * .025;
      model.avatar.position.y = Math.sin(phase * 2) * (moving ? .035 : .014);
      model.torso.rotation.z = moving ? -Math.sin(phase) * .035 : 0;
      model.arms[0].rotation.x = stride;
      model.arms[1].rotation.x = -stride;
      model.legs[0].rotation.x = -stride;
      model.legs[1].rotation.x = stride;
      model.bubbleParticles.forEach((particle, index) => {
        const angle = time * .9 + index * Math.PI * 2 / model.bubbleParticles.length;
        const rise = (time * .42 + index * .37) % 2.4;
        const radius = .46 + (index % 2) * .12;
        particle.position.set(
          Math.sin(angle) * radius,
          .32 + rise,
          -.08 + Math.cos(angle) * .22
        );
      });

      renderer.render(scene, camera);
      const context = spriteContext(sprite);
      context.clearRect(0, 0, spriteWidth, spriteHeight);
      context.drawImage(canvas, 0, 0);
      sprite.lastPose = pose;
      return sprite;
    },
    retainPlayers(players) {
      const activeIds = new Set(players.map((player) => player.id));
      for (const key of sprites.keys()) {
        const playerId = key.slice(0, key.lastIndexOf(":"));
        if (!activeIds.has(playerId)) sprites.delete(key);
      }
    }
  };
}
