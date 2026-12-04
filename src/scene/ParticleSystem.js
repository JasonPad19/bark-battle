import * as THREE from 'three';

export class BarkParticleSystem {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
    this.reducedMotion = false;
    this.ringGeo = new THREE.TorusGeometry(0.32, 0.055, 6, 18);
    this.puffGeo = new THREE.SphereGeometry(0.16, 7, 6);
    this.starGeo = new THREE.OctahedronGeometry(0.13, 0);
  }

  setReducedMotion(enabled) {
    this.reducedMotion = Boolean(enabled);
  }

  spawnBarkWave({ fromSlot, similarity = 0.7, intensity = 0.8, xOrigin = null }) {
    const xStart = typeof xOrigin === 'number' ? xOrigin : fromSlot === 0 ? -1.85 : 1.85;
    const dir = fromSlot === 0 ? 1 : -1;

    const ringMat = new THREE.MeshBasicMaterial({
      color: fromSlot === 0 ? 0xe58a3c : 0x5c97d6,
      transparent: true,
      opacity: 0.9
    });
    const ring = new THREE.Mesh(this.ringGeo, ringMat);
    ring.position.set(xStart + dir * 0.35, 1.05, 0.3);
    ring.rotation.y = Math.PI / 2;
    ring.scale.setScalar(0.5 + similarity * 0.6);
    this.scene.add(ring);

    this.particles.push({
      mesh: ring,
      mat: ringMat,
      vx: dir * (4.5 + similarity * 3.5),
      vy: 0.15,
      vz: 0,
      grow: this.reducedMotion ? 1.0 : 2.8,
      life: 0,
      maxLife: this.reducedMotion ? 0.25 : 0.42
    });

    const puffColors = [0xe89b48, 0xd85734, 0xf2cf8a, 0xa8643a];
    const baseCount = Math.round(4 + intensity * 6);
    const count = this.reducedMotion ? 2 : baseCount;
    for (let i = 0; i < count; i++) {
      const color = puffColors[i % puffColors.length];
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.85
      });
      const puff = new THREE.Mesh(this.puffGeo, mat);
      puff.position.set(
        xStart + dir * (0.2 + Math.random() * 0.5),
        0.75 + Math.random() * 0.65,
        0.3 + (Math.random() - 0.5) * 0.6
      );
      puff.scale.setScalar(0.55 + Math.random() * 0.8);
      this.scene.add(puff);

      this.particles.push({
        mesh: puff,
        mat,
        vx: dir * (1.8 + Math.random() * 3.4),
        vy: 0.6 + Math.random() * 1.4,
        vz: (Math.random() - 0.5) * 1.4,
        grow: 1.4,
        life: 0,
        maxLife: 0.36 + Math.random() * 0.22
      });
    }
  }

  spawnEmoteBurst(slot, colorHex = 0xffcf4d, xOrigin = null) {
    const cx = typeof xOrigin === 'number' ? xOrigin : slot === 0 ? -2.2 : 2.2;
    const count = this.reducedMotion ? 4 : 10;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? colorHex : 0xffffff,
        transparent: true,
        opacity: 1
      });
      const star = new THREE.Mesh(this.starGeo, mat);
      star.position.set(cx, 1.6, 0.3);
      star.scale.setScalar(0.8);
      this.scene.add(star);

      const angle = (i / count) * Math.PI * 2;
      this.particles.push({
        mesh: star,
        mat,
        vx: Math.cos(angle) * 2.0,
        vy: 1.8 + Math.random() * 1.4,
        vz: Math.sin(angle) * 1.4,
        gravity: -4.8,
        grow: -0.2,
        life: 0,
        maxLife: 0.72
      });
    }
  }

  spawnVictoryBurst(slot, xOrigin = null) {
    const cx = typeof xOrigin === 'number' ? xOrigin : slot === 0 ? -2.2 : 2.2;
    const colors = [0xffcf4d, 0xf06543, 0x57a0e5, 0xffffff];
    const count = this.reducedMotion ? 8 : 26;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        transparent: true,
        opacity: 1
      });
      const star = new THREE.Mesh(this.starGeo, mat);
      star.position.set(cx, 1.3, 0.3);
      this.scene.add(star);

      const angle = Math.random() * Math.PI * 2;
      const speed = 1.5 + Math.random() * 3.5;
      this.particles.push({
        mesh: star,
        mat,
        vx: Math.cos(angle) * speed,
        vy: 2.5 + Math.random() * 3.5,
        vz: Math.sin(angle) * speed,
        gravity: -6.5,
        grow: -0.3,
        life: 0,
        maxLife: 1.15 + Math.random() * 0.45
      });
    }
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.scene.remove(p.mesh);
        p.mat.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      if (p.gravity) p.vy += p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += dt * 4;
      p.mesh.rotation.z += dt * 3;
      const progress = p.life / p.maxLife;
      p.mesh.scale.addScalar(p.grow * dt);
      p.mat.opacity = Math.max(0, 1 - progress);
    }
  }
}
