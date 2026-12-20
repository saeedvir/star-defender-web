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

function createFresnelShieldMaterial(hexColor: number, initialOpacity = 0.0): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(hexColor) },
      uOpacity: { value: initialOpacity },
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
        float edge = pow(rim, 2.15);
        gl_FragColor = vec4(uColor, edge * uOpacity);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.FrontSide,
  });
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

  // High-contrast PBR material palette for unmistakable sci-fi silhouette
  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0x8ea4ad,
    metalness: 0.82,
    roughness: 0.28,
    bumpMap: textures.hullBump,
    bumpScale: 0.06,
  });
  const charcoalMat = new THREE.MeshStandardMaterial({
    color: 0x1d2b2e,
    metalness: 0.52,
    roughness: 0.62,
    bumpMap: textures.hullBump,
    bumpScale: 0.035,
  });
  const accentArmorMat = new THREE.MeshStandardMaterial({
    color: 0x3b5954,
    metalness: 0.68,
    roughness: 0.36,
    bumpMap: textures.hullBump,
    bumpScale: 0.03,
  });
  const emeraldGlowMat = new THREE.MeshStandardMaterial({
    color: 0x4bffae,
    emissive: 0x1ad985,
    emissiveIntensity: 1.75,
    metalness: 0.2,
    roughness: 0.18,
  });
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 0x0d2d36,
    metalness: 0.15,
    roughness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    emissive: 0x14665c,
    emissiveIntensity: 0.62,
  });
  const outerFlameMat = new THREE.MeshBasicMaterial({
    color: 0x38f29c,
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const innerFlameMat = new THREE.MeshBasicMaterial({
    color: 0xe6fff6,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // 1. Sleek needle-nosed primary fuselage pointing toward -Z
  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, 2.38);
  hullShape.lineTo(0.28, 1.38);
  hullShape.lineTo(0.56, 0.52);
  hullShape.lineTo(0.84, -0.35);
  hullShape.lineTo(0.66, -1.52);
  hullShape.lineTo(0.32, -1.68);
  hullShape.lineTo(-0.32, -1.68);
  hullShape.lineTo(-0.66, -1.52);
  hullShape.lineTo(-0.84, -0.35);
  hullShape.lineTo(-0.56, 0.52);
  hullShape.lineTo(-0.28, 1.38);
  hullShape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.34,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  hullGeo.rotateX(-Math.PI / 2);
  hullGeo.translate(0, -0.17, 0);
  const hull = new THREE.Mesh(hullGeo, titaniumMat);
  hull.castShadow = true;
  hull.receiveShadow = true;
  group.add(hull);

  // 2. Sculpted armored nose spine & forward splitter
  const noseGeo = new THREE.ConeGeometry(0.24, 1.25, 6);
  noseGeo.rotateX(-Math.PI / 2);
  const nose = new THREE.Mesh(noseGeo, accentArmorMat);
  nose.scale.set(1.15, 0.55, 1.0);
  nose.position.set(0, 0.04, -2.05);
  group.add(nose);

  const dorsalPlateGeo = new THREE.BoxGeometry(0.46, 0.18, 1.65);
  const dorsalPlate = new THREE.Mesh(dorsalPlateGeo, charcoalMat);
  dorsalPlate.position.set(0, 0.25, 0.55);
  group.add(dorsalPlate);

  // 3. Layered swept main delta wings + wingtip winglets
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0.45, 0.72);
  wingShape.lineTo(1.15, 0.15);
  wingShape.lineTo(2.32, -0.68);
  wingShape.lineTo(2.42, -1.08);
  wingShape.lineTo(1.52, -1.26);
  wingShape.lineTo(0.85, -1.0);
  wingShape.lineTo(0.45, -1.28);
  wingShape.closePath();

  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.09,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.035,
    bevelSegments: 2,
  });
  wingGeo.rotateX(-Math.PI / 2);
  wingGeo.translate(0, -0.05, 0);

  const wingR = new THREE.Mesh(wingGeo, charcoalMat);
  wingR.castShadow = true;
  group.add(wingR);
  const wingL = wingR.clone();
  wingL.scale.x = -1;
  group.add(wingL);

  // Upper titanium wing strakes for layered armor depth
  const strakeGeo = new THREE.BoxGeometry(0.55, 0.07, 1.48);
  const strakeR = new THREE.Mesh(strakeGeo, titaniumMat);
  strakeR.position.set(1.25, 0.09, 0.45);
  strakeR.rotation.y = 0.58;
  group.add(strakeR);
  const strakeL = strakeR.clone();
  strakeL.position.x = -1.25;
  strakeL.rotation.y = -0.58;
  group.add(strakeL);

  // Wingtip angled stabilizers + static emerald beacons
  const tipFinGeo = new THREE.BoxGeometry(0.1, 0.42, 0.78);
  const tipR = new THREE.Mesh(tipFinGeo, accentArmorMat);
  tipR.position.set(2.34, 0.14, 0.88);
  tipR.rotation.z = -0.38;
  group.add(tipR);
  const tipL = tipR.clone();
  tipL.position.x = -2.34;
  tipL.rotation.z = 0.38;
  group.add(tipL);

  const strobeGeo = new THREE.BoxGeometry(0.08, 0.08, 0.38);
  const stR = new THREE.Mesh(strobeGeo, emeraldGlowMat);
  stR.position.set(2.4, 0.24, 0.86);
  const stL = new THREE.Mesh(
    strobeGeo,
    new THREE.MeshStandardMaterial({
      color: 0xff5e6c,
      emissive: 0xd92e42,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    }),
  );
  stL.position.set(-2.4, 0.24, 0.86);
  group.add(stR, stL);

  // 4. Swept forward canard blades + glowing air intakes
  const canardGeo = new THREE.BoxGeometry(1.12, 0.075, 0.34);
  const canardR = new THREE.Mesh(canardGeo, titaniumMat);
  canardR.position.set(0.68, -0.02, -0.92);
  canardR.rotation.y = -0.38;
  group.add(canardR);
  const canardL = canardR.clone();
  canardL.position.x = -0.68;
  canardL.rotation.y = 0.38;
  group.add(canardL);

  const intakeGeo = new THREE.BoxGeometry(0.32, 0.26, 0.85);
  const intakeR = new THREE.Mesh(intakeGeo, charcoalMat);
  intakeR.position.set(0.68, -0.02, 0.05);
  group.add(intakeR);
  const intakeL = intakeR.clone();
  intakeL.position.x = -0.68;
  group.add(intakeL);

  const intakeGlowGeo = new THREE.BoxGeometry(0.24, 0.08, 0.12);
  const igR = new THREE.Mesh(intakeGlowGeo, emeraldGlowMat);
  igR.position.set(0.68, -0.02, -0.38);
  const igL = igR.clone();
  igL.position.x = -0.68;
  group.add(igR, igL);

  // 5. Recessed glossy multi-pane canopy + cockpit console strip
  const canopyGeo = new THREE.CapsuleGeometry(0.27, 0.82, 8, 14);
  canopyGeo.rotateX(Math.PI / 2);
  canopyGeo.scale(1.0, 0.68, 1.0);
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.position.set(0, 0.31, -0.22);
  group.add(canopy);

  const frameGeo = new THREE.TorusGeometry(0.26, 0.032, 6, 14, Math.PI);
  const frame1 = new THREE.Mesh(frameGeo, charcoalMat);
  frame1.position.set(0, 0.25, -0.45);
  const frame2 = frame1.clone();
  frame2.position.z = 0.05;
  group.add(frame1, frame2);

  // 6. Glowing emerald energy conduit strips along wings & spine
  const stripGeo = new THREE.BoxGeometry(0.09, 0.055, 1.38);
  const stripR = new THREE.Mesh(stripGeo, emeraldGlowMat);
  stripR.position.set(1.48, 0.09, 0.62);
  stripR.rotation.y = 0.54;
  group.add(stripR);
  const stripL = stripR.clone();
  stripL.position.x = -1.48;
  stripL.rotation.y = -0.54;
  group.add(stripL);

  const spineLight = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.92), emeraldGlowMat);
  spineLight.position.set(0, 0.35, 0.82);
  group.add(spineLight);

  // 7. Twin underslung heavy rail-cannon pods with glowing recoil muzzles
  const podHousingGeo = new THREE.BoxGeometry(0.28, 0.2, 1.15);
  const barrelGeo = new THREE.CylinderGeometry(0.06, 0.08, 1.48, 10);
  barrelGeo.rotateX(Math.PI / 2);
  const muzzleGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.22, 8);
  muzzleGeo.rotateX(Math.PI / 2);

  for (const side of [-1, 1]) {
    const housing = new THREE.Mesh(podHousingGeo, charcoalMat);
    housing.position.set(side * 1.56, -0.04, 0.38);
    group.add(housing);

    const bOuter = new THREE.Mesh(barrelGeo, titaniumMat);
    bOuter.position.set(side * 1.56, -0.03, -0.15);
    group.add(bOuter);

    const bInner = new THREE.Mesh(barrelGeo, accentArmorMat);
    bInner.scale.set(0.75, 0.75, 0.78);
    bInner.position.set(side * 1.38, -0.06, -0.25);
    group.add(bInner);

    const muz = new THREE.Mesh(muzzleGeo, emeraldGlowMat);
    muz.position.set(side * 1.56, -0.03, -0.92);
    group.add(muz);
  }

  // 8. Twin armored engine nacelles + twin layered tail fins
  const nacelleGeo = new THREE.CylinderGeometry(0.26, 0.33, 1.08, 12);
  nacelleGeo.rotateX(Math.PI / 2);
  const nozzleGeo = new THREE.CylinderGeometry(0.29, 0.24, 0.26, 12);
  nozzleGeo.rotateX(Math.PI / 2);
  const tailGeo = new THREE.BoxGeometry(0.08, 0.56, 0.75);

  const engineFlames: THREE.Mesh[] = [];
  const outerFlameGeo = new THREE.ConeGeometry(0.22, 1.72, 10);
  outerFlameGeo.rotateX(Math.PI / 2);
  outerFlameGeo.translate(0, 0, 0.85);
  const innerFlameGeo = new THREE.ConeGeometry(0.11, 1.15, 8);
  innerFlameGeo.rotateX(Math.PI / 2);
  innerFlameGeo.translate(0, 0, 0.56);

  for (const side of [-1, 1]) {
    const nac = new THREE.Mesh(nacelleGeo, charcoalMat);
    nac.position.set(side * 0.5, 0.02, 1.18);
    group.add(nac);

    const noz = new THREE.Mesh(nozzleGeo, titaniumMat);
    noz.position.set(side * 0.5, 0.02, 1.72);
    group.add(noz);

    const tail = new THREE.Mesh(tailGeo, accentArmorMat);
    tail.position.set(side * 0.54, 0.34, 1.24);
    tail.rotation.z = side * -0.46;
    group.add(tail);

    const outerFlame = new THREE.Mesh(outerFlameGeo, outerFlameMat.clone());
    outerFlame.position.set(side * 0.5, 0.02, 1.76);
    group.add(outerFlame);

    const innerFlame = new THREE.Mesh(innerFlameGeo, innerFlameMat.clone());
    innerFlame.position.set(side * 0.5, 0.02, 1.76);
    group.add(innerFlame);

    engineFlames.push(outerFlame, innerFlame);
  }

  // Center auxiliary boost jet
  const centerFlame = new THREE.Mesh(outerFlameGeo, outerFlameMat.clone());
  centerFlame.scale.set(0.68, 0.68, 0.78);
  centerFlame.position.set(0, 0.03, 1.66);
  group.add(centerFlame);
  engineFlames.push(centerFlame);

  // 9. Crisp Fresnel energy shield dome
  const shieldGeo = new THREE.SphereGeometry(2.38, 24, 18);
  shieldGeo.scale(1.08, 0.48, 1.08);
  const shieldShell = new THREE.Mesh(shieldGeo, createFresnelShieldMaterial(0x38f2ff, 0.0));
  shieldShell.position.y = 0.06;
  group.add(shieldShell);

  return {
    group,
    engineFlames,
    shieldShell,
    hullMaterials: [titaniumMat, charcoalMat, accentArmorMat],
    damageSmokeTimer: 0,
    weaponMounts: [new THREE.Vector3(-1.56, 0, -0.95), new THREE.Vector3(1.56, 0, -0.95)],
  };
}

export function buildEnemyModel(type: EnemyTypeId, textures: ProceduralTextureSet): EnemyRig {
  const def = ENEMIES[type];
  const group = new THREE.Group();
  const limbs: THREE.Object3D[] = [];
  const flashMaterials: THREE.MeshStandardMaterial[] = [];

  const bodyColors: Record<EnemyTypeId, number> = {
    drone: 0x22362a,
    insect: 0x283820,
    heavy: 0x4f3526,
    kamikaze: 0x3a1c1e,
    sniper: 0x2d2138,
    shielded: 0x1e3f4d,
    elite: 0x2f1f40,
  };

  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyColors[type],
    metalness: type === 'heavy' || type === 'shielded' || type === 'sniper' ? 0.7 : 0.36,
    roughness: type === 'insect' || type === 'kamikaze' ? 0.68 : 0.34,
    bumpMap: type === 'heavy' || type === 'sniper' ? textures.hullBump : textures.chitinBump,
    bumpScale: 0.055,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    color: 0x161f1d,
    metalness: 0.6,
    roughness: 0.55,
    bumpMap: textures.chitinBump,
    bumpScale: 0.035,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: def.hexColor,
    emissive: def.hexColor,
    emissiveIntensity: 0.65,
    metalness: 0.42,
    roughness: 0.26,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: def.hexColor,
    emissiveIntensity: 2.1,
    roughness: 0.1,
  });
  flashMaterials.push(bodyMat, trimMat);

  if (type === 'drone') {
    // Menacing biomechanical wasp-fighter silhouette
    const carapace = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.72, 6, 10), bodyMat);
    carapace.rotation.x = Math.PI / 2;
    carapace.scale.set(1.22, 0.65, 1.0);
    group.add(carapace);

    const armorRidge = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.95), plateMat);
    armorRidge.position.set(0, 0.24, -0.05);
    group.add(armorRidge);

    const wingShape = new THREE.Shape();
    wingShape.moveTo(0.28, 0.3);
    wingShape.lineTo(1.28, -0.15);
    wingShape.lineTo(1.05, -0.58);
    wingShape.lineTo(0.28, -0.35);
    wingShape.closePath();
    const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.02,
      bevelSegments: 1,
    });
    wingGeo.rotateX(-Math.PI / 2);

    const wR = new THREE.Mesh(wingGeo, bodyMat);
    wR.position.y = 0.04;
    const wEdgeR = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.04, 0.08), trimMat);
    wEdgeR.position.set(0.76, 0.08, -0.02);
    wEdgeR.rotation.y = -0.36;
    wR.add(wEdgeR);
    const wL = wR.clone();
    wL.scale.x = -1;
    group.add(wR, wL);

    const mandGeo = new THREE.ConeGeometry(0.11, 0.78, 6);
    mandGeo.rotateX(Math.PI / 2);
    for (const side of [-1, 1]) {
      const m = new THREE.Mesh(mandGeo, plateMat);
      m.position.set(side * 0.34, -0.04, 0.74);
      m.rotation.y = side * -0.22;
      group.add(m);
      const ex = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), eyeMat);
      ex.position.set(side * 0.26, 0, -0.62);
      group.add(ex);
    }

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), eyeMat);
    eye.scale.set(1.2, 0.7, 0.8);
    eye.position.set(0, 0.14, 0.56);
    group.add(eye);
    limbs.push(wR, wL);
  } else if (type === 'insect') {
    // Segmented Bio-Mantis with iridescent twin wings and scythe claws
    const thorax = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.82, 6, 10), bodyMat);
    thorax.rotation.x = Math.PI / 2;
    group.add(thorax);

    for (let s = 0; s < 3; s++) {
      const seg = new THREE.Mesh(new THREE.SphereGeometry(0.36 - s * 0.07, 10, 8), s % 2 === 0 ? plateMat : bodyMat);
      seg.scale.set(1.0, 0.72, 1.15);
      seg.position.set(0, 0.06 + s * 0.03, -0.58 - s * 0.38);
      group.add(seg);
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.28 - s * 0.05, 0.035, 5, 12), trimMat);
      rib.position.set(0, 0.06 + s * 0.03, -0.58 - s * 0.38);
      group.add(rib);
    }

    const memMat = new THREE.MeshStandardMaterial({
      color: def.hexColor,
      emissive: def.hexColor,
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.76,
      roughness: 0.18,
    });
    const wGeoF = new THREE.BoxGeometry(1.42, 0.04, 0.36);
    const wGeoR = new THREE.BoxGeometry(1.08, 0.035, 0.28);
    const wR = new THREE.Mesh(wGeoF, memMat);
    wR.position.set(0.84, 0.22, 0.12);
    wR.rotation.y = 0.22;
    const wL = wR.clone();
    wL.position.x = -0.84;
    wL.rotation.y = -0.22;
    const wr2 = new THREE.Mesh(wGeoR, memMat);
    wr2.position.set(0.68, 0.14, -0.28);
    wr2.rotation.y = -0.32;
    const wl2 = wr2.clone();
    wl2.position.x = -0.68;
    wl2.rotation.y = 0.32;
    group.add(wR, wL, wr2, wl2);

    const scytheGeo = new THREE.ConeGeometry(0.12, 0.96, 5);
    scytheGeo.rotateX(Math.PI / 2);
    for (const side of [-1, 1]) {
      const sc = new THREE.Mesh(scytheGeo, trimMat);
      sc.position.set(side * 0.38, -0.06, 0.88);
      sc.rotation.y = side * -0.32;
      group.add(sc);
      limbs.push(sc);
    }
    limbs.unshift(wR, wL);
  } else if (type === 'heavy') {
    // Imposing siege cruiser with beveled prow & triple rotary wing cannons
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.68, 1.72), bodyMat);
    group.add(hull);
    const crown = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.34, 1.25), plateMat);
    crown.position.set(0, 0.42, -0.08);
    group.add(crown);

    const prowGeo = new THREE.CylinderGeometry(0.32, 1.05, 0.92, 6);
    prowGeo.rotateX(Math.PI / 2);
    const prow = new THREE.Mesh(prowGeo, plateMat);
    prow.scale.set(1.2, 0.68, 1.0);
    prow.position.set(0, 0, 1.12);
    group.add(prow);

    const podGeo = new THREE.BoxGeometry(0.62, 0.56, 1.48);
    const barrelGeo = new THREE.CylinderGeometry(0.08, 0.1, 1.08, 8);
    barrelGeo.rotateX(Math.PI / 2);

    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(podGeo, trimMat);
      pod.position.set(side * 1.22, 0.06, 0.06);
      group.add(pod);
      const b1 = new THREE.Mesh(barrelGeo, plateMat);
      b1.position.set(side * 1.12, -0.04, 1.02);
      const b2 = new THREE.Mesh(barrelGeo, eyeMat);
      b2.position.set(side * 1.32, -0.04, 0.96);
      group.add(b1, b2);
    }

    const core = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.11, 8, 18), eyeMat);
    core.rotation.x = Math.PI / 2;
    core.position.set(0, 0.62, -0.08);
    group.add(core);
    limbs.push(core);
  } else if (type === 'kamikaze') {
    // Lethal spinning turbine mine-dart with volatile glowing core
    const spinner = new THREE.Group();
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.46, 0), eyeMat);
    spinner.add(core);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.08, 6, 16), plateMat);
    ring.rotation.x = Math.PI / 2;
    spinner.add(ring);
    const bladeGeo = new THREE.ConeGeometry(0.14, 1.02, 4);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const b = new THREE.Mesh(bladeGeo, trimMat);
      b.position.set(Math.cos(ang) * 0.72, 0, Math.sin(ang) * 0.72);
      b.rotation.z = -Math.cos(ang) * (Math.PI / 2);
      b.rotation.x = Math.sin(ang) * (Math.PI / 2);
      spinner.add(b);
    }
    group.add(spinner);
    limbs.push(spinner);
  } else if (type === 'sniper') {
    // Elongated twin-prong railgun lancer with focusing optic
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.62, 1.5, 6), bodyMat);
    body.rotation.x = Math.PI / 2;
    group.add(body);

    const railGeo = new THREE.BoxGeometry(0.12, 0.14, 2.05);
    const rR = new THREE.Mesh(railGeo, plateMat);
    rR.position.set(0.18, 0, 1.05);
    const rL = rR.clone();
    rL.position.x = -0.18;
    group.add(rR, rL);

    const beamChannel = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 1.9), eyeMat);
    beamChannel.position.set(0, 0, 1.05);
    group.add(beamChannel);

    const finGeo = new THREE.BoxGeometry(1.18, 0.09, 0.56);
    const fR = new THREE.Mesh(finGeo, trimMat);
    fR.position.set(0.84, 0, -0.25);
    fR.rotation.y = 0.62;
    const fL = fR.clone();
    fL.position.x = -0.84;
    fL.rotation.y = -0.62;
    group.add(fR, fL);

    const optic = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 12), eyeMat);
    optic.position.set(0, 0.3, 0.32);
    group.add(optic);
    limbs.push(fR, fL);
  } else if (type === 'shielded') {
    // Armored Aegis Beetle with 3 orbiting shield projector pylons & Fresnel shield
    const shell = new THREE.Mesh(new THREE.DodecahedronGeometry(0.82, 1), bodyMat);
    shell.scale.set(1.18, 0.56, 1.12);
    group.add(shell);

    const armorBand = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.24, 0.55), plateMat);
    armorBand.position.set(0, 0.32, 0);
    group.add(armorBand);

    const orbitRing = new THREE.Group();
    const pylonGeo = new THREE.OctahedronGeometry(0.22, 0);
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2;
      const pylon = new THREE.Mesh(pylonGeo, trimMat);
      pylon.position.set(Math.cos(ang) * 1.18, 0.05, Math.sin(ang) * 1.18);
      orbitRing.add(pylon);
    }
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.07, 6, 20), trimMat);
    halo.rotation.x = Math.PI / 2;
    orbitRing.add(halo);
    group.add(orbitRing);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), eyeMat);
    eye.position.set(0, 0.38, 0.38);
    group.add(eye);

    const sDome = new THREE.Mesh(
      new THREE.SphereGeometry(1.58, 18, 14),
      createFresnelShieldMaterial(0x48d9f2, 0.72),
    );
    group.add(sDome);
    limbs.push(orbitRing);
    return { group, limbs, shieldShell: sDome, flashMaterials, telegraphMat: trimMat };
  } else {
    // Elite Brood Vanguard gunship with crescent mandibles, 4 blades, crown, & Fresnel shield
    const chassis = new THREE.Mesh(new THREE.OctahedronGeometry(1.02, 1), bodyMat);
    chassis.scale.set(1.28, 0.62, 1.18);
    group.add(chassis);

    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.9, 5), plateMat);
    crown.position.set(0, 0.65, -0.2);
    group.add(crown);

    const jawGeo = new THREE.ConeGeometry(0.22, 1.45, 6);
    jawGeo.rotateX(Math.PI / 2);
    for (const side of [-1, 1]) {
      const jaw = new THREE.Mesh(jawGeo, trimMat);
      jaw.position.set(side * 0.85, 0, 1.02);
      jaw.rotation.y = side * -0.28;
      group.add(jaw);
    }

    const bladeGeo = new THREE.BoxGeometry(0.36, 0.1, 1.56);
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const b = new THREE.Mesh(bladeGeo, plateMat);
      b.position.set(Math.cos(ang) * 1.18, 0.02, Math.sin(ang) * 1.18);
      b.rotation.y = -ang + Math.PI / 2;
      group.add(b);
      limbs.push(b);
    }

    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.36, 0.09, 8, 24), trimMat);
    halo.rotation.x = Math.PI / 2;
    group.add(halo);
    limbs.push(halo);

    const core = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 12), eyeMat);
    core.position.set(0, 0.45, 0.35);
    group.add(core);

    const sDome = new THREE.Mesh(
      new THREE.SphereGeometry(1.88, 20, 16),
      createFresnelShieldMaterial(0xd96bff, 0.68),
    );
    group.add(sDome);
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
    color: isOverlord ? 0x3b2226 : 0x1c3a29,
    metalness: isOverlord ? 0.78 : 0.38,
    roughness: isOverlord ? 0.3 : 0.58,
    bumpMap: isOverlord ? textures.hullBump : textures.chitinBump,
    bumpScale: 0.09,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    color: isOverlord ? 0x1d161a : 0x112119,
    metalness: 0.62,
    roughness: 0.48,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: isOverlord ? 0xff7048 : 0x5ef28e,
    emissive: isOverlord ? 0xc2351b : 0x169c52,
    emissiveIntensity: 1.25,
    metalness: 0.45,
    roughness: 0.2,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: isOverlord ? 0xff5a38 : 0x45ff98,
    emissiveIntensity: 2.3,
    roughness: 0.08,
  });
  flashMaterials.push(armorMat, trimMat);

  // Main dreadnought hull / matriarch carapace
  const body = new THREE.Mesh(
    new THREE.DodecahedronGeometry(isOverlord ? 2.95 : 2.5, 1),
    armorMat,
  );
  body.scale.set(1.5, 0.58, 1.12);
  group.add(body);

  // Tiered dorsal superstructure / abdomen sac
  const upperDeck = new THREE.Mesh(
    isOverlord ? new THREE.BoxGeometry(3.2, 0.88, 2.2) : new THREE.SphereGeometry(1.6, 16, 12),
    plateMat,
  );
  upperDeck.position.set(0, 0.75, -0.45);
  if (!isOverlord) upperDeck.scale.set(1.15, 0.65, 1.45);
  group.add(upperDeck);

  // Central pulsing reactor core
  const coreMesh = new THREE.Mesh(new THREE.SphereGeometry(1.02, 18, 16), coreMat);
  coreMesh.position.set(0, 0.78, 0.88);
  group.add(coreMesh);

  // Rotating reactor ring
  const shieldRing = new THREE.Mesh(
    new THREE.TorusGeometry(isOverlord ? 3.85 : 3.2, 0.2, 10, 36),
    trimMat,
  );
  shieldRing.rotation.x = Math.PI / 2;
  group.add(shieldRing);

  // Multi-jointed articulated limbs / wing bastions
  const armCount = isOverlord ? 4 : 6;
  for (let i = 0; i < armCount; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const row = Math.floor(i / 2);
    const pivot = new THREE.Group();
    pivot.position.set(side * (2.5 + row * 0.35), -0.05, -0.7 + row * 1.25);

    const upperArm = new THREE.Mesh(
      new THREE.BoxGeometry(isOverlord ? 2.65 : 2.25, 0.42, 0.72),
      armorMat,
    );
    upperArm.position.x = side * 1.2;
    pivot.add(upperArm);

    const kneeJoint = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8), plateMat);
    kneeJoint.position.set(side * 2.35, 0, 0.1);
    pivot.add(kneeJoint);

    const claw = new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.95, 6), trimMat);
    claw.rotation.x = Math.PI / 2;
    claw.position.set(side * 2.35, 0, 1.15);
    pivot.add(claw);

    group.add(pivot);
    limbs.push(pivot);
  }

  // Independent weapon turrets
  const turretOffsets = isOverlord ? [-2.45, -1.2, 1.2, 2.45] : [-1.95, 1.95];
  const tBaseGeo = new THREE.CylinderGeometry(0.48, 0.62, 0.58, 10);
  const tBarrelGeo = new THREE.CylinderGeometry(0.14, 0.18, 1.85, 8);
  tBarrelGeo.rotateX(Math.PI / 2);

  for (const tx of turretOffsets) {
    const tGroup = new THREE.Group();
    tGroup.position.set(tx, 0.55, 1.25);
    tGroup.add(new THREE.Mesh(tBaseGeo, plateMat));
    const b1 = new THREE.Mesh(tBarrelGeo, trimMat);
    b1.position.set(-0.16, 0.08, 0.9);
    const b2 = new THREE.Mesh(tBarrelGeo, trimMat);
    b2.position.set(0.16, 0.08, 0.9);
    tGroup.add(b1, b2);
    group.add(tGroup);
    turrets.push(tGroup);
  }

  // Massive forward siege jaws
  const prowGeo = new THREE.ConeGeometry(0.68, 2.35, 6);
  prowGeo.rotateX(Math.PI / 2);
  for (const side of [-1, 1]) {
    const prow = new THREE.Mesh(prowGeo, trimMat);
    prow.position.set(side * 1.4, -0.1, 2.45);
    prow.rotation.y = side * -0.16;
    group.add(prow);
  }

  return { group, limbs, turrets, coreMesh, shieldRing, flashMaterials };
}

export function buildPowerUpMesh(type: PowerUpType): THREE.Group {
  const def = POWERUPS[type];
  const group = new THREE.Group();

  const coreGeo =
    def.category === 'weapon'
      ? new THREE.OctahedronGeometry(0.58, 0)
      : def.category === 'defense'
      ? new THREE.IcosahedronGeometry(0.54, 0)
      : def.category === 'offense'
      ? new THREE.DodecahedronGeometry(0.52, 0)
      : new THREE.BoxGeometry(0.7, 0.7, 0.7);

  const coreMat = new THREE.MeshStandardMaterial({
    color: def.hexColor,
    emissive: def.hexColor,
    emissiveIntensity: 1.45,
    roughness: 0.18,
    metalness: 0.35,
  });
  group.add(new THREE.Mesh(coreGeo, coreMat));

  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xdcebe6,
    metalness: 0.88,
    roughness: 0.2,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.065, 8, 20), ringMat);
  ring.rotation.x = Math.PI / 2;
  group.add(ring);

  return group;
}

// ---------- Template-based instancing ----------
// Building rigs from scratch (ExtrudeGeometry, prims, materials) on every spawn costs
// ~12-15 ms of main-thread time per wave on desktop CPUs — several dropped frames on
// phones. Build each rig once as a template, then instantiate cheap clones that SHARE
// geometries and all non-mutated materials. Only materials the engine mutates per
// instance (hit flash / telegraph) are cloned per instance.

const enemyTemplates = new Map<EnemyTypeId, EnemyRig>();
const bossTemplates = new Map<BossTypeId, BossRig>();
const powerupTemplates = new Map<PowerUpType, THREE.Group>();

function cloneHierarchyWithMap(
  root: THREE.Object3D,
): { clone: THREE.Object3D; map: Map<THREE.Object3D, THREE.Object3D> } {
  const map = new Map<THREE.Object3D, THREE.Object3D>();
  const walk = (src: THREE.Object3D, parent: THREE.Object3D | null): THREE.Object3D => {
    // clone(false) shares geometry and material references — cheap and pool-friendly
    const inst = src.clone(false);
    map.set(src, inst);
    if (parent) parent.add(inst);
    for (const child of src.children) walk(child, inst);
    return inst;
  };
  // Clone the root itself so the instance keeps the template's object type (Group)
  return { clone: walk(root, null), map };
}

function remapInstanceMaterials(
  clone: THREE.Object3D,
  templateMats: THREE.MeshStandardMaterial[],
): THREE.MeshStandardMaterial[] {
  const instanceMats = templateMats.map((m) => m.clone());
  const matMap = new Map<THREE.Material, THREE.Material>();
  templateMats.forEach((m, i) => matMap.set(m, instanceMats[i]));
  clone.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if ((mesh as any).isMesh) {
      const inst = matMap.get(mesh.material as THREE.Material);
      if (inst) mesh.material = inst as THREE.Material;
    }
  });
  return instanceMats;
}

/** Cheap per-enemy rig: shared geometries/materials, per-instance flash/telegraph materials. */
export function createEnemyRigInstance(
  type: EnemyTypeId,
  textures: ProceduralTextureSet,
): EnemyRig {
  let tpl = enemyTemplates.get(type);
  if (!tpl) {
    tpl = buildEnemyModel(type, textures);
    enemyTemplates.set(type, tpl);
  }
  const { clone, map } = cloneHierarchyWithMap(tpl.group);
  const flashMaterials = remapInstanceMaterials(clone, tpl.flashMaterials);
  const limbs = tpl.limbs.map((l) => map.get(l)).filter((o): o is THREE.Object3D => Boolean(o));
  const shieldShell = tpl.shieldShell ? (map.get(tpl.shieldShell) as THREE.Mesh | undefined) : undefined;
  const telegraphMat = tpl.telegraphMat
    ? (flashMaterials[tpl.flashMaterials.indexOf(tpl.telegraphMat)] ??
      tpl.telegraphMat.clone())
    : undefined;
  return { group: clone as THREE.Group, limbs, shieldShell, flashMaterials, telegraphMat };
}

/** Cheap per-boss rig from a cached template. */
export function createBossRigInstance(
  type: BossTypeId,
  textures: ProceduralTextureSet,
): BossRig {
  let tpl = bossTemplates.get(type);
  if (!tpl) {
    tpl = buildBossModel(type, textures);
    bossTemplates.set(type, tpl);
  }
  const { clone, map } = cloneHierarchyWithMap(tpl.group);
  const flashMaterials = remapInstanceMaterials(clone, tpl.flashMaterials);
  const limbs = tpl.limbs.map((l) => map.get(l)).filter((o): o is THREE.Object3D => Boolean(o));
  const turrets = tpl.turrets.map((t) => map.get(t)).filter((o): o is THREE.Object3D => Boolean(o));
  const coreMesh = map.get(tpl.coreMesh) as THREE.Mesh;
  const shieldRing = map.get(tpl.shieldRing) as THREE.Mesh;
  return { group: clone as THREE.Group, limbs, turrets, coreMesh, shieldRing, flashMaterials };
}

/** Cheap per-drop powerup: everything shared, only the Group is new. */
export function createPowerUpMeshInstance(type: PowerUpType): THREE.Group {
  let tpl = powerupTemplates.get(type);
  if (!tpl) {
    tpl = buildPowerUpMesh(type);
    powerupTemplates.set(type, tpl);
  }
  return tpl.clone(true) as THREE.Group;
}
