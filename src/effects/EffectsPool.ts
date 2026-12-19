import * as THREE from 'three';

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scaleStart: number;
  scaleEnd: number;
  color: THREE.Color;
}

interface RingSlot {
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  maxScale: number;
}

interface BeamSlot {
  active: boolean;
  line: THREE.Line;
  mat: THREE.LineBasicMaterial;
  life: number;
  maxLife: number;
}

const PARTICLE_POOL_SIZE = 320;
const RING_POOL_SIZE = 24;
const BEAM_POOL_SIZE = 18;

export class EffectsPool {
  private instanced: THREE.InstancedMesh;
  private particles: ParticleSlot[] = [];
  private cursor = 0;
  private rings: RingSlot[] = [];
  private beams: BeamSlot[] = [];
  private dummy = new THREE.Object3D();
  private zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);

  // Screen-clearing Orbital Nova dome
  private novaDome: THREE.Mesh;
  private novaMat: THREE.MeshBasicMaterial;
  private novaTimer = 0;
  private novaDuration = 0.72;

  constructor(private scene: THREE.Scene) {
    const geo = new THREE.OctahedronGeometry(0.28, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.instanced = new THREE.InstancedMesh(geo, mat, PARTICLE_POOL_SIZE);
    this.instanced.frustumCulled = false;
    this.scene.add(this.instanced);

    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scaleStart: 1,
        scaleEnd: 0,
        color: new THREE.Color(0xffffff),
      });
      this.instanced.setMatrixAt(i, this.zeroMatrix);
      this.instanced.setColorAt(i, new THREE.Color(0xffffff));
    }
    this.instanced.instanceMatrix.needsUpdate = true;

    // Pooled shockwave rings
    const ringGeo = new THREE.RingGeometry(0.65, 0.92, 24);
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < RING_POOL_SIZE; i++) {
      const rMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(ringGeo, rMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.rings.push({ active: false, mesh, mat: rMat, life: 0, maxLife: 0.4, maxScale: 3 });
    }

    // Pooled electric arc / laser beams
    for (let i = 0; i < BEAM_POOL_SIZE; i++) {
      const bGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(),
        new THREE.Vector3(),
        new THREE.Vector3(),
        new THREE.Vector3(),
        new THREE.Vector3(),
        new THREE.Vector3(),
      ]);
      const bMat = new THREE.LineBasicMaterial({
        color: 0x88d4ff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const line = new THREE.Line(bGeo, bMat);
      line.visible = false;
      this.scene.add(line);
      this.beams.push({ active: false, line, mat: bMat, life: 0, maxLife: 0.14 });
    }

    // Orbital Nova expanding shockwave dome
    this.novaMat = new THREE.MeshBasicMaterial({
      color: 0xffdd66,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.novaDome = new THREE.Mesh(new THREE.RingGeometry(0.75, 1.0, 48), this.novaMat);
    this.novaDome.rotation.x = -Math.PI / 2;
    this.novaDome.position.y = 0.2;
    this.novaDome.visible = false;
    this.scene.add(this.novaDome);
  }

  spawnBurst(
    x: number,
    z: number,
    hexColor: number,
    count: number,
    speed = 8,
    scale = 1.0,
    maxLife = 0.5,
  ): void {
    for (let i = 0; i < count; i++) {
      const slot = this.particles[this.cursor];
      this.cursor = (this.cursor + 1) % PARTICLE_POOL_SIZE;
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.95);
      slot.active = true;
      slot.x = x + (Math.random() - 0.5) * 0.35;
      slot.y = (Math.random() - 0.5) * 0.4;
      slot.z = z + (Math.random() - 0.5) * 0.35;
      slot.vx = Math.cos(ang) * spd;
      slot.vy = (Math.random() - 0.3) * speed * 0.35;
      slot.vz = Math.sin(ang) * spd;
      slot.life = maxLife * (0.6 + Math.random() * 0.55);
      slot.maxLife = slot.life;
      slot.scaleStart = scale * (0.65 + Math.random() * 0.8);
      slot.scaleEnd = 0.05;
      slot.color.setHex(hexColor);
      if (Math.random() > 0.6) slot.color.lerp(new THREE.Color(0xffffff), 0.55);
    }
  }

  spawnTrail(x: number, z: number, hexColor: number, scale = 0.42, life = 0.28): void {
    const slot = this.particles[this.cursor];
    this.cursor = (this.cursor + 1) % PARTICLE_POOL_SIZE;
    slot.active = true;
    slot.x = x + (Math.random() - 0.5) * 0.14;
    slot.y = (Math.random() - 0.5) * 0.1;
    slot.z = z + (Math.random() - 0.5) * 0.14;
    slot.vx = (Math.random() - 0.5) * 1.1;
    slot.vy = 0;
    slot.vz = 1.6 + Math.random() * 1.2;
    slot.life = life;
    slot.maxLife = life;
    slot.scaleStart = scale;
    slot.scaleEnd = 0.04;
    slot.color.setHex(hexColor);
  }

  spawnRing(x: number, z: number, hexColor: number, maxScale = 3.2, maxLife = 0.38): void {
    const slot = this.rings.find((r) => !r.active) ?? this.rings[0];
    slot.active = true;
    slot.life = maxLife;
    slot.maxLife = maxLife;
    slot.maxScale = maxScale;
    slot.mesh.position.set(x, 0.12, z);
    slot.mesh.scale.setScalar(0.3);
    slot.mat.color.setHex(hexColor);
    slot.mat.opacity = 0.9;
    slot.mesh.visible = true;
  }

  spawnArc(
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    hexColor = 0x88d4ff,
    maxLife = 0.16,
  ): void {
    const slot = this.beams.find((b) => !b.active) ?? this.beams[0];
    const pos = slot.line.geometry.attributes.position as THREE.BufferAttribute;
    const segments = pos.count - 1;
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const jitter = i === 0 || i === segments ? 0 : 0.72;
      pos.setXYZ(
        i,
        THREE.MathUtils.lerp(x1, x2, t) + (Math.random() - 0.5) * jitter,
        0.15 + (Math.random() - 0.5) * jitter * 0.4,
        THREE.MathUtils.lerp(z1, z2, t) + (Math.random() - 0.5) * jitter,
      );
    }
    pos.needsUpdate = true;
    slot.active = true;
    slot.life = maxLife;
    slot.maxLife = maxLife;
    slot.mat.color.setHex(hexColor);
    slot.mat.opacity = 0.95;
    slot.line.visible = true;
  }

  triggerNova(x: number, z: number): void {
    this.novaTimer = this.novaDuration;
    this.novaDome.position.set(x, 0.25, z);
    this.novaDome.scale.setScalar(0.5);
    this.novaDome.visible = true;
    this.spawnBurst(x, z, 0xffe073, 40, 18, 1.35, 0.65);
    this.spawnRing(x, z, 0x38f29c, 20, 0.65);
  }

  clear(): void {
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      this.particles[i].active = false;
      this.instanced.setMatrixAt(i, this.zeroMatrix);
    }
    this.instanced.instanceMatrix.needsUpdate = true;
    for (const r of this.rings) {
      r.active = false;
      r.mesh.visible = false;
    }
    for (const b of this.beams) {
      b.active = false;
      b.line.visible = false;
    }
    this.novaTimer = 0;
    this.novaDome.visible = false;
  }

  update(dt: number): void {
    let anyDirty = false;
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyDirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this.instanced.setMatrixAt(i, this.zeroMatrix);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vx *= 0.96;
      p.vz *= 0.96;
      const t = 1 - p.life / p.maxLife;
      const s = THREE.MathUtils.lerp(p.scaleStart, p.scaleEnd, t);
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(t * 4, t * 3, 0);
      this.dummy.scale.setScalar(s);
      this.dummy.updateMatrix();
      this.instanced.setMatrixAt(i, this.dummy.matrix);
      this.instanced.setColorAt(i, p.color);
    }
    if (anyDirty) {
      this.instanced.instanceMatrix.needsUpdate = true;
      if (this.instanced.instanceColor) {
        this.instanced.instanceColor.needsUpdate = true;
      }
    }

    for (const r of this.rings) {
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const t = 1 - r.life / r.maxLife;
      r.mesh.scale.setScalar(THREE.MathUtils.lerp(0.3, r.maxScale, 1 - (1 - t) * (1 - t)));
      r.mat.opacity = (1 - t) * 0.85;
    }

    for (const b of this.beams) {
      if (!b.active) continue;
      b.life -= dt;
      if (b.life <= 0) {
        b.active = false;
        b.line.visible = false;
        continue;
      }
      b.mat.opacity = b.life / b.maxLife;
    }

    if (this.novaTimer > 0) {
      this.novaTimer -= dt;
      if (this.novaTimer <= 0) {
        this.novaDome.visible = false;
      } else {
        const t = 1 - this.novaTimer / this.novaDuration;
        this.novaDome.scale.setScalar(THREE.MathUtils.lerp(0.8, 32, t));
        this.novaMat.opacity = (1 - t) * 0.85;
      }
    }
  }

  dispose(): void {
    this.instanced.geometry.dispose();
    (this.instanced.material as THREE.Material).dispose();
    for (const r of this.rings) {
      r.mat.dispose();
    }
    if (this.rings[0]) this.rings[0].mesh.geometry.dispose();
    for (const b of this.beams) {
      b.line.geometry.dispose();
      b.mat.dispose();
    }
    this.novaDome.geometry.dispose();
    this.novaMat.dispose();
  }
}
