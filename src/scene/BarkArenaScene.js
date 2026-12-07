import * as THREE from 'three';
import { ARENAS } from '../../shared/arenas.js';
import { createDogRig, disposeDogRig, getToonGradientMap, updateDogRig } from './DogFactory.js';
import { BarkParticleSystem } from './ParticleSystem.js';

function createSignTexture(text, bgColor = '#7d4a31', textColor = '#f4e3c8') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#241610';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 88);

  ctx.fillStyle = textColor;
  ctx.font = 'bold 42px "Noto Sans JP", "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 50);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSkyGradientTexture(stops = ARENAS.plaza.skyStops) {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, stops[0]);
  grad.addColorStop(0.45, stops[1]);
  grad.addColorStop(0.75, stops[2]);
  grad.addColorStop(1.0, stops[3]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPlazaGroundTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#c8b29b';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 180; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const w = 14 + Math.random() * 34;
    const h = 8 + Math.random() * 18;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(90, 62, 42, 0.20)' : 'rgba(255, 242, 222, 0.18)';
    ctx.fillRect(x, y, w, h);
  }

  ctx.strokeStyle = 'rgba(42, 24, 16, 0.22)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 90; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 10 + Math.random() * 18, y + (Math.random() - 0.5) * 4);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addInkEdges(mesh, threshold = 24) {
  const edges = new THREE.EdgesGeometry(mesh.geometry, threshold);
  const line = new THREE.LineSegments(
    edges,
    new THREE.LineBasicMaterial({ color: 0x241610, transparent: true, opacity: 0.72 })
  );
  mesh.add(line);
}

export class BarkArenaScene {
  constructor(container) {
    this.container = container;
    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.shakeIntensity = 0;
    this.reducedMotion = false;
    this.feverActive = false;
    this.arenaTheme = 'plaza';
    this.spotlightSlot = null;
    this.camLookX = 0;
    this.camZoomOffset = 0;
    this.themeGroups = {};
    this.animFrame = null;
    this.pedestrians = [];
    this.dustMotes = null;
    this.dogs = [null, null];
    this.dogBreeds = ['pomeranian', 'shiba'];
    this.dogAccessories = ['none', 'none'];
    this.dogXOffset = 2.35;

    this.scene = new THREE.Scene();
    this.normalFogColor = new THREE.Color('#c48b66');
    this.feverFogColor = new THREE.Color('#d6633e');
    this.normalRimColor = new THREE.Color(ARENAS.plaza.rimColor);
    this.scene.background = new THREE.Color('#c8926d');
    this.scene.fog = new THREE.FogExp2('#c48b66', 0.022);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 120);
    this.baseCameraPos = new THREE.Vector3(0, 2.25, 8.2);
    this.camera.position.copy(this.baseCameraPos);
    this.camera.lookAt(0, 1.05, 0);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);

    this.particles = new BarkParticleSystem(this.scene);

    this.setupLights();
    this.buildPlazaEnvironment();
    this.buildThemeProps();
    this.setArenaTheme('plaza');
    this.setDogBreed(0, 'pomeranian', 'none');
    this.setDogBreed(1, 'shiba', 'none');
    this.updateResponsiveFraming(width, height);

    this.onResize = this.handleResize.bind(this);
    window.addEventListener('resize', this.onResize);
    this.animate();
  }

  setupLights() {
    this.hemiLight = new THREE.HemisphereLight(0xf8dcc0, 0x6f4b37, 1.15);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffe1b8, 1.5);
    this.sunLight.position.set(6, 11, 7);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 30;
    this.sunLight.shadow.camera.left = -9;
    this.sunLight.shadow.camera.right = 9;
    this.sunLight.shadow.camera.top = 7;
    this.sunLight.shadow.camera.bottom = -4;
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0xffb578, 0.58);
    this.rimLight.position.set(-7, 4, -8);
    this.scene.add(this.rimLight);
  }

  buildPlazaEnvironment() {
    const grad = getToonGradientMap();

    // Warm Dusk Sky Dome
    const skyGeo = new THREE.SphereGeometry(52, 24, 16);
    this.skyMat = new THREE.MeshBasicMaterial({
      map: createSkyGradientTexture(),
      side: THREE.BackSide,
      fog: false
    });
    this.skyDome = new THREE.Mesh(skyGeo, this.skyMat);
    this.scene.add(this.skyDome);

    // Ground plaza
    const groundGeo = new THREE.PlaneGeometry(46, 36);
    this.groundMat = new THREE.MeshToonMaterial({
      color: new THREE.Color('#c8926b'),
      map: createPlazaGroundTexture(),
      gradientMap: grad
    });
    const ground = new THREE.Mesh(groundGeo, this.groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Sidewalk curb arc in background
    const curbGeo = new THREE.CylinderGeometry(8.5, 8.7, 0.14, 32, 1, false, Math.PI * 0.15, Math.PI * 0.7);
    const curbMat = new THREE.MeshToonMaterial({ color: '#845f46', gradientMap: grad });
    const curb = new THREE.Mesh(curbGeo, curbMat);
    curb.position.set(0, 0.04, -10.5);
    curb.receiveShadow = true;
    this.scene.add(curb);

    // Left Town Buildings ("カフェ" Cafe)
    this.buildTownhouse({
      x: -7.2,
      z: -5.8,
      w: 5.0,
      h: 5.8,
      d: 4.0,
      color: '#b88561',
      signText: 'カフェ',
      awningColor: '#7a452d',
      rotY: 0.28
    });
    this.buildTownhouse({
      x: -11.5,
      z: -8.2,
      w: 4.5,
      h: 6.8,
      d: 4.0,
      color: '#a37152',
      rotY: 0.22
    });

    // Right Town Buildings ("本屋" Bookstore)
    this.buildTownhouse({
      x: 7.4,
      z: -6.0,
      w: 5.0,
      h: 5.6,
      d: 4.0,
      color: '#b37f5c',
      signText: '本屋',
      awningColor: '#6b3e2b',
      rotY: -0.30
    });
    this.buildTownhouse({
      x: 11.8,
      z: -8.6,
      w: 4.6,
      h: 6.5,
      d: 4.0,
      color: '#9b6b4d',
      rotY: -0.22
    });

    // Center-back townhouses & skyline silhouettes
    this.buildTownhouse({
      x: -2.5,
      z: -10.4,
      w: 4.2,
      h: 5.2,
      d: 3.4,
      color: '#aa7a58',
      rotY: 0.08
    });

    const skylineMat = new THREE.MeshBasicMaterial({ color: '#9c6c52' });
    const skylineSpecs = [
      [-10, 4.5, -18, 2.8, 9],
      [-5.8, 5.2, -20, 3.2, 10.4],
      [-1.5, 4.0, -21, 2.5, 8],
      [2.5, 5.8, -22, 3.4, 11.6],
      [6.8, 4.4, -19, 2.8, 8.8],
      [11, 5.0, -20, 3.0, 10]
    ];
    for (const [sx, sy, sz, sw, sh] of skylineSpecs) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, 2), skylineMat);
      box.position.set(sx, sy - 1, sz);
      this.scene.add(box);
    }

    // Cafe Patio Tables & Chairs (nod to IMG_2622.jpeg left cafe!)
    this.buildCafePatio(-4.4, -2.5);
    this.buildCafePatio(-5.7, -2.9);

    // Vintage Streetlamp (mid-right like IMG_2622.jpeg)
    const lampGroup = new THREE.Group();
    lampGroup.position.set(2.4, 0, -6.2);
    const poleMat = new THREE.MeshToonMaterial({ color: '#2b1c15', gradientMap: grad });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 3.6, 8), poleMat);
    pole.position.y = 1.8;
    pole.castShadow = true;
    lampGroup.add(pole);

    const lantern = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.14, 0.36, 6),
      new THREE.MeshBasicMaterial({ color: '#ffe1a1' })
    );
    lantern.position.y = 3.72;
    lampGroup.add(lantern);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.22, 6), poleMat);
    cap.position.y = 4.0;
    lampGroup.add(cap);
    this.scene.add(lampGroup);

    // Vintage Bicycle on right foreground edge
    this.buildBicycle(4.6, 0, 1.35);

    // Soft ink grass blades & tiny plaza wildflowers
    const grassMat = new THREE.MeshBasicMaterial({ color: '#563c27' });
    const bladeGeo = new THREE.BoxGeometry(0.025, 0.16, 0.02);
    const flowerCenterMat = new THREE.MeshBasicMaterial({ color: '#f5d47a' });
    const flowerPetalMat = new THREE.MeshBasicMaterial({ color: '#fff3de' });
    const tuftSpots = [
      [-3.5, 1.3], [-1.9, -1.2], [0.4, 1.8], [2.6, -0.9], [3.5, 1.4], [-4.2, -0.4]
    ];
    for (let idx = 0; idx < tuftSpots.length; idx++) {
      const [gx, gz] = tuftSpots[idx];
      for (let b = 0; b < 3; b++) {
        const blade = new THREE.Mesh(bladeGeo, grassMat);
        blade.position.set(gx + (b - 1) * 0.055, 0.07, gz);
        blade.rotation.z = (b - 1) * 0.28;
        this.scene.add(blade);
      }
      if (idx % 2 === 0) {
        const flower = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 6), flowerPetalMat);
        flower.position.set(gx + 0.12, 0.03, gz + 0.08);
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), flowerCenterMat);
        dot.position.set(gx + 0.12, 0.045, gz + 0.08);
        this.scene.add(flower, dot);
      }
    }

    // Distant strolling silhouette pedestrians
    const pedMat = new THREE.MeshBasicMaterial({ color: '#5c3c2d' });
    for (let i = 0; i < 3; i++) {
      const ped = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.55, 4, 6), pedMat);
      body.position.y = 0.55;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 6), pedMat);
      head.position.y = 1.05;
      ped.add(body, head);
      ped.position.set(-4 + i * 4.2, 0, -7.8 - (i % 2) * 0.8);
      this.scene.add(ped);
      this.pedestrians.push({
        group: ped,
        dir: i % 2 === 0 ? 1 : -1,
        speed: 0.45 + i * 0.12,
        minX: -6,
        maxX: 6
      });
    }

    // Warm Dusk Dust Motes
    const moteCount = 42;
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePos[i * 3] = (Math.random() - 0.5) * 14;
      motePos[i * 3 + 1] = 0.4 + Math.random() * 3.8;
      motePos[i * 3 + 2] = -4 + Math.random() * 6;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    const moteMat = new THREE.PointsMaterial({
      color: 0xffe4b3,
      size: 0.075,
      transparent: true,
      opacity: 0.55
    });
    this.dustMotes = new THREE.Points(moteGeo, moteMat);
    this.scene.add(this.dustMotes);
  }

  buildCafePatio(x, z) {
    const grad = getToonGradientMap();
    const woodMat = new THREE.MeshToonMaterial({ color: '#6b402a', gradientMap: grad });
    const tableGroup = new THREE.Group();
    tableGroup.position.set(x, 0, z);

    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 12), woodMat);
    top.position.y = 0.72;
    addInkEdges(top);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.72, 8), woodMat);
    leg.position.y = 0.36;
    tableGroup.add(top, leg);

    for (const side of [-0.55, 0.55]) {
      const chair = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 0.28), woodMat);
      chair.position.set(side, 0.21, 0);
      addInkEdges(chair);
      tableGroup.add(chair);
    }
    this.scene.add(tableGroup);
  }

  buildTownhouse({ x, z, w, h, d, color, signText = null, awningColor = '#6e3f2c', rotY = 0 }) {
    const grad = getToonGradientMap();
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = rotY;

    const wallMat = new THREE.MeshToonMaterial({ color, gradientMap: grad });
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    wall.position.y = h / 2;
    wall.castShadow = true;
    wall.receiveShadow = true;
    addInkEdges(wall);
    group.add(wall);

    const roofMat = new THREE.MeshToonMaterial({ color: '#6b4230', gradientMap: grad });
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.35, d + 0.3), roofMat);
    roof.position.y = h + 0.16;
    addInkEdges(roof);
    group.add(roof);

    const darkWinMat = new THREE.MeshBasicMaterial({ color: '#4c3224' });
    const warmWinMat = new THREE.MeshBasicMaterial({ color: '#d49456' });
    const railMat = new THREE.MeshBasicMaterial({ color: '#2b1c15' });
    const rows = 2;
    const cols = 3;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const wx = (c - 1) * (w * 0.28);
        const wy = h * 0.52 + r * 1.4;
        const isLit = (r + c) % 3 === 1;
        const win = new THREE.Mesh(
          new THREE.PlaneGeometry(0.55, 0.82),
          isLit ? warmWinMat : darkWinMat
        );
        win.position.set(wx, wy, d / 2 + 0.02);
        addInkEdges(win);
        group.add(win);

        if (r === 1 && c === 1) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.14, 0.16), railMat);
          rail.position.set(wx, wy - 0.38, d / 2 + 0.09);
          group.add(rail);
        }
      }
    }

    if (signText) {
      const awning = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.72, 0.16, 1.1),
        new THREE.MeshToonMaterial({ color: awningColor, gradientMap: grad })
      );
      awning.position.set(0, 2.05, d / 2 + 0.48);
      awning.rotation.x = 0.28;
      addInkEdges(awning);
      group.add(awning);

      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(1.75, 0.65),
        new THREE.MeshBasicMaterial({ map: createSignTexture(signText) })
      );
      sign.position.set(0, 2.52, d / 2 + 0.06);
      group.add(sign);
    }

    this.scene.add(group);
  }

  buildBicycle(x, y, z) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = -0.55;

    const frameMat = new THREE.MeshBasicMaterial({ color: '#3b241b' });
    const wheelGeo = new THREE.TorusGeometry(0.42, 0.04, 6, 18);

    const w1 = new THREE.Mesh(wheelGeo, frameMat);
    w1.position.set(-0.55, 0.42, 0);
    const w2 = new THREE.Mesh(wheelGeo, frameMat);
    w2.position.set(0.55, 0.42, 0);

    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.05, 0.05), frameMat);
    bar.position.set(0, 0.72, 0);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.55, 0.05), frameMat);
    post.position.set(-0.2, 0.72, 0);
    post.rotation.z = 0.25;
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.45, 0.35), frameMat);
    handle.position.set(0.45, 0.85, 0);

    group.add(w1, w2, bar, post, handle);
    this.scene.add(group);
  }

  updateResponsiveFraming(width, height) {
    const aspect = width / Math.max(1, height);
    const isPortrait = aspect < 0.85;

    if (isPortrait) {
      this.camera.fov = 50;
      this.dogXOffset = 1.65;
      const halfTan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
      // Keep span +/- 2.65 units comfortably inside portrait horizontal view
      const neededZ = 2.65 / (halfTan * Math.max(0.38, aspect));
      this.baseCameraPos.set(0, 2.45, Math.max(8.8, Math.min(15.2, neededZ)));
    } else {
      this.camera.fov = 42;
      this.dogXOffset = 2.35;
      this.baseCameraPos.set(0, 2.25, 8.2);
    }

    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();

    if (this.dogs[0]) {
      this.dogs[0].root.position.set(-this.dogXOffset, 0, 0.3);
      this.dogs[0].root.rotation.y = -0.52;
    }
    if (this.dogs[1]) {
      this.dogs[1].root.position.set(this.dogXOffset, 0, 0.3);
      this.dogs[1].root.rotation.y = -Math.PI + 0.52;
    }
  }

  setDogBreed(slot, breedId, accessoryId = null) {
    const nextAcc = accessoryId !== null ? accessoryId : this.dogAccessories[slot] || 'none';
    if (this.dogs[slot]) {
      this.scene.remove(this.dogs[slot].root);
      disposeDogRig(this.dogs[slot]);
    }
    this.dogBreeds[slot] = breedId;
    this.dogAccessories[slot] = nextAcc;
    const rig = createDogRig(breedId, nextAcc);
    rig.state.fever = this.feverActive;
    if (slot === 0) {
      rig.root.position.set(-this.dogXOffset, 0, 0.3);
      rig.root.rotation.y = -0.52;
    } else {
      rig.root.position.set(this.dogXOffset, 0, 0.3);
      rig.root.rotation.y = -Math.PI + 0.52;
    }
    this.scene.add(rig.root);
    this.dogs[slot] = rig;
  }

  getDogScreenPositions() {
    const out = {};
    for (let i = 0; i < 2; i++) {
      const rig = this.dogs[i];
      if (!rig) continue;
      const p = new THREE.Vector3(
        rig.root.position.x,
        rig.root.position.y + 1.45,
        rig.root.position.z
      );
      p.project(this.camera);
      out[i === 0 ? 'left' : 'right'] = {
        x: (p.x + 1) * 0.5,
        y: (1 - p.y) * 0.5
      };
    }
    return out;
  }

  triggerBark(slot, { jawOpen = 0.7, similarity = 0.7, isBurst = false }) {
    const rig = this.dogs[slot];
    if (!rig) return;
    rig.state.targetBark = Math.max(rig.state.targetBark, jawOpen);
    if (isBurst) {
      rig.state.burstFlash = 1.0;
      const xOrigin = slot === 0 ? -this.dogXOffset + 0.45 : this.dogXOffset - 0.45;
      this.particles.spawnBarkWave({
        fromSlot: slot,
        similarity,
        intensity: jawOpen,
        xOrigin
      });
      if (!this.reducedMotion) {
        this.shakeIntensity = Math.min(0.22, this.shakeIntensity + 0.04 + similarity * 0.08);
      }
      if (similarity >= 0.58) {
        const opp = this.dogs[slot === 0 ? 1 : 0];
        if (opp) opp.state.hitRecoil = Math.min(1, 0.35 + similarity * 0.65);
      }
    }
  }

  triggerEmote(slot, anim, colorHex = 0xffcf4d) {
    const rig = this.dogs[slot];
    if (!rig) return;
    rig.state.emote = { anim, time: 0, duration: 1.05 };
    this.particles.spawnEmoteBurst(slot, colorHex, rig.root.position.x);
  }

  buildThemeProps() {
    const grad = getToonGradientMap();

    // 1. Night Izakaya hanging paper lanterns & glow
    const izakaya = new THREE.Group();
    const wireMat = new THREE.MeshBasicMaterial({ color: '#1e120f' });
    const wire = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.03, 0.03), wireMat);
    wire.position.set(0, 4.15, -3.5);
    izakaya.add(wire);

    const lanternMat = new THREE.MeshBasicMaterial({ color: '#ff5238' });
    const capMat = new THREE.MeshBasicMaterial({ color: '#22140f' });
    for (let i = -4; i <= 4; i++) {
      const lx = i * 1.25;
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), lanternMat);
      body.scale.set(0.95, 1.32, 0.95);
      body.position.set(lx, 3.85, -3.5);
      const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.07, 8), capMat);
      topCap.position.set(lx, 4.12, -3.5);
      const botCap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.06, 8), capMat);
      botCap.position.set(lx, 3.55, -3.5);
      izakaya.add(body, topCap, botCap);
    }
    izakaya.visible = false;
    this.scene.add(izakaya);
    this.themeGroups.izakaya = izakaya;

    // 2. Harbour Pier dock planks, water strip, buoy & lighthouse
    const harbour = new THREE.Group();
    const waterMat = new THREE.MeshBasicMaterial({ color: '#2e6f8c' });
    const water = new THREE.Mesh(new THREE.PlaneGeometry(46, 14), waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.set(0, 0.02, -9.8);
    harbour.add(water);

    const dockEdge = new THREE.Mesh(
      new THREE.BoxGeometry(16, 0.18, 0.55),
      new THREE.MeshToonMaterial({ color: '#6b4930', gradientMap: grad })
    );
    dockEdge.position.set(0, 0.09, -3.1);
    addInkEdges(dockEdge);
    harbour.add(dockEdge);

    // Dock bollards
    const bollardMat = new THREE.MeshToonMaterial({ color: '#42352f', gradientMap: grad });
    for (const bx of [-4.6, -1.6, 1.6, 4.6]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.55, 8), bollardMat);
      b.position.set(bx, 0.28, -3.1);
      addInkEdges(b);
      harbour.add(b);
    }

    // Striped Lighthouse on right pier distance
    const towerWhite = new THREE.MeshToonMaterial({ color: '#f5efe6', gradientMap: grad });
    const towerRed = new THREE.MeshToonMaterial({ color: '#d94532', gradientMap: grad });
    const lBase = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.65, 2.2, 10), towerWhite);
    lBase.position.set(-4.2, 1.1, -6.5);
    const lMid = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 1.5, 10), towerRed);
    lMid.position.set(-4.2, 2.95, -6.5);
    const lLight = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.55, 8),
      new THREE.MeshBasicMaterial({ color: '#fff1a8' })
    );
    lLight.position.set(-4.2, 3.95, -6.5);
    harbour.add(lBase, lMid, lLight);

    harbour.visible = false;
    this.scene.add(harbour);
    this.themeGroups.harbour = harbour;
  }

  setArenaTheme(themeId) {
    const theme = ARENAS[themeId] || ARENAS.plaza;
    if (this.arenaTheme === theme.id && this.themeGroups.izakaya) {
      // Ensure visibility matches
      this.themeGroups.izakaya.visible = theme.id === 'izakaya';
      this.themeGroups.harbour.visible = theme.id === 'harbour';
    }
    this.arenaTheme = theme.id;

    if (this.skyMat) {
      const oldMap = this.skyMat.map;
      this.skyMat.map = createSkyGradientTexture(theme.skyStops);
      this.skyMat.needsUpdate = true;
      oldMap?.dispose();
    }
    if (this.groundMat) {
      this.groundMat.color.set(theme.groundColor);
    }

    this.normalFogColor.set(theme.fogColor);
    this.feverFogColor.set(theme.feverFogColor);
    this.normalRimColor.setHex(theme.rimColor);

    this.scene.background.set(theme.fogColor);
    if (!this.feverActive) {
      this.scene.fog.color.copy(this.normalFogColor);
      this.rimLight.color.copy(this.normalRimColor);
    }

    this.hemiLight.color.setHex(theme.hemiSky);
    this.hemiLight.groundColor.setHex(theme.hemiGround);
    this.sunLight.color.setHex(theme.sunColor);

    if (this.themeGroups.izakaya) this.themeGroups.izakaya.visible = theme.id === 'izakaya';
    if (this.themeGroups.harbour) this.themeGroups.harbour.visible = theme.id === 'harbour';
  }

  setFeverMode(active) {
    this.feverActive = Boolean(active);
    for (const rig of this.dogs) {
      if (rig) rig.state.fever = this.feverActive;
    }
    if (this.feverActive) {
      this.scene.fog.color.copy(this.feverFogColor);
      this.rimLight.color.setHex(0xff5b38);
      this.rimLight.intensity = 1.15;
    } else {
      this.scene.fog.color.copy(this.normalFogColor);
      this.rimLight.color.copy(this.normalRimColor);
      this.rimLight.intensity = 0.58;
    }
  }

  setReducedMotion(enabled) {
    this.reducedMotion = Boolean(enabled);
    this.particles.setReducedMotion(this.reducedMotion);
    if (this.dustMotes) this.dustMotes.visible = !this.reducedMotion;
    if (this.reducedMotion) this.shakeIntensity = 0;
  }

  setContinuousJaw(slot, jawOpen) {
    const rig = this.dogs[slot];
    if (!rig) return;
    rig.state.targetBark = jawOpen;
  }

  setMatchOutcome(winnerSlot) {
    this.setFeverMode(false);
    this.spotlightSlot = winnerSlot === 0 || winnerSlot === 1 ? winnerSlot : null;
    for (let i = 0; i < 2; i++) {
      if (!this.dogs[i]) continue;
      if (winnerSlot === -1 || winnerSlot === null) {
        this.dogs[i].state.resultState = 'idle';
      } else {
        this.dogs[i].state.resultState = i === winnerSlot ? 'winner' : 'loser';
      }
    }
    if (winnerSlot === 0 || winnerSlot === 1) {
      const rig = this.dogs[winnerSlot];
      this.particles.spawnVictoryBurst(winnerSlot, rig?.root.position.x);
    }
  }

  resetToIdle() {
    this.setFeverMode(false);
    this.spotlightSlot = null;
    for (const rig of this.dogs) {
      if (!rig) continue;
      rig.state.targetBark = 0;
      rig.state.burstFlash = 0;
      rig.state.hitRecoil = 0;
      rig.state.emote = null;
      rig.state.resultState = 'idle';
    }
  }

  handleResize() {
    if (!this.container) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.updateResponsiveFraming(width, height);
    this.renderer.setSize(width, height);
  }

  animate() {
    this.animFrame = requestAnimationFrame(() => this.animate());
    const dt = Math.min(0.05, this.clock.getDelta());
    this.elapsed += dt;

    for (const rig of this.dogs) {
      if (rig) updateDogRig(rig, dt, this.elapsed);
    }

    for (const p of this.pedestrians) {
      p.group.position.x += p.dir * p.speed * dt;
      if (p.group.position.x > p.maxX) p.dir = -1;
      if (p.group.position.x < p.minX) p.dir = 1;
      p.group.position.y = Math.abs(Math.sin(this.elapsed * 5 + p.group.position.x)) * 0.05;
    }

    if (this.dustMotes && !this.reducedMotion) {
      this.dustMotes.rotation.y = Math.sin(this.elapsed * 0.12) * 0.08;
    }

    this.particles.update(dt);

    const targetLookX =
      this.spotlightSlot === 0
        ? -this.dogXOffset * 0.35
        : this.spotlightSlot === 1
          ? this.dogXOffset * 0.35
          : 0;
    const targetZoom = this.spotlightSlot !== null ? -1.1 : 0;
    const lerpRate = this.reducedMotion ? 1 : Math.min(1, dt * 4);
    this.camLookX += (targetLookX - this.camLookX) * lerpRate;
    this.camZoomOffset += (targetZoom - this.camZoomOffset) * lerpRate;

    if (!this.reducedMotion && this.shakeIntensity > 0.002) {
      this.camera.position.set(
        this.baseCameraPos.x + this.camLookX * 0.6 + (Math.random() - 0.5) * this.shakeIntensity,
        this.baseCameraPos.y + (Math.random() - 0.5) * this.shakeIntensity,
        this.baseCameraPos.z + this.camZoomOffset
      );
      this.shakeIntensity *= Math.max(0, 1 - dt * 10);
    } else {
      this.camera.position.set(
        this.baseCameraPos.x + this.camLookX * 0.6,
        this.baseCameraPos.y,
        this.baseCameraPos.z + this.camZoomOffset
      );
    }
    this.camera.lookAt(this.camLookX, 1.05, 0);

    this.renderer.render(this.scene, this.camera);
  }

  destroy() {
    cancelAnimationFrame(this.animFrame);
    window.removeEventListener('resize', this.onResize);
    for (const rig of this.dogs) {
      if (rig) disposeDogRig(rig);
    }
    this.renderer.dispose();
    this.renderer.domElement?.remove();
  }
}
