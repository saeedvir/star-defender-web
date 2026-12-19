import * as THREE from 'three';
import { ENEMIES } from '../data/enemies';
import { POWERUPS } from '../data/powerups';
import type { BossTypeId, EnemyTypeId, PowerUpType } from '../game/types';
import type { ProceduralTextureSet } from './textures';

export interface PlayerShipRig {
  group: THREE.Group;
  engineFlames: THREE.Mesh[];
  shieldShell: THREE.Mesh;
  hullMaterials: THREE.MeshStandardMaterial[];
  damageSmokeTimer: number;
  weaponMounts: [THREE.Vector3, THREE.Vector3];
}

export interface EnemyRig {
  group: THREE.Group;
  limbs: THREE.Object3D[];
  shieldShell?: THREE.Mesh;
  flashMaterials: THREE.MeshStandardMaterial[];
  telegraphMat?: THREE.MeshStandardMaterial;
}

export interface BossRig {
  group: THREE.Group;
  limbs: THREE.Object3D[];
  turrets: THREE.Object3D[];
  coreMesh: THREE.Mesh;
  shieldRing: THREE.Mesh;
  flashMaterials: THREE.MeshStandardMaterial[];
}

export function createAsteroidGeometry(seed: number, detail = 1): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, detail);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n1 = Math.sin(v.x * 3.1 + seed) * Math.cos(v.y * 2.7 + seed * 0.7);
    const n2 = Math.sin(v.z * 4.3 - seed * 1.3) * 0.5;
    const scale = 0.8 + (n1 + n2) * 0.16;
    v.multiplyScalar(scale);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function buildPlayerShip(textures: ProceduralTextureSet): PlayerShipRig {
  const group = new THREE.Group();

  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0xb7c6cc,
    metalness: 0.82,
    roughness: 0.24,
    bumpMap: textures.hullBump,
    bumpScale: 0.045,
  });
  const slateArmorMat = new THREE.MeshStandardMaterial({
    color: 0x26383b,
    metalness: 0.58,
    roughness: 0.56,
    bumpMap: textures.hullBump,
    bumpScale: 0.03,
  });
  const emeraldTrimMat = new THREE.MeshStandardMaterial({
    color: 0x38f29c,
    emissive: 0x169c62,
    emissiveIntensity: 1.4,
    metalness: 0.3,
    roughness: 0.25,
  });
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 0x133840,
    metalness: 0.1,
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    emissive: 0x114d43,
    emissiveIntensity: 0.5,
  });
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x5ff7c8,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // 1. Primary sculpted fuselage (ExtrudeGeometry with bevel) pointing toward -Z
  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, 1.95);
  hullShape.lineTo(0.45, 0.7);
  hullShape.lineTo(0.75, -0.45);
  hullShape.lineTo(0.55, -1.45);
  hullShape.lineTo(-0.55, -1.45);
  hullShape.lineTo(-0.75, -0.45);
  hullShape.lineTo(-0.45, 0.7);
  hullShape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.34,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  hullGeo.rotateX(-Math.PI / 2);
  hullGeo.translate(0, -0.17, 0);
  const hull = new THREE.Mesh(hullGeo, titaniumMat);
  hull.castShadow = true;
  hull.receiveShadow = true;
  group.add(hull);

  // 2. Swept main wings
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0.4, 0.65);
  wingShape.lineTo(1.95, -0.75);
  wingShape.lineTo(2.05, -1.15);
  wingShape.lineTo(1.2, -1.25);
  wingShape.lineTo(0.45, -0.85);
  wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.1,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 1,
  });
  wingGeo.rotateX(-Math.PI / 2);
  wingGeo.translate(0, -0.06, 0);
  const wingR = new THREE.Mesh(wingGeo, slateArmorMat);
  wingR.castShadow = true;
  group.add(wingR);

  const wingL = wingR.clone();
  wingL.scale.x = -1;
  group.add(wingL);

  // 3. Forward canard fins
  const canardGeo = new THREE.BoxGeometry(0.95, 0.08, 0.36);
  const canardR = new THREE.Mesh(canardGeo, titaniumMat);
  canardR.position.set(0.62, 0.0, -0.68);
  canardR.rotation.y = -0.35;
  group.add(canardR);
  const canardL = canardR.clone();
  canardL.position.x = -0.62;
  canardL.rotation.y = 0.35;
  group.add(canardL);

  // 4. Glossy cockpit canopy
  const canopyGeo = new THREE.CapsuleGeometry(0.28, 0.72, 6, 12);
  canopyGeo.rotateX(Math.PI / 2);
  canopyGeo.scale(1.0, 0.72, 1.0);
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.position.set(0, 0.32, -0.15);
  group.add(canopy);

  // 5. Dorsal reactor spine & trim strips
  const spineGeo = new THREE.BoxGeometry(0.24, 0.22, 1.35);
  const spine = new THREE.Mesh(spineGeo, slateArmorMat);
  spine.position.set(0, 0.26, 0.72);
  group.add(spine);

  const stripGeo = new THREE.BoxGeometry(0.12, 0.06, 1.25);
  const stripR = new THREE.Mesh(stripGeo, emeraldTrimMat);
  stripR.position.set(1.18, 0.06, 0.55);
  stripR.rotation.y = 0.52;
  group.add(stripR);
  const stripL = stripR.clone();
  stripL.position.x = -1.18;
  stripL.rotation.y = -0.52;
  group.add(stripL);

  // 6. Wingtip weapon pods / cannons
  const barrelGeo = new THREE.CylinderGeometry(0.08, 0.11, 1.25, 10);
  barrelGeo.rotateX(Math.PI / 2);
  const podR = new THREE.Mesh(barrelGeo, titaniumMat);
  podR.position.set(1.45, -0.02, 0.05);
  group.add(podR);
  const podL = podR.clone();
  podL.position.x = -1.45;
  group.add(podL);

  const muzzleGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.18, 8);
  muzzleGeo.rotateX(Math.PI / 2);
  const muzR = new THREE.Mesh(muzzleGeo, emeraldTrimMat);
  muzR.position.set(1.45, -0.02, -0.62);
  group.add(muzR);
  const muzL = muzR.clone();
  muzL.position.x = -1.45;
  group.add(muzL);

  // 7. Twin engine nacelles + animated thruster cones
  const nacelleGeo = new THREE.CylinderGeometry(0.24, 0.29, 0.95, 12);
  nacelleGeo.rotateX(Math.PI / 2);
  const nacR = new THREE.Mesh(nacelleGeo, slateArmorMat);
  nacR.position.set(0.46, 0.02, 1.15);
  group.add(nacR);
  const nacL = nacR.clone();
  nacL.position.x = -0.46;
  group.add(nacL);

  const flameGeo = new THREE.ConeGeometry(0.2, 1.45, 10);
  flameGeo.rotateX(Math.PI / 2);
  flameGeo.translate(0, 0, 0.72);
  const flameR = new THREE.Mesh(flameGeo, flameMat);
  flameR.position.set(0.46, 0.02, 1.56);
  group.add(flameR);
  const flameL = new THREE.Mesh(flameGeo, flameMat.clone());
  flameL.position.set(-0.46, 0.02, 1.56);
  group.add(flameL);

  // 8. Center auxiliary thruster
  const flameC = new THREE.Mesh(flameGeo, flameMat.clone());
  flameC.scale.set(0.75, 0.75, 0.85);
  flameC.position.set(0, 0.04, 1.45);
  group.add(flameC);

  // 9. Energy shield dome with Fresnel rim shader (crisp silhouette, clear center)
  const shieldGeo = new THREE.SphereGeometry(2.15, 24, 18);
  shieldGeo.scale(1.05, 0.48, 1.05);
  const shieldMat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0x3ef0ff) },
      uOpacity: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        float rim = 1.0 - max(0.0, dot(normalize(vNormal), normalize(vViewPos)));
        float edge = pow(rim, 2.2);
        gl_FragColor = vec4(uColor, edge * uOpacity);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.FrontSide,
  });
  const shieldShell = new THREE.Mesh(shieldGeo, shieldMat);
  shieldShell.position.y = 0.05;
  group.add(shieldShell);

  return {
    group,
    engineFlames: [flameR, flameL, flameC],
    shieldShell,
    hullMaterials: [titaniumMat, slateArmorMat],
    damageSmokeTimer: 0,
    weaponMounts: [new THREE.Vector3(-1.45, 0, -0.7), new THREE.Vector3(1.45, 0, -0.7)],
  };
}

export function buildEnemyModel(type: EnemyTypeId, textures: ProceduralTextureSet): EnemyRig {
  const def = ENEMIES[type];
  const group = new THREE.Group();
  const limbs: THREE.Object3D[] = [];
  const flashMaterials: THREE.MeshStandardMaterial[] = [];

  const bodyMat = new THREE.MeshStandardMaterial({
    color: type === 'heavy' ? 0x6e4730 : type === 'shielded' ? 0x264b59 : 0x28382f,
    metalness: type === 'heavy' || type === 'shielded' ? 0.68 : 0.32,
    roughness: type === 'insect' || type === 'kamikaze' ? 0.72 : 0.42,
    bumpMap: type === 'heavy' ? textures.hullBump : textures.chitinBump,
    bumpScale: 0.04,
  });
  flashMaterials.push(bodyMat);

  const trimMat = new THREE.MeshStandardMaterial({
    color: def.hexColor,
    emissive: def.hexColor,
    emissiveIntensity: 0.75,
    metalness: 0.35,
    roughness: 0.25,
  });
  flashMaterials.push(trimMat);

  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: def.hexColor,
    emissiveIntensity: 1.8,
    roughness: 0.15,
  });

  if (type === 'drone') {
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 1), bodyMat);
    core.scale.set(1.15, 0.55, 1.35);
    group.add(core);
    const wingGeo = new THREE.BoxGeometry(0.85, 0.08, 0.42);
    const wR = new THREE.Mesh(wingGeo, trimMat);
    wR.position.set(0.68, 0, -0.05);
    wR.rotation.y = -0.45;
    group.add(wR);
    const wL = wR.clone();
    wL.position.x = -0.68;
    wL.rotation.y = 0.45;
    group.add(wL);
    const mandGeo = new THREE.ConeGeometry(0.12, 0.6, 6);
    mandGeo.rotateX(Math.PI / 2);
    const mR = new THREE.Mesh(mandGeo, bodyMat);
    mR.position.set(0.32, 0, 0.72);
    const mL = mR.clone();
    mL.position.x = -0.32;
    group.add(mR, mL);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), eyeMat);
    eye.position.set(0, 0.18, 0.4);
    group.add(eye);
    limbs.push(wR, wL);
  } else if (type === 'insect') {
    const thorax = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.75, 5, 10), bodyMat);
    thorax.rotation.x = Math.PI / 2;
    group.add(thorax);
    const abd = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 10), bodyMat);
    abd.scale.set(0.85, 0.7, 1.35);
    abd.position.set(0, 0.08, -0.78);
    group.add(abd);
    const wingGeo = new THREE.BoxGeometry(1.15, 0.05, 0.48);
    const wR = new THREE.Mesh(wingGeo, new THREE.MeshStandardMaterial({
      color: def.hexColor,
      emissive: def.hexColor,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.78,
      roughness: 0.2,
    }));
    wR.position.set(0.75, 0.2, 0.05);
    wR.rotation.y = 0.28;
    group.add(wR);
    const wL = wR.clone();
    wL.position.x = -0.75;
    wL.rotation.y = -0.28;
    group.add(wL);
    const jawGeo = new THREE.ConeGeometry(0.14, 0.72, 5);
    jawGeo.rotateX(Math.PI / 2);
    const jR = new THREE.Mesh(jawGeo, trimMat);
    jR.position.set(0.28, -0.05, 0.85);
    jR.rotation.y = -0.22;
    const jL = jR.clone();
    jL.position.x = -0.28;
    jL.rotation.y = 0.22;
    group.add(jR, jL);
    limbs.push(wR, wL, jR, jL);
  } else if (type === 'heavy') {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.65, 1.55), bodyMat);
    group.add(hull);
    const prowGeo = new THREE.CylinderGeometry(0.35, 0.9, 0.75, 6);
    prowGeo.rotateX(Math.PI / 2);
    const prow = new THREE.Mesh(prowGeo, bodyMat);
    prow.position.set(0, 0, 1.0);
    group.add(prow);
    const shoulderGeo = new THREE.BoxGeometry(0.55, 0.52, 1.35);
    const sR = new THREE.Mesh(shoulderGeo, trimMat);
    sR.position.set(1.12, 0.08, 0.05);
    const sL = sR.clone();
    sL.position.x = -1.12;
    group.add(sR, sL);
    const gunGeo = new THREE.CylinderGeometry(0.12, 0.14, 0.9, 8);
    gunGeo.rotateX(Math.PI / 2);
    const gR = new THREE.Mesh(gunGeo, eyeMat);
    gR.position.set(1.12, -0.05, 0.95);
    const gL = gR.clone();
    gL.position.x = -1.12;
    group.add(gR, gL);
    const core = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.1, 8, 16), eyeMat);
    core.rotation.x = Math.PI / 2;
    core.position.set(0, 0.36, 0);
    group.add(core);
    limbs.push(core);
  } else if (type === 'kamikaze') {
    const pod = new THREE.Mesh(new THREE.OctahedronGeometry(0.52, 0), bodyMat);
    group.add(pod);
    const spikeGeo = new THREE.ConeGeometry(0.14, 0.9, 5);
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2;
      const spike = new THREE.Mesh(spikeGeo, trimMat);
      spike.position.set(Math.cos(ang) * 0.65, 0, Math.sin(ang) * 0.65);
      spike.rotation.z = -Math.cos(ang) * (Math.PI / 2);
      spike.rotation.x = Math.sin(ang) * (Math.PI / 2);
      group.add(spike);
    }
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 10), eyeMat);
    eye.position.set(0, 0.25, 0.28);
    group.add(eye);
    limbs.push(pod);
  } else if (type === 'sniper') {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.58, 1.35, 6), bodyMat);
    body.rotation.x = Math.PI / 2;
    group.add(body);
    const barrelGeo = new THREE.CylinderGeometry(0.08, 0.12, 1.85, 8);
    barrelGeo.rotateX(Math.PI / 2);
    const barrel = new THREE.Mesh(barrelGeo, trimMat);
    barrel.position.set(0, 0, 0.9);
    group.add(barrel);
    const finGeo = new THREE.BoxGeometry(0.95, 0.1, 0.6);
    const fR = new THREE.Mesh(finGeo, bodyMat);
    fR.position.set(0.8, 0, -0.2);
    fR.rotation.y = 0.55;
    const fL = fR.clone();
    fL.position.x = -0.8;
    fL.rotation.y = -0.55;
    group.add(fR, fL);
    const optic = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), eyeMat);
    optic.position.set(0, 0.28, 0.45);
    group.add(optic);
    limbs.push(fR, fL);
  } else if (type === 'shielded') {
    const shell = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 0), bodyMat);
    shell.scale.set(1.15, 0.58, 1.05);
    group.add(shell);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.12, 8, 16), trimMat);
    ring.rotation.x = Math.PI / 2;
    group.add(ring);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), eyeMat);
    eye.position.set(0, 0.34, 0.32);
    group.add(eye);
    const sDome = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.45, 1),
      new THREE.MeshBasicMaterial({
        color: 0x48d9f2,
        transparent: true,
        opacity: 0.26,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    group.add(sDome);
    limbs.push(ring);
    return { group, limbs, shieldShell: sDome, flashMaterials, telegraphMat: trimMat };
  } else {
    // elite
    const chassis = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 1), bodyMat);
    chassis.scale.set(1.25, 0.62, 1.15);
    group.add(chassis);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.1, 8, 24), trimMat);
    halo.rotation.x = Math.PI / 2;
    group.add(halo);
    const bladeGeo = new THREE.BoxGeometry(0.32, 0.1, 1.4);
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const b = new THREE.Mesh(bladeGeo, bodyMat);
      b.position.set(Math.cos(ang) * 1.1, 0, Math.sin(ang) * 1.1);
      b.rotation.y = -ang + Math.PI / 2;
      group.add(b);
      limbs.push(b);
    }
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 12), eyeMat);
    core.position.set(0, 0.42, 0.25);
    group.add(core);
    const sDome = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.7, 1),
      new THREE.MeshBasicMaterial({
        color: 0xd96bff,
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    group.add(sDome);
    limbs.push(halo);
    return { group, limbs, shieldShell: sDome, flashMaterials, telegraphMat: trimMat };
  }

  return { group, limbs, flashMaterials, telegraphMat: trimMat };
}

export function buildBossModel(type: BossTypeId, textures: ProceduralTextureSet): BossRig {
  const group = new THREE.Group();
  const limbs: THREE.Object3D[] = [];
  const turrets: THREE.Object3D[] = [];
  const flashMaterials: THREE.MeshStandardMaterial[] = [];

  const isOverlord = type === 'overlord';
  const armorMat = new THREE.MeshStandardMaterial({
    color: isOverlord ? 0x3b2628 : 0x1e3628,
    metalness: isOverlord ? 0.72 : 0.35,
    roughness: isOverlord ? 0.35 : 0.62,
    bumpMap: isOverlord ? textures.hullBump : textures.chitinBump,
    bumpScale: 0.08,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: isOverlord ? 0xff7048 : 0x5ef28e,
    emissive: isOverlord ? 0xb5321b : 0x188f4c,
    emissiveIntensity: 1.0,
    metalness: 0.45,
    roughness: 0.25,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: isOverlord ? 0xff5a38 : 0x45ff98,
    emissiveIntensity: 2.0,
    roughness: 0.1,
  });
  flashMaterials.push(armorMat, trimMat);

  // Main carapace / dreadnought hull
  const body = new THREE.Mesh(
    new THREE.DodecahedronGeometry(isOverlord ? 2.8 : 2.35, 1),
    armorMat,
  );
  body.scale.set(1.45, 0.55, 1.05);
  group.add(body);

  // Central reactor core
  const coreMesh = new THREE.Mesh(new THREE.SphereGeometry(0.95, 16, 16), coreMat);
  coreMesh.position.set(0, 0.58, 0.7);
  group.add(coreMesh);

  // Rotating shield/reactor ring
  const shieldRing = new THREE.Mesh(
    new THREE.TorusGeometry(isOverlord ? 3.55 : 2.95, 0.18, 10, 32),
    trimMat,
  );
  shieldRing.rotation.x = Math.PI / 2;
  group.add(shieldRing);

  // Articulated side arms / wings / limbs
  const armCount = isOverlord ? 4 : 6;
  for (let i = 0; i < armCount; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const row = Math.floor(i / 2);
    const pivot = new THREE.Group();
    pivot.position.set(side * (2.3 + row * 0.3), -0.1, -0.6 + row * 1.15);

    const segGeo = new THREE.BoxGeometry(isOverlord ? 2.4 : 2.1, 0.38, 0.65);
    const seg = new THREE.Mesh(segGeo, armorMat);
    seg.position.x = side * 1.05;
    pivot.add(seg);

    const clawGeo = new THREE.ConeGeometry(0.32, 1.65, 6);
    clawGeo.rotateX(Math.PI / 2);
    const claw = new THREE.Mesh(clawGeo, trimMat);
    claw.position.set(side * 2.0, 0, 0.8);
    pivot.add(claw);

    group.add(pivot);
    limbs.push(pivot);
  }

  // Twin weapon turrets
  const turretOffsets = isOverlord ? [-2.2, -1.1, 1.1, 2.2] : [-1.8, 1.8];
  const tBaseGeo = new THREE.CylinderGeometry(0.45, 0.55, 0.55, 10);
  const tBarrelGeo = new THREE.CylinderGeometry(0.16, 0.2, 1.6, 8);
  tBarrelGeo.rotateX(Math.PI / 2);

  for (const tx of turretOffsets) {
    const tGroup = new THREE.Group();
    tGroup.position.set(tx, 0.45, 1.15);
    tGroup.add(new THREE.Mesh(tBaseGeo, armorMat));
    const barrel = new THREE.Mesh(tBarrelGeo, trimMat);
    barrel.position.set(0, 0.05, 0.78);
    tGroup.add(barrel);
    group.add(tGroup);
    turrets.push(tGroup);
  }

  // Forward crown / mandibles
  const prowGeo = new THREE.ConeGeometry(0.6, 2.0, 6);
  prowGeo.rotateX(Math.PI / 2);
  const pR = new THREE.Mesh(prowGeo, trimMat);
  pR.position.set(1.25, -0.1, 2.2);
  const pL = pR.clone();
  pL.position.x = -1.25;
  group.add(pR, pL);

  return { group, limbs, turrets, coreMesh, shieldRing, flashMaterials };
}

export function buildPowerUpMesh(type: PowerUpType): THREE.Group {
  const def = POWERUPS[type];
  const group = new THREE.Group();

  const coreGeo =
    def.category === 'weapon'
      ? new THREE.OctahedronGeometry(0.55, 0)
      : def.category === 'defense'
      ? new THREE.IcosahedronGeometry(0.52, 0)
      : def.category === 'offense'
      ? new THREE.DodecahedronGeometry(0.5, 0)
      : new THREE.BoxGeometry(0.68, 0.68, 0.68);

  const coreMat = new THREE.MeshStandardMaterial({
    color: def.hexColor,
    emissive: def.hexColor,
    emissiveIntensity: 1.35,
    roughness: 0.2,
    metalness: 0.35,
  });
  group.add(new THREE.Mesh(coreGeo, coreMat));

  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xdcebe6,
    metalness: 0.85,
    roughness: 0.22,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.06, 8, 18), ringMat);
  ring.rotation.x = Math.PI / 2;
  group.add(ring);

  return group;
}
