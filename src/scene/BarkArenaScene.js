import * as THREE from 'three';
import { createDogRig, getToonGradientMap, updateDogRig } from './DogFactory.js';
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

function createPlazaGroundTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Warm dusty ochre/sepia plaza tone matching IMG_2622.jpeg
  ctx.fillStyle = '#9c6e4c';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle hand-drawn stone patches & sketchy dashes
  for (let i = 0; i < 180; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const w = 14 + Math.random() * 34;
    const h = 8 + Math.random() * 18;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(130, 88, 58, 0.32)' : 'rgba(196, 150, 108, 0.22)';
    ctx.fillRect(x, y, w, h);
  }

  ctx.strokeStyle = 'rgba(42, 24, 16, 0.28)';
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
    this.animFrame = null;
    this.pedestrians = [];
    this.dogs = [null, null];
    this.dogBreeds = ['pomeranian', 'shiba'];

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#c8926d');
    this.scene.fog = new THREE.FogExp2('#c48b66', 0.026);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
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
    this.setDogBreed(0, 'pomeranian');
    this.setDogBreed(1, 'shiba');

    this.onResize = this.handleResize.bind(this);
    window.addEventListener('resize', this.onResize);
    this.animate();
  }

  setupLights() {
    const hemi = new THREE.HemisphereLight(0xf8dcc0, 0x6f4b37, 1.15);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffe1b8, 1.5);
    sun.position.set(6, 11, 7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 30;
    sun.shadow.camera.left = -9;
    sun.shadow.camera.right = 9;
    sun.shadow.camera.top = 7;
    sun.shadow.camera.bottom = -4;
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0xffb578, 0.55);
    rim.position.set(-7, 4, -8);
    this.scene.add(rim);
  }

  buildPlazaEnvironment() {
    const grad = getToonGradientMap();

    // Ground plaza
    const groundGeo = new THREE.PlaneGeometry(46, 36);
    const groundMat = new THREE.MeshToonMaterial({
      map: createPlazaGroundTexture(),
      gradientMap: grad
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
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

    // Vintage Bicycle on right foreground edge (matching IMG_2622.jpeg!)
    this.buildBicycle(4.6, 0, 1.35);

    // Sparse stylized grass tufts on plaza
    const grassMat = new THREE.MeshBasicMaterial({ color: '#3b281c' });
    const bladeGeo = new THREE.ConeGeometry(0.03, 0.22, 4);
    const tuftSpots = [
      [-3.4, 1.3], [-1.9, -1.2], [0.4, 1.7], [2.6, -0.9], [3.6, 1.4], [-4.2, -0.4]
    ];
    for (const [gx, gz] of tuftSpots) {
      for (let b = 0; b < 3; b++) {
        const blade = new THREE.Mesh(bladeGeo, grassMat);
        blade.position.set(gx + (b - 1) * 0.06, 0.1, gz);
        blade.rotation.z = (b - 1) * 0.25;
        this.scene.add(blade);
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

    // Roof cornice
    const roofMat = new THREE.MeshToonMaterial({ color: '#6b4230', gradientMap: grad });
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.35, d + 0.3), roofMat);
    roof.position.y = h + 0.16;
    addInkEdges(roof);
    group.add(roof);

    // Windows grid
    const winMat = new THREE.MeshBasicMaterial({ color: '#4c3224' });
    const rows = 2;
    const cols = 3;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const wx = (c - 1) * (w * 0.28);
        const wy = h * 0.52 + r * 1.4;
        const win = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.82), winMat);
        win.position.set(wx, wy, d / 2 + 0.02);
        addInkEdges(win);
        group.add(win);
      }
    }

    // Shopfront Awning & Signboard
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

  setDogBreed(slot, breedId) {
    if (this.dogs[slot]) {
      this.scene.remove(this.dogs[slot].root);
    }
    this.dogBreeds[slot] = breedId;
    const rig = createDogRig(breedId);
    if (slot === 0) {
      rig.root.position.set(-2.35, 0, 0.3);
      rig.root.rotation.y = 0.24;
    } else {
      rig.root.position.set(2.35, 0, 0.3);
      rig.root.rotation.y = Math.PI - 0.24;
    }
    this.scene.add(rig.root);
    this.dogs[slot] = rig;
  }

  triggerBark(slot, { jawOpen = 0.7, similarity = 0.7, isBurst = false }) {
    const rig = this.dogs[slot];
    if (!rig) return;
    rig.state.targetBark = Math.max(rig.state.targetBark, jawOpen);
    if (isBurst) {
      rig.state.burstFlash = 1.0;
      this.particles.spawnBarkWave({
        fromSlot: slot,
        similarity,
        intensity: jawOpen
      });
      this.shakeIntensity = Math.min(0.22, this.shakeIntensity + 0.04 + similarity * 0.08);
      if (similarity >= 0.58) {
        const opp = this.dogs[slot === 0 ? 1 : 0];
        if (opp) opp.state.hitRecoil = Math.min(1, 0.35 + similarity * 0.65);
      }
    }
  }

  setContinuousJaw(slot, jawOpen) {
    const rig = this.dogs[slot];
    if (!rig) return;
    rig.state.targetBark = jawOpen;
  }

  setMatchOutcome(winnerSlot) {
    for (let i = 0; i < 2; i++) {
      if (!this.dogs[i]) continue;
      if (winnerSlot === -1 || winnerSlot === null) {
        this.dogs[i].state.resultState = 'idle';
      } else {
        this.dogs[i].state.resultState = i === winnerSlot ? 'winner' : 'loser';
      }
    }
    if (winnerSlot === 0 || winnerSlot === 1) {
      this.particles.spawnVictoryBurst(winnerSlot);
    }
  }

  resetToIdle() {
    for (const rig of this.dogs) {
      if (!rig) continue;
      rig.state.targetBark = 0;
      rig.state.burstFlash = 0;
      rig.state.resultState = 'idle';
    }
  }

  handleResize() {
    if (!this.container) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  animate() {
    this.animFrame = requestAnimationFrame(() => this.animate());
    const dt = Math.min(0.05, this.clock.getDelta());
    this.elapsed += dt;

    for (const rig of this.dogs) {
      if (rig) updateDogRig(rig, dt, this.elapsed);
    }

    // Strolling distant pedestrians
    for (const p of this.pedestrians) {
      p.group.position.x += p.dir * p.speed * dt;
      if (p.group.position.x > p.maxX) p.dir = -1;
      if (p.group.position.x < p.minX) p.dir = 1;
      p.group.position.y = Math.abs(Math.sin(this.elapsed * 5 + p.group.position.x)) * 0.05;
    }

    this.particles.update(dt);

    // Subtle camera shake on big barks
    if (this.shakeIntensity > 0.002) {
      this.camera.position.set(
        this.baseCameraPos.x + (Math.random() - 0.5) * this.shakeIntensity,
        this.baseCameraPos.y + (Math.random() - 0.5) * this.shakeIntensity,
        this.baseCameraPos.z
      );
      this.shakeIntensity *= Math.max(0, 1 - dt * 10);
    } else {
      this.camera.position.copy(this.baseCameraPos);
    }
    this.camera.lookAt(0, 1.05, 0);

    this.renderer.render(this.scene, this.camera);
  }

  destroy() {
    cancelAnimationFrame(this.animFrame);
    window.removeEventListener('resize', this.onResize);
    this.renderer.dispose();
    this.renderer.domElement?.remove();
  }
}
