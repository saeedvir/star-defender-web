import * as THREE from 'three';

export interface ProceduralTextureSet {
  hullBump: THREE.CanvasTexture;
  chitinBump: THREE.CanvasTexture;
  asteroidBump: THREE.CanvasTexture;
  planetMap: THREE.CanvasTexture;
  ringMap: THREE.CanvasTexture;
  glowSprite: THREE.CanvasTexture;
  smokeSprite: THREE.CanvasTexture;
  shadowDisc: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function makeNoise(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const aniso = Math.max(1, Math.min(8, maxAnisotropy || 1));

  // 1. Brushed titanium hull panel bump map (linear)
  const [hullC, hullCtx] = makeCanvas(256, 256);
  hullCtx.fillStyle = '#808080';
  hullCtx.fillRect(0, 0, 256, 256);
  const randH = makeNoise(101);
  for (let y = 0; y < 256; y++) {
    const shade = 115 + Math.floor(randH() * 26);
    hullCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
    hullCtx.fillRect(0, y, 256, 1);
  }
  hullCtx.strokeStyle = '#3c3c3c';
  hullCtx.lineWidth = 2;
  for (let i = 0; i < 256; i += 64) {
    hullCtx.beginPath();
    hullCtx.moveTo(0, i);
    hullCtx.lineTo(256, i);
    hullCtx.stroke();
    hullCtx.beginPath();
    hullCtx.moveTo(i, 0);
    hullCtx.lineTo(i, 256);
    hullCtx.stroke();
  }
  hullCtx.fillStyle = '#b4b4b4';
  for (let y = 12; y < 256; y += 64) {
    for (let x = 12; x < 256; x += 64) {
      hullCtx.fillRect(x, y, 3, 3);
      hullCtx.fillRect(x + 40, y, 3, 3);
    }
  }
  const hullBump = new THREE.CanvasTexture(hullC);
  hullBump.wrapS = THREE.RepeatWrapping;
  hullBump.wrapT = THREE.RepeatWrapping;
  hullBump.anisotropy = aniso;

  // 2. Biomechanical chitin ribbed bump map (linear)
  const [chitinC, chitinCtx] = makeCanvas(256, 256);
  chitinCtx.fillStyle = '#5c5c5c';
  chitinCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    const grad = chitinCtx.createLinearGradient(0, y, 0, y + 16);
    grad.addColorStop(0, '#363636');
    grad.addColorStop(0.5, '#b8b8b8');
    grad.addColorStop(1, '#2f2f2f');
    chitinCtx.fillStyle = grad;
    chitinCtx.fillRect(0, y, 256, 16);
  }
  const randC = makeNoise(202);
  for (let i = 0; i < 80; i++) {
    const x = randC() * 256;
    const y = randC() * 256;
    const r = 4 + randC() * 14;
    const g = chitinCtx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(220,220,220,0.28)');
    g.addColorStop(1, 'rgba(40,40,40,0)');
    chitinCtx.fillStyle = g;
    chitinCtx.beginPath();
    chitinCtx.arc(x, y, r, 0, Math.PI * 2);
    chitinCtx.fill();
  }
  const chitinBump = new THREE.CanvasTexture(chitinC);
  chitinBump.wrapS = THREE.RepeatWrapping;
  chitinBump.wrapT = THREE.RepeatWrapping;
  chitinBump.anisotropy = aniso;

  // 3. Asteroid crater bump map (linear)
  const [astC, astCtx] = makeCanvas(256, 256);
  astCtx.fillStyle = '#808080';
  astCtx.fillRect(0, 0, 256, 256);
  const randA = makeNoise(303);
  for (let i = 0; i < 240; i++) {
    const x = randA() * 256;
    const y = randA() * 256;
    const r = 3 + randA() * 22;
    const g = astCtx.createRadialGradient(x, y, r * 0.15, x, y, r);
    const dark = randA() > 0.35;
    g.addColorStop(0, dark ? 'rgba(25,25,25,0.65)' : 'rgba(225,225,225,0.45)');
    g.addColorStop(0.78, dark ? 'rgba(190,190,190,0.35)' : 'rgba(90,90,90,0.25)');
    g.addColorStop(1, 'rgba(128,128,128,0)');
    astCtx.fillStyle = g;
    astCtx.beginPath();
    astCtx.arc(x, y, r, 0, Math.PI * 2);
    astCtx.fill();
  }
  const asteroidBump = new THREE.CanvasTexture(astC);
  asteroidBump.wrapS = THREE.RepeatWrapping;
  asteroidBump.wrapT = THREE.RepeatWrapping;
  asteroidBump.anisotropy = aniso;

  // 4. Banded gas giant texture (sRGB)
  const [plC, plCtx] = makeCanvas(512, 256);
  const randP = makeNoise(404);
  for (let y = 0; y < 256; y++) {
    const band =
      0.55 +
      0.24 * Math.sin(y * 0.08) +
      0.14 * Math.sin(y * 0.21 + 1.2) +
      0.07 * Math.cos(y * 0.43);
    const shade = Math.max(95, Math.min(255, Math.floor(band * 245)));
    plCtx.fillStyle = `rgb(${shade},${Math.min(255, shade + 8)},${Math.min(255, shade + 14)})`;
    plCtx.fillRect(0, y, 512, 1);
  }
  for (let i = 0; i < 65; i++) {
    const x = randP() * 512;
    const y = randP() * 256;
    const rx = 20 + randP() * 75;
    const ry = 4 + randP() * 14;
    plCtx.fillStyle = `rgba(255,255,255,${0.05 + randP() * 0.12})`;
    plCtx.beginPath();
    plCtx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    plCtx.fill();
  }
  const planetMap = new THREE.CanvasTexture(plC);
  planetMap.colorSpace = THREE.SRGBColorSpace;
  planetMap.wrapS = THREE.RepeatWrapping;
  planetMap.wrapT = THREE.ClampToEdgeWrapping;
  planetMap.anisotropy = aniso;

  // 5. Planetary ring alpha/color map (sRGB)
  const [rgC, rgCtx] = makeCanvas(256, 32);
  for (let x = 0; x < 256; x++) {
    const t = x / 255;
    const edge = Math.sin(t * Math.PI);
    const stripes =
      0.45 +
      0.32 * Math.sin(t * 48) +
      0.18 * Math.cos(t * 112 + 0.7);
    const gap = t > 0.56 && t < 0.62 ? 0.12 : 1;
    const alpha = Math.max(0, Math.min(1, edge * stripes * gap * 0.85));
    const lum = Math.floor(190 + stripes * 60);
    rgCtx.fillStyle = `rgba(${lum},${lum},${Math.min(255, lum + 10)},${alpha})`;
    rgCtx.fillRect(x, 0, 1, 32);
  }
  const ringMap = new THREE.CanvasTexture(rgC);
  ringMap.colorSpace = THREE.SRGBColorSpace;
  ringMap.anisotropy = aniso;

  // 6. Soft additive glow sprite (sRGB)
  const [glC, glCtx] = makeCanvas(128, 128);
  const glGrad = glCtx.createRadialGradient(64, 64, 0, 64, 64, 64);
  glGrad.addColorStop(0, 'rgba(255,255,255,1)');
  glGrad.addColorStop(0.28, 'rgba(255,255,255,0.75)');
  glGrad.addColorStop(0.65, 'rgba(255,255,255,0.18)');
  glGrad.addColorStop(1, 'rgba(255,255,255,0)');
  glCtx.fillStyle = glGrad;
  glCtx.fillRect(0, 0, 128, 128);
  const glowSprite = new THREE.CanvasTexture(glC);
  glowSprite.colorSpace = THREE.SRGBColorSpace;

  // 7. Smoke puff sprite (sRGB)
  const [smC, smCtx] = makeCanvas(128, 128);
  const randS = makeNoise(505);
  for (let i = 0; i < 8; i++) {
    const ox = 64 + (randS() - 0.5) * 26;
    const oy = 64 + (randS() - 0.5) * 26;
    const rr = 26 + randS() * 24;
    const g = smCtx.createRadialGradient(ox, oy, 2, ox, oy, rr);
    g.addColorStop(0, 'rgba(220,235,230,0.42)');
    g.addColorStop(1, 'rgba(220,235,230,0)');
    smCtx.fillStyle = g;
    smCtx.beginPath();
    smCtx.arc(ox, oy, rr, 0, Math.PI * 2);
    smCtx.fill();
  }
  const smokeSprite = new THREE.CanvasTexture(smC);
  smokeSprite.colorSpace = THREE.SRGBColorSpace;

  // 8. Soft contact shadow disc
  const [shC, shCtx] = makeCanvas(128, 128);
  const shGrad = shCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
  shGrad.addColorStop(0, 'rgba(0,0,0,0.52)');
  shGrad.addColorStop(0.65, 'rgba(0,0,0,0.22)');
  shGrad.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const shadowDisc = new THREE.CanvasTexture(shC);

  return {
    hullBump,
    chitinBump,
    asteroidBump,
    planetMap,
    ringMap,
    glowSprite,
    smokeSprite,
    shadowDisc,
    dispose: () => {
      hullBump.dispose();
      chitinBump.dispose();
      asteroidBump.dispose();
      planetMap.dispose();
      ringMap.dispose();
      glowSprite.dispose();
      smokeSprite.dispose();
      shadowDisc.dispose();
    },
  };
}
