import * as THREE from 'three';
import { BREEDS } from '../../shared/breeds.js';

let sharedGradientMap = null;

export function getToonGradientMap() {
  if (sharedGradientMap) return sharedGradientMap;
  const data = new Uint8Array([
    105, 105, 105, 255,
    185, 185, 185, 255,
    255, 255, 255, 255
  ]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  sharedGradientMap = tex;
  return tex;
}

function makeToonMat(color) {
  return new THREE.MeshToonMaterial({
    color: new THREE.Color(color),
    gradientMap: getToonGradientMap()
  });
}

const OUTLINE_MAT = new THREE.MeshBasicMaterial({
  color: 0x221510,
  side: THREE.BackSide
});

function addWithOutline(parent, geometry, material, outlineScale = 1.07) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  const outline = new THREE.Mesh(geometry, OUTLINE_MAT);
  outline.scale.setScalar(outlineScale);
  mesh.add(outline);
  parent.add(mesh);
  return mesh;
}

export function createDogRig(breedId = 'pomeranian') {
  const breed = BREEDS[breedId] || BREEDS.pomeranian;
  const { colors, proportions } = breed;

  const root = new THREE.Group();
  root.scale.setScalar(proportions.scale);

  const primaryMat = makeToonMat(colors.primary);
  const secondaryMat = makeToonMat(colors.secondary);
  const maneMat = makeToonMat(colors.mane);
  const earInnerMat = makeToonMat(colors.earInner);
  const muzzleMat = makeToonMat(colors.muzzle);
  const noseMat = makeToonMat(colors.nose);
  const eyeMat = new THREE.MeshBasicMaterial({ color: colors.eye });
  const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const mouthInsideMat = new THREE.MeshBasicMaterial({ color: 0x6b141a });
  const tongueMat = makeToonMat('#e3535f');

  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 0.62;
  root.add(bodyPivot);

  // Torso
  const torsoGeo = new THREE.CapsuleGeometry(
    proportions.bodyRadius,
    Math.max(0.25, proportions.bodyLen * 0.55),
    8,
    14
  );
  torsoGeo.rotateZ(Math.PI / 2);
  const torso = addWithOutline(bodyPivot, torsoGeo, primaryMat, 1.06);

  // Cream chest / belly patch
  const bellyGeo = new THREE.SphereGeometry(proportions.bodyRadius * 0.86, 12, 10);
  bellyGeo.scale(1.1, 0.85, 0.9);
  const belly = new THREE.Mesh(bellyGeo, secondaryMat);
  belly.position.set(proportions.bodyLen * 0.12, -0.08, 0);
  bodyPivot.add(belly);

  // Fluffy collar / mane (especially Pomeranian & Husky)
  let maneGroup = null;
  if (proportions.hasMane) {
    maneGroup = new THREE.Group();
    maneGroup.position.set(proportions.bodyLen * 0.36, 0.08, 0);
    const puffCount = 8;
    const puffGeo = new THREE.SphereGeometry(proportions.headRadius * 0.48, 10, 8);
    for (let i = 0; i < puffCount; i++) {
      const a = (i / puffCount) * Math.PI * 2;
      const puff = addWithOutline(maneGroup, puffGeo, maneMat, 1.08);
      puff.position.set(
        Math.cos(a) * 0.08,
        Math.sin(a) * proportions.headRadius * 0.62,
        Math.cos(a) * proportions.headRadius * 0.62
      );
    }
    bodyPivot.add(maneGroup);
  }

  // Four legs
  const legs = [];
  const legGeo = new THREE.CapsuleGeometry(0.11, 0.34, 6, 8);
  const legPositions = [
    [proportions.bodyLen * 0.30, -0.34, 0.22],
    [proportions.bodyLen * 0.30, -0.34, -0.22],
    [-proportions.bodyLen * 0.30, -0.34, 0.22],
    [-proportions.bodyLen * 0.30, -0.34, -0.22]
  ];
  for (const [lx, ly, lz] of legPositions) {
    const legPivot = new THREE.Group();
    legPivot.position.set(lx, ly + 0.16, lz);
    const legMesh = addWithOutline(legPivot, legGeo, primaryMat, 1.09);
    legMesh.position.y = -0.16;

    const pawGeo = new THREE.SphereGeometry(0.12, 8, 8);
    pawGeo.scale(1.2, 0.7, 1.0);
    const paw = addWithOutline(legPivot, pawGeo, secondaryMat, 1.09);
    paw.position.set(0.04, -0.36, 0);

    bodyPivot.add(legPivot);
    legs.push(legPivot);
  }

  // Tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(-proportions.bodyLen * 0.44, 0.20, 0);
  bodyPivot.add(tailPivot);

  if (proportions.tailStyle === 'plume') {
    for (let i = 0; i < 4; i++) {
      const puffGeo = new THREE.SphereGeometry(0.22 - i * 0.02, 10, 8);
      const puff = addWithOutline(tailPivot, puffGeo, i % 2 === 0 ? secondaryMat : maneMat, 1.08);
      const t = i / 3;
      puff.position.set(-0.08 + Math.sin(t * 2.3) * 0.26, 0.12 + t * 0.34, 0);
    }
  } else if (proportions.tailStyle === 'curl') {
    const torusGeo = new THREE.TorusGeometry(0.20, 0.095, 8, 16, Math.PI * 1.45);
    const tailMesh = addWithOutline(tailPivot, torusGeo, primaryMat, 1.09);
    tailMesh.position.set(-0.04, 0.18, 0);
    tailMesh.rotation.z = 0.4;
  } else if (proportions.tailStyle === 'stub') {
    const stubGeo = new THREE.SphereGeometry(0.14, 8, 8);
    const stub = addWithOutline(tailPivot, stubGeo, primaryMat, 1.1);
    stub.position.set(-0.08, 0.06, 0);
  } else {
    const tailGeo = new THREE.CapsuleGeometry(0.10, 0.42, 6, 8);
    const tailMesh = addWithOutline(tailPivot, tailGeo, primaryMat, 1.08);
    tailMesh.position.set(-0.14, 0.24, 0);
    tailMesh.rotation.z = 0.65;
  }

  // Head Group
  const headPivot = new THREE.Group();
  headPivot.position.set(proportions.bodyLen * 0.42, 0.34, 0);
  bodyPivot.add(headPivot);

  const headGeo = new THREE.SphereGeometry(proportions.headRadius, 14, 12);
  headGeo.scale(1.06, 0.98, 1.05);
  addWithOutline(headPivot, headGeo, primaryMat, 1.06);

  // Cheek tufts / white mask
  const cheekGeo = new THREE.SphereGeometry(proportions.headRadius * 0.68, 10, 10);
  cheekGeo.scale(0.85, 0.72, 1.18);
  const cheeks = new THREE.Mesh(cheekGeo, muzzleMat);
  cheeks.position.set(proportions.headRadius * 0.36, -0.07, 0);
  headPivot.add(cheeks);

  // Expressive Crazy Eyes (matching IMG_2622.jpeg!)
  const eyes = [];
  const pupils = [];
  const eyeRadius = breedId === 'chihuahua' ? 0.145 : 0.12;
  const eyeZ = proportions.headRadius * 0.56;
  const eyeX = proportions.headRadius * 0.68;
  const eyeY = proportions.headRadius * 0.24;

  for (const side of [1, -1]) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(eyeX, eyeY, side * eyeZ);

    const scleraGeo = new THREE.SphereGeometry(eyeRadius, 12, 10);
    const sclera = addWithOutline(eyeGroup, scleraGeo, whiteMat, 1.14);

    const pupilGeo = new THREE.SphereGeometry(eyeRadius * 0.46, 10, 8);
    const pupil = new THREE.Mesh(pupilGeo, eyeMat);
    pupil.position.set(eyeRadius * 0.68, 0, side * eyeRadius * 0.12);
    eyeGroup.add(pupil);

    const glintGeo = new THREE.SphereGeometry(eyeRadius * 0.16, 6, 6);
    const glint = new THREE.Mesh(glintGeo, whiteMat);
    glint.position.set(eyeRadius * 0.95, eyeRadius * 0.24, side * eyeRadius * 0.18);
    eyeGroup.add(glint);

    headPivot.add(eyeGroup);
    eyes.push(eyeGroup);
    pupils.push(pupil);
  }

  // Ears
  const ears = [];
  for (const side of [1, -1]) {
    const earPivot = new THREE.Group();
    earPivot.position.set(
      0.0,
      proportions.headRadius * 0.78,
      side * proportions.headRadius * 0.55
    );

    if (proportions.earFloppy) {
      const earGeo = new THREE.CapsuleGeometry(0.09, proportions.earHeight * 0.65, 6, 8);
      const earMesh = addWithOutline(earPivot, earGeo, maneMat, 1.09);
      earMesh.position.set(-0.04, -proportions.earHeight * 0.42, side * 0.08);
      earMesh.rotation.x = side * 0.25;
      earMesh.rotation.z = 0.2;
    } else {
      const earGeo = new THREE.ConeGeometry(0.14, proportions.earHeight, 8);
      const earMesh = addWithOutline(earPivot, earGeo, primaryMat, 1.09);
      earMesh.position.y = proportions.earHeight * 0.38;
      earMesh.rotation.x = side * 0.20;

      const innerGeo = new THREE.ConeGeometry(0.08, proportions.earHeight * 0.62, 6);
      const inner = new THREE.Mesh(innerGeo, earInnerMat);
      inner.position.set(0.05, proportions.earHeight * 0.32, 0);
      inner.rotation.x = side * 0.20;
      earPivot.add(inner);
    }

    headPivot.add(earPivot);
    ears.push(earPivot);
  }

  // Upper snout & nose
  const snoutX = proportions.headRadius * 0.78;
  const upperSnoutGeo = new THREE.BoxGeometry(proportions.snoutLen, 0.16, 0.28);
  const upperSnout = addWithOutline(headPivot, upperSnoutGeo, muzzleMat, 1.08);
  upperSnout.position.set(snoutX + proportions.snoutLen * 0.28, -0.02, 0);

  const noseGeo = new THREE.SphereGeometry(0.075, 8, 8);
  noseGeo.scale(0.9, 0.75, 1.15);
  const nose = addWithOutline(headPivot, noseGeo, noseMat, 1.1);
  nose.position.set(snoutX + proportions.snoutLen * 0.78, 0.05, 0);

  // Upper fangs
  const fangGeo = new THREE.ConeGeometry(0.032, 0.09, 5);
  for (const side of [1, -1]) {
    const fang = new THREE.Mesh(fangGeo, whiteMat);
    fang.position.set(snoutX + proportions.snoutLen * 0.56, -0.11, side * 0.085);
    fang.rotation.z = Math.PI;
    headPivot.add(fang);
  }

  // Mouth interior cavern (revealed when barking!)
  const mouthCavityGeo = new THREE.SphereGeometry(0.14, 10, 8);
  mouthCavityGeo.scale(0.9, 0.95, 1.0);
  const mouthCavity = new THREE.Mesh(mouthCavityGeo, mouthInsideMat);
  mouthCavity.position.set(snoutX + 0.02, -0.14, 0);
  headPivot.add(mouthCavity);

  // Articulated Lower Jaw + Fangs + Tongue
  const jawPivot = new THREE.Group();
  jawPivot.position.set(snoutX * 0.72, -0.14, 0);
  headPivot.add(jawPivot);

  const lowerJawGeo = new THREE.BoxGeometry(proportions.snoutLen * 0.92, 0.11, 0.24);
  const lowerJaw = addWithOutline(jawPivot, lowerJawGeo, muzzleMat, 1.09);
  lowerJaw.position.set(proportions.snoutLen * 0.44, -0.03, 0);

  // Lower fangs (extra prominent for Bulldog underbite!)
  const lowerFangScale = proportions.underbite ? 1.5 : 1.0;
  for (const side of [1, -1]) {
    const fang = new THREE.Mesh(fangGeo, whiteMat);
    fang.scale.setScalar(lowerFangScale);
    fang.position.set(proportions.snoutLen * 0.72, 0.05, side * 0.08);
    jawPivot.add(fang);
  }

  // Tongue
  const tongueGeo = new THREE.CapsuleGeometry(0.06, 0.14, 6, 8);
  tongueGeo.rotateZ(Math.PI / 2);
  const tongue = addWithOutline(jawPivot, tongueGeo, tongueMat, 1.1);
  tongue.position.set(proportions.snoutLen * 0.50, 0.04, 0);
  tongue.rotation.z = -0.15;

  return {
    breedId: breed.id,
    root,
    bodyPivot,
    headPivot,
    jawPivot,
    tailPivot,
    tongue,
    eyes,
    pupils,
    ears,
    legs,
    maneGroup,
    state: {
      barkIntensity: 0,
      targetBark: 0,
      burstFlash: 0,
      hitRecoil: 0,
      phase: Math.random() * Math.PI * 2,
      resultState: 'idle' // 'idle' | 'winner' | 'loser'
    }
  };
}

export function updateDogRig(rig, dt, elapsed) {
  const s = rig.state;
  s.barkIntensity += (s.targetBark - s.barkIntensity) * Math.min(1, dt * 18);
  s.burstFlash = Math.max(0, s.burstFlash - dt * 4.5);
  s.hitRecoil = Math.max(0, s.hitRecoil - dt * 5.2);

  const bark = Math.max(s.barkIntensity, s.burstFlash * 0.85);
  const wagSpeed = 5 + bark * 14 + (s.resultState === 'winner' ? 10 : 0);
  rig.tailPivot.rotation.y = Math.sin(elapsed * wagSpeed + s.phase) * (0.28 + bark * 0.35);

  // Jaw snaps wide open during barking!
  rig.jawPivot.rotation.z = -(0.06 + bark * 0.88);
  rig.tongue.scale.setScalar(0.85 + bark * 0.38);

  // Head rears back slightly and shakes with bark energy
  const shakeX = bark > 0.2 ? Math.sin(elapsed * 48) * bark * 0.06 : 0;
  const shakeY = bark > 0.2 ? Math.cos(elapsed * 42) * bark * 0.05 : 0;
  rig.headPivot.rotation.z = 0.06 + bark * 0.22 + shakeX - s.hitRecoil * 0.28;
  rig.headPivot.rotation.y = shakeY;

  // Crazy eyes pop wider on bark!
  const eyePop = 1 + bark * 0.28 + s.hitRecoil * 0.18;
  for (const eye of rig.eyes) {
    eye.scale.setScalar(eyePop);
  }
  for (const pupil of rig.pupils) {
    const pScale = 1 - bark * 0.22;
    pupil.scale.setScalar(pScale);
  }

  // Ears perk on bark
  for (let i = 0; i < rig.ears.length; i++) {
    const side = i === 0 ? 1 : -1;
    rig.ears[i].rotation.z = -0.05 + bark * 0.25 + Math.sin(elapsed * 12 + i) * bark * 0.08;
    rig.ears[i].rotation.x = side * bark * 0.08;
  }

  if (rig.maneGroup) {
    rig.maneGroup.scale.setScalar(1 + bark * 0.14);
  }

  // Body lunge / recoil / idle breathing / victory hop / defeat slump
  if (s.resultState === 'winner') {
    const hop = Math.abs(Math.sin(elapsed * 7.5 + s.phase)) * 0.42;
    rig.bodyPivot.position.y = 0.62 + hop;
    rig.bodyPivot.rotation.z = Math.sin(elapsed * 7.5) * 0.12;
  } else if (s.resultState === 'loser') {
    rig.bodyPivot.position.y = 0.48;
    rig.bodyPivot.rotation.z = -0.18 + Math.sin(elapsed * 3) * 0.04;
    rig.headPivot.rotation.z = -0.35;
    rig.jawPivot.rotation.z = -0.25;
  } else {
    const breath = Math.sin(elapsed * 3.2 + s.phase) * 0.025;
    const lunge = bark * 0.16 - s.hitRecoil * 0.26;
    rig.bodyPivot.position.y = 0.62 + breath + bark * 0.08;
    rig.bodyPivot.position.x = lunge;
    rig.bodyPivot.rotation.z = bark * 0.12 - s.hitRecoil * 0.24;
  }

  // Legs stomp slightly when barking
  for (let i = 0; i < rig.legs.length; i++) {
    const phaseOff = i * 1.1;
    rig.legs[i].rotation.z = Math.sin(elapsed * 16 + phaseOff) * bark * 0.18;
  }
}
