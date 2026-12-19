import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { MissionDef } from '../game/types';
import { createAsteroidGeometry } from './models';
import type { ProceduralTextureSet } from './textures';

interface BgAsteroid {
  x: number;
  y: number;
  z: number;
  scale: number;
  rx: number;
  ry: number;
  rz: number;
  vx: number;
  vz: number;
  vrx: number;
  vry: number;
}

export class WorldScene {
  public readonly scene: THREE.Scene;
  private starFar: THREE.InstancedMesh;
  private starNear: THREE.InstancedMesh;
  private starFarData: Float32Array;
  private starNearData: Float32Array;
  private nebulaMat: THREE.ShaderMaterial;
  private nebulaMesh: THREE.Mesh;
  private planetGroup: THREE.Group;
  private planetMesh: THREE.Mesh;
  private planetMat: THREE.MeshStandardMaterial;
  private planetRing: THREE.Mesh;
  private planetRingMat: THREE.MeshBasicMaterial;
  private hiveGroup: THREE.Group;
  private bgAsteroidsMesh: THREE.InstancedMesh;
  private bgAsteroids: BgAsteroid[] = [];
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private pmremTexture: THREE.Texture | null = null;
  private dummy = new THREE.Object3D();

  constructor(
    renderer: THREE.WebGLRenderer,
    private textures: ProceduralTextureSet,
    isSoftwareGl: boolean,
  ) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050b0e);
    this.scene.fog = new THREE.FogExp2(0x050b0e, 0.0045);

    // Mandatory studio environment reflection for PBR metals on every device
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    this.pmremTexture = envTarget.texture;
    this.scene.environment = this.pmremTexture;
    roomEnv.dispose();
    pmrem.dispose();

    // Warm/cool 3-point lighting rig
    this.hemiLight = new THREE.HemisphereLight(0x88c8ff, 0x16241f, 0.9);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff0d6, 2.2);
    this.keyLight.position.set(16, 28, 12);
    if (!isSoftwareGl) {
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(1024, 1024);
      this.keyLight.shadow.camera.left = -20;
      this.keyLight.shadow.camera.right = 20;
      this.keyLight.shadow.camera.top = 18;
      this.keyLight.shadow.camera.bottom = -18;
      this.keyLight.shadow.camera.near = 2;
      this.keyLight.shadow.camera.far = 70;
      this.keyLight.shadow.bias = -0.0005;
      this.keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x45f2b0, 1.15);
    this.rimLight.position.set(-18, -10, -24);
    this.scene.add(this.rimLight);

    // Animated deep-space nebula backdrop shader plane
    this.nebulaMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColorA: { value: new THREE.Color('#0d3d35') },
        uColorB: { value: new THREE.Color('#0d263b') },
        uBg: { value: new THREE.Color('#050b0e') },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform vec3 uBg;
        varying vec2 vUv;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }
        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p *= 2.02;
            a *= 0.5;
          }
          return v;
        }
        void main() {
          vec2 uv = vUv;
          uv.y -= uTime * 0.018;
          float n1 = fbm(uv * 3.4 + vec2(1.4, 0.5));
          float n2 = fbm(uv * 6.0 - vec2(0.8, uTime * 0.014));
          float swirl = fbm(uv * 2.2 + vec2(n1 * 0.8, -n2 * 0.7));
          float band = smoothstep(0.22, 0.88, swirl * 0.85 + n1 * 0.35);
          vec3 glowA = uColorA * 2.25;
          vec3 glowB = uColorB * 2.05;
          vec3 col = mix(uBg * 1.15, glowA, band * 0.78);
          col = mix(col, glowB, smoothstep(0.38, 0.92, n2) * 0.65);
          // Subtle diagonal cosmic dust ridge
          float ridge = exp(-pow((vUv.y - 0.55 + (vUv.x - 0.5) * 0.35) * 3.6, 2.0));
          col += mix(uColorA, uColorB, 0.5) * ridge * n1 * 1.15;
          float vignette = smoothstep(1.3, 0.18, length((vUv - 0.5) * 1.38));
          gl_FragColor = vec4(col * (0.58 + 0.58 * vignette), 1.0);
        }
      `,
      depthWrite: false,
    });
    this.nebulaMesh = new THREE.Mesh(new THREE.PlaneGeometry(180, 150), this.nebulaMat);
    this.nebulaMesh.rotation.x = -Math.PI / 2;
    this.nebulaMesh.position.set(0, -24, -6);
    this.scene.add(this.nebulaMesh);

    // Parallax Starfields via InstancedMesh — sleek pinpoint stars
    const starGeo = new THREE.SphereGeometry(0.055, 6, 4);
    const starFarMat = new THREE.MeshBasicMaterial({ color: 0xe6f7f2 });
    const starNearMat = new THREE.MeshBasicMaterial({ color: 0xa6ffe0 });

    const farCount = 240;
    this.starFar = new THREE.InstancedMesh(starGeo, starFarMat, farCount);
    this.starFar.frustumCulled = false;
    this.starFarData = new Float32Array(farCount * 4);
    for (let i = 0; i < farCount; i++) {
      this.starFarData[i * 4 + 0] = (Math.random() - 0.5) * 95;
      this.starFarData[i * 4 + 1] = -18 - Math.random() * 5;
      this.starFarData[i * 4 + 2] = (Math.random() - 0.5) * 74;
      this.starFarData[i * 4 + 3] = 0.55 + Math.random() * 1.15;
    }
    this.scene.add(this.starFar);

    const nearCount = 95;
    this.starNear = new THREE.InstancedMesh(starGeo, starNearMat, nearCount);
    this.starNear.frustumCulled = false;
    this.starNearData = new Float32Array(nearCount * 4);
    for (let i = 0; i < nearCount; i++) {
      this.starNearData[i * 4 + 0] = (Math.random() - 0.5) * 76;
      this.starNearData[i * 4 + 1] = -9 - Math.random() * 5;
      this.starNearData[i * 4 + 2] = (Math.random() - 0.5) * 64;
      this.starNearData[i * 4 + 3] = 0.75 + Math.random() * 1.4;
    }
    this.scene.add(this.starNear);

    // Distant ringed planet landmark
    this.planetGroup = new THREE.Group();
    this.planetGroup.position.set(14.5, -13.5, -14.5);
    this.planetMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.planetMap,
      roughness: 0.85,
      metalness: 0.05,
      emissive: 0x16424d,
      emissiveIntensity: 0.35,
    });
    this.planetMesh = new THREE.Mesh(new THREE.SphereGeometry(7.2, 32, 24), this.planetMat);
    this.planetGroup.add(this.planetMesh);

    const ringGeo = new THREE.RingGeometry(8.8, 13.8, 48);
    // Map ring UVs radially
    const pos = ringGeo.attributes.position as THREE.BufferAttribute;
    const uv = ringGeo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const dist = Math.sqrt(x * x + y * y);
      uv.setXY(i, (dist - 8.8) / (13.8 - 8.8), 0.5);
    }
    this.planetRingMat = new THREE.MeshBasicMaterial({
      map: this.textures.ringMap,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
      color: 0x8de2f2,
    });
    this.planetRing = new THREE.Mesh(ringGeo, this.planetRingMat);
    this.planetRing.rotation.x = Math.PI * 0.42;
    this.planetRing.rotation.y = 0.32;
    this.planetGroup.add(this.planetRing);
    this.scene.add(this.planetGroup);

    // Distant biomechanical hive spires (toggled by mission theme)
    this.hiveGroup = new THREE.Group();
    const spireMat = new THREE.MeshStandardMaterial({
      color: 0x1a2923,
      roughness: 0.78,
      metalness: 0.25,
      bumpMap: textures.chitinBump,
      bumpScale: 0.08,
    });
    const spireGlowMat = new THREE.MeshBasicMaterial({
      color: 0x3ef29c,
      transparent: true,
      opacity: 0.55,
    });
    for (let i = 0; i < 6; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const sg = new THREE.Group();
      const s = 1.8 + (i % 3) * 0.9;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(s, s * 4.5, 7), spireMat);
      cone.rotation.z = side * 0.22;
      sg.add(cone);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(s * 0.8, 0.14, 6, 16), spireGlowMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -s * 0.4;
      sg.add(ring);
      sg.position.set(side * (17 + (i % 2) * 6), -12, -24 + i * 9.5);
      this.hiveGroup.add(sg);
    }
    this.hiveGroup.visible = false;
    this.scene.add(this.hiveGroup);

    // Background parallax asteroid field via InstancedMesh (deeper, subtler value for clear figure-ground)
    const bgAstGeo = createAsteroidGeometry(17, 1);
    const bgAstMat = new THREE.MeshStandardMaterial({
      color: 0x3a4240,
      roughness: 0.94,
      metalness: 0.1,
      bumpMap: textures.asteroidBump,
      bumpScale: 0.16,
    });
    const bgAstCount = 26;
    this.bgAsteroidsMesh = new THREE.InstancedMesh(bgAstGeo, bgAstMat, bgAstCount);
    this.bgAsteroidsMesh.frustumCulled = false;
    const tint = new THREE.Color();
    for (let i = 0; i < bgAstCount; i++) {
      this.bgAsteroids.push({
        x: (Math.random() - 0.5) * 48,
        y: -5 - Math.random() * 10,
        z: (Math.random() - 0.5) * 46,
        scale: 0.45 + Math.random() * 1.15,
        rx: Math.random() * Math.PI,
        ry: Math.random() * Math.PI,
        rz: Math.random() * Math.PI,
        vx: (Math.random() - 0.5) * 0.4,
        vz: 1.8 + Math.random() * 3.8,
        vrx: (Math.random() - 0.5) * 0.5,
        vry: (Math.random() - 0.5) * 0.6,
      });
      tint.setHSL(0.45 + (Math.random() - 0.5) * 0.12, 0.08, 0.55 + Math.random() * 0.35);
      this.bgAsteroidsMesh.setColorAt(i, tint);
    }
    if (this.bgAsteroidsMesh.instanceColor) {
      this.bgAsteroidsMesh.instanceColor.needsUpdate = true;
    }
    this.scene.add(this.bgAsteroidsMesh);

    this.update(0.016, 1.0);
  }

  applyMissionTheme(mission: MissionDef): void {
    const bg = new THREE.Color(mission.bgColor);
    this.scene.background = bg;
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(bg);
      this.scene.fog.density = mission.fogDensity;
    }
    this.nebulaMat.uniforms.uBg.value.copy(bg);
    this.nebulaMat.uniforms.uColorA.value.set(mission.nebulaPrimary);
    this.nebulaMat.uniforms.uColorB.value.set(mission.nebulaSecondary);

    this.planetMat.color.set(mission.planetColor);
    this.planetMat.emissive.set(mission.planetAccent);
    this.planetMat.emissiveIntensity = 0.28;
    this.planetRingMat.color.set(mission.planetAccent);
    this.planetRing.visible = mission.hasRingedPlanet;
    this.hiveGroup.visible = mission.hasHiveStructures;
    this.rimLight.color.set(mission.planetAccent);
  }

  update(dt: number, scrollMult = 1.0): void {
    this.nebulaMat.uniforms.uTime.value += dt * scrollMult;
    this.planetMesh.rotation.y += dt * 0.035;
    this.planetGroup.position.z += dt * 0.06 * scrollMult;
    if (this.planetGroup.position.z > 20) this.planetGroup.position.z = -24;

    if (this.hiveGroup.visible) {
      this.hiveGroup.position.z += dt * 2.2 * scrollMult;
      if (this.hiveGroup.position.z > 14) this.hiveGroup.position.z -= 19;
    }

    // Update far stars
    const farCount = this.starFarData.length / 4;
    for (let i = 0; i < farCount; i++) {
      let z = this.starFarData[i * 4 + 2] + dt * 3.8 * scrollMult;
      if (z > 32) z -= 68;
      this.starFarData[i * 4 + 2] = z;
      this.dummy.position.set(this.starFarData[i * 4 + 0], this.starFarData[i * 4 + 1], z);
      const s = this.starFarData[i * 4 + 3];
      this.dummy.scale.set(s, s, s * (1 + scrollMult * 0.4));
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.starFar.setMatrixAt(i, this.dummy.matrix);
    }
    this.starFar.instanceMatrix.needsUpdate = true;

    // Update near stars
    const nearCount = this.starNearData.length / 4;
    for (let i = 0; i < nearCount; i++) {
      let z = this.starNearData[i * 4 + 2] + dt * 11.5 * scrollMult;
      if (z > 28) z -= 58;
      this.starNearData[i * 4 + 2] = z;
      this.dummy.position.set(this.starNearData[i * 4 + 0], this.starNearData[i * 4 + 1], z);
      const s = this.starNearData[i * 4 + 3];
      this.dummy.scale.set(s * 0.85, s * 0.85, s * 1.9);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.starNear.setMatrixAt(i, this.dummy.matrix);
    }
    this.starNear.instanceMatrix.needsUpdate = true;

    // Update drifting background asteroids
    for (let i = 0; i < this.bgAsteroids.length; i++) {
      const a = this.bgAsteroids[i];
      a.x += a.vx * dt * scrollMult;
      a.z += a.vz * dt * scrollMult;
      a.rx += a.vrx * dt;
      a.ry += a.vry * dt;
      if (a.z > 24) {
        a.z = -24;
        a.x = (Math.random() - 0.5) * 48;
      }
      this.dummy.position.set(a.x, a.y, a.z);
      this.dummy.rotation.set(a.rx, a.ry, a.rz);
      this.dummy.scale.setScalar(a.scale);
      this.dummy.updateMatrix();
      this.bgAsteroidsMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.bgAsteroidsMesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.starFar.geometry.dispose();
    (this.starFar.material as THREE.Material).dispose();
    (this.starNear.material as THREE.Material).dispose();
    this.nebulaMesh.geometry.dispose();
    this.nebulaMat.dispose();
    this.planetMesh.geometry.dispose();
    this.planetMat.dispose();
    this.planetRing.geometry.dispose();
    this.planetRingMat.dispose();
    this.bgAsteroidsMesh.geometry.dispose();
    (this.bgAsteroidsMesh.material as THREE.Material).dispose();
    if (this.pmremTexture) this.pmremTexture.dispose();
  }
}
