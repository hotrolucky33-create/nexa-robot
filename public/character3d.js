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
    color: "#2c9188",
    roughness: .62,
    metalness: .04
  });
  const identityAccent = new THREE.MeshStandardMaterial({ color: "#56b69d", roughness: .5 });
  const jacketTrim = new THREE.MeshStandardMaterial({ color: "#d7f0dc", roughness: .54 });
  const pants = new THREE.MeshStandardMaterial({ color: "#253c4c", roughness: .86 });
  const skin = new THREE.MeshStandardMaterial({ color: "#d99b73", roughness: .76 });
  const hair = new THREE.MeshStandardMaterial({ color: "#263039", roughness: .82 });
  const leather = new THREE.MeshStandardMaterial({ color: "#493c31", roughness: .86 });
  const straw = new THREE.MeshStandardMaterial({ color: "#d4ad63", roughness: .82 });
  const eyeWhite = new THREE.MeshStandardMaterial({ color: "#f5eee0", roughness: .36 });
  const eyeDark = new THREE.MeshStandardMaterial({ color: "#27353a", roughness: .4 });
  const waterGlow = new THREE.MeshBasicMaterial({
    color: "#79f0db",
    transparent: true,
    opacity: .76,
    depthWrite: false
  });
  const orange = new THREE.MeshStandardMaterial({
    color: "#f29b62",
    roughness: .48,
    metalness: .04
  });
  const brass = new THREE.MeshStandardMaterial({
    color: "#d6b16f",
    roughness: .38,
    metalness: .42
  });
  const bootMaterial = new THREE.MeshStandardMaterial({ color: "#172d39", roughness: .9 });
  const waterParticles = [];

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
  addMesh(backpack, new THREE.BoxGeometry(.61, .68, .28), leather, [0, 0, 0]);
  addMesh(backpack, new THREE.BoxGeometry(.49, .15, .3), orange, [0, .2, .02]);
  addMesh(backpack, new THREE.CapsuleGeometry(.25, .16, 4, 10), pants, [0, .48, -.01], [1, .8, 1]);
  addMesh(backpack, new THREE.BoxGeometry(.3, .2, .06), brass, [0, -.2, .17]);
  addMesh(backpack, new THREE.CylinderGeometry(.13, .13, .42, 12), jacketTrim, [-.38, -.08, -.02]);
  addMesh(backpack, new THREE.CylinderGeometry(.14, .14, .06, 12), brass, [-.38, .16, -.02]);
  for (const side of [-1, 1]) {
    addMesh(backpack, new THREE.BoxGeometry(.12, .26, .2), jacketTrim, [side * .34, -.13, 0]);
    addMesh(
      avatar,
      new THREE.BoxGeometry(.065, .76, .045),
      leather,
      [side * .21, 1.42, .29]
    ).rotation.z = side * -.2;
  }
  addMesh(avatar, new THREE.BoxGeometry(.08, .1, .06), brass, [0, 1.51, .33]);
  addMesh(avatar, new THREE.BoxGeometry(.13, .22, .05), identityAccent, [-.24, 1.57, .31]);
  addMesh(avatar, new THREE.BoxGeometry(.12, .2, .13), orange, [.31, 1.04, .26], [1, 1, .7]);

  const legs = [];
  const arms = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * .18, .83, 0);
    avatar.add(leg);
    addMesh(leg, new THREE.CapsuleGeometry(.145, .48, 4, 10), pants, [0, -.32, 0]);
    addMesh(leg, new THREE.BoxGeometry(.27, .16, .43), bootMaterial, [0, -.69, .1]);
    addMesh(leg, new THREE.BoxGeometry(.23, .045, .12), jacketTrim, [0, -.58, .27]);
    legs.push(leg);

    const arm = new THREE.Group();
    arm.position.set(side * .4, 1.79, 0);
    avatar.add(arm);
    addMesh(arm, new THREE.CapsuleGeometry(.135, .49, 4, 10), jacket, [0, -.3, 0]);
    addMesh(arm, new THREE.CylinderGeometry(.12, .13, .12, 12), jacketTrim, [0, -.54, .01]);
    addMesh(arm, new THREE.SphereGeometry(.13, 16, 12), leather, [0, -.68, .04]);
    addMesh(arm, new THREE.BoxGeometry(.16, .07, .13), orange, [0, -.36, .12]);
    arms.push(arm);
  }

  addMesh(avatar, new THREE.SphereGeometry(.34, 24, 18), skin, [0, 2.37, .02], [1, 1.08, .88]);
  addMesh(avatar, new THREE.SphereGeometry(.32, 20, 14), hair, [0, 2.52, -.035], [1, .64, .9]);
  addMesh(avatar, new THREE.CylinderGeometry(.41, .38, .075, 24), straw, [0, 2.65, .025]);
  addMesh(avatar, new THREE.CylinderGeometry(.24, .26, .12, 20), straw, [0, 2.72, .025]);
  addMesh(avatar, new THREE.ConeGeometry(.23, .36, 20), straw, [0, 2.94, .025]);
  addMesh(avatar, new THREE.CylinderGeometry(.26, .26, .045, 20), orange, [0, 2.77, .025]);
  for (const side of [-1, 1]) {
    addMesh(avatar, new THREE.SphereGeometry(.033, 10, 8), eyeWhite, [side * .115, 2.38, .311], [1, .85, .7]);
    addMesh(avatar, new THREE.SphereGeometry(.017, 8, 6), eyeDark, [side * .115, 2.38, .332]);
  }
  addMesh(avatar, new THREE.SphereGeometry(.035, 10, 8), skin, [0, 2.31, .315], [.8, .8, .8]);
  for (const side of [-1, 1]) {
    addMesh(avatar, new THREE.CapsuleGeometry(.018, .06, 3, 6), hair, [side * .115, 2.435, .305])
      .rotation.z = side * -.15;
  }
  addSegment(avatar, new THREE.Vector3(-.045, 2.28, .3), new THREE.Vector3(.045, 2.28, .3), .012, leather);
  addMesh(avatar, new THREE.TorusGeometry(.155, .045, 8, 24), orange, [0, 1.98, 0], [1, .55, .8]);
  addMesh(avatar, new THREE.BoxGeometry(.13, .27, .06), orange, [.13, 1.78, .27], [1, 1, .5])
    .rotation.z = -.16;
  addMesh(avatar, new THREE.BoxGeometry(.19, .23, .08), straw, [-.28, 1.18, .24]);
  addMesh(avatar, new THREE.BoxGeometry(.13, .06, .04), brass, [-.28, 1.08, .29]);

  const waterRing = addMesh(avatar, new THREE.TorusGeometry(.49, .018, 6, 40), waterGlow, [0, .075, 0]);
  waterRing.rotation.x = Math.PI / 2;
  const innerWaterRing = addMesh(avatar, new THREE.TorusGeometry(.37, .01, 6, 36), waterGlow, [0, .08, 0]);
  innerWaterRing.rotation.x = Math.PI / 2;
  for (let index = 0; index < 7; index += 1) {
    const particle = addMesh(
      avatar,
      new THREE.SphereGeometry(index % 3 === 0 ? .038 : .025, 10, 8),
      waterGlow,
      [0, 0, 0]
    );
    waterParticles.push(particle);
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
    waterRing,
    innerWaterRing,
    waterParticles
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
      model.waterRing.rotation.y = time * .45;
      model.innerWaterRing.rotation.y = -time * .62;
      model.waterParticles.forEach((particle, index) => {
        const angle = time * 1.15 + index * Math.PI * 2 / model.waterParticles.length;
        const radius = .47 + (index % 2) * .12;
        particle.position.set(
          Math.cos(angle) * radius,
          .22 + (index % 4) * .58 + Math.sin(time * 2 + index) * .035,
          Math.sin(angle) * .2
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
