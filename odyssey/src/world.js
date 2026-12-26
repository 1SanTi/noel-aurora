import * as THREE from '../vendor/three.module.js';
import { loadShapes, N, SHAPE_LABELS } from './shapes.js';

export function terrainH(x, z) {
  const r = Math.hypot(x, z);
  const flat = Math.min(1, Math.max(0, (r - 13) / 14));
  return flat * (0.55 * Math.sin(x * .085) * Math.cos(z * .075) + 0.28 * Math.sin(x * .17 + z * .11));
}

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const q = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  q.addColorStop(0, 'rgba(255,255,255,1)');
  q.addColorStop(.25, 'rgba(255,248,225,.85)');
  q.addColorStop(.6, 'rgba(255,222,160,.24)');
  q.addColorStop(1, 'rgba(255,210,140,0)');
  g.fillStyle = q; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function labelTexture(title, sub, color) {
  const c = document.createElement('canvas'); c.width = 384; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(4,14,32,.78)';
  g.beginPath(); g.roundRect(6, 6, 372, 116, 18); g.fill();
  g.strokeStyle = color; g.lineWidth = 2; g.stroke();
  g.fillStyle = '#ffe8be'; g.textAlign = 'center';
  g.font = '600 34px "Songti SC","Noto Serif CJK SC",serif';
  g.fillText(title, 192, 58);
  g.fillStyle = '#a9c5df'; g.font = '16px Consolas,monospace';
  g.fillText(sub, 192, 94);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export async function createWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x07142c, 0.012);
  const camera = new THREE.PerspectiveCamera(68, innerWidth / innerHeight, 0.1, 260);
  camera.position.set(0, 2.0, 13.0);

  // ---------- sky dome ----------
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(180, 32, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { uTime: { value: 0 } },
      vertexShader: `varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `varying vec3 vP; uniform float uTime;
        void main(){ float h=normalize(vP).y; vec3 top=vec3(0.015,0.035,0.11); vec3 mid=vec3(0.05,0.11,0.26); vec3 bot=vec3(0.10,0.20,0.38);
        vec3 c=mix(bot,mid,smoothstep(-0.08,0.28,h)); c=mix(c,top,smoothstep(0.25,0.85,h)); gl_FragColor=vec4(c,1.0); }`
    })
  );
  scene.add(sky);

  // ---------- stars ----------
  const starPos = new Float32Array(900 * 3);
  for (let i = 0; i < 900; i++) {
    const a = Math.random() * Math.PI * 2, y = 0.08 + Math.random() * 0.85, r = Math.sqrt(1 - y * y);
    starPos[i * 3] = Math.cos(a) * r * 150;
    starPos[i * 3 + 1] = y * 150;
    starPos[i * 3 + 2] = Math.sin(a) * r * 150;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xe8f4ff, size: 0.75, sizeAttenuation: true, transparent: true, opacity: 0.82, map: glowTexture(), depthWrite: false, blending: THREE.AdditiveBlending })));

  // ---------- aurora ribbons ----------
  const auroraUniforms = { uTime: { value: 0 } };
  const auroraMats = [];
  [[0x50e6a0, 0.28, 0], [0x64beff, 0.22, 1.8], [0x9b8cff, 0.16, 3.5]].forEach(([col, alpha, ph]) => {
    const geo = new THREE.PlaneGeometry(170, 34, 48, 8);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uTime: auroraUniforms.uTime, uColor: { value: new THREE.Color(col) }, uAlpha: { value: alpha }, uPhase: { value: ph } },
      vertexShader: `uniform float uTime,uPhase; varying vec2 vUv; varying float vWave;
        void main(){ vUv=uv; vec3 p=position;
          p.y += sin(p.x*0.055+uTime*0.35+uPhase)*5.0 + sin(p.x*0.11-uTime*0.22+uPhase*2.0)*2.6;
          p.z += sin(p.x*0.04+uTime*0.18+uPhase)*6.0;
          vWave=sin(p.x*0.055+uTime*0.35+uPhase);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0); }`,
      fragmentShader: `uniform vec3 uColor; uniform float uAlpha; varying vec2 vUv; varying float vWave;
        void main(){ float v=sin(vUv.y*3.14159); float fade=smoothstep(0.0,0.18,vUv.x)*smoothstep(1.0,0.82,vUv.x);
          float a=uAlpha*pow(v,1.6)*fade*(0.65+0.35*vWave); gl_FragColor=vec4(uColor,a); }`
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(0, 34 + ph * 3, -58 - ph * 6);
    m.rotation.x = -0.16;
    scene.add(m);
    auroraMats.push(mat);
  });

  // ---------- lights ----------
  scene.add(new THREE.HemisphereLight(0x7fa8dc, 0x0a1528, 0.42));
  const moon = new THREE.DirectionalLight(0xcfe6ff, 0.72);
  moon.position.set(-24, 34, -18);
  scene.add(moon);
  const treeLight = new THREE.PointLight(0xffd68a, 2.2, 24, 1.4);
  treeLight.position.set(0, 5.2, 0);
  scene.add(treeLight);

  // ---------- snowfield ----------
  const groundGeo = new THREE.PlaneGeometry(170, 170, 72, 72);
  groundGeo.rotateX(-Math.PI / 2);
  const gp = groundGeo.attributes.position;
  for (let i = 0; i < gp.count; i++) gp.setY(i, terrainH(gp.getX(i), gp.getZ(i)));
  groundGeo.computeVertexNormals();
  const ground = new THREE.Mesh(groundGeo, new THREE.MeshStandardMaterial({ color: 0x9cb8d8, roughness: 0.95, metalness: 0.02 }));
  scene.add(ground);

  // plaza glow disc
  const disc = new THREE.Mesh(new THREE.CircleGeometry(6.8, 64), new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0x9ec8ff, transparent: true, opacity: 0.36, blending: THREE.AdditiveBlending, depthWrite: false }));
  disc.rotation.x = -Math.PI / 2; disc.position.y = 0.03; scene.add(disc);

  // ---------- mountains ----------
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + .13;
    const dist = 62 + (i % 3) * 9;
    const h = 13 + (i * 7 % 15);
    const rad = 9 + (i * 5 % 8);
    const m = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 6), new THREE.MeshStandardMaterial({ color: 0x233b66, roughness: 1, flatShading: true }));
    m.position.set(Math.cos(a) * dist, h * .42 - 1, Math.sin(a) * dist);
    m.rotation.y = a;
    scene.add(m);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(rad * .42, h * .38, 6), new THREE.MeshStandardMaterial({ color: 0xdbeaff, roughness: .9, flatShading: true }));
    cap.position.set(Math.cos(a) * dist, h * .42 - 1 + h * .31, Math.sin(a) * dist);
    cap.rotation.y = a;
    scene.add(cap);
  }

  // ---------- frozen lake ----------
  const lake = new THREE.Mesh(new THREE.CircleGeometry(10, 64), new THREE.MeshStandardMaterial({ color: 0x2b6296, emissive: 0x123256, emissiveIntensity: .5, roughness: .16, metalness: .35, transparent: true, opacity: .82 }));
  lake.rotation.x = -Math.PI / 2; lake.position.set(19, 0.04, -15); scene.add(lake);
  const lakeGlow = new THREE.Mesh(new THREE.RingGeometry(9.6, 10.6, 64), new THREE.MeshBasicMaterial({ color: 0x8fd8ff, transparent: true, opacity: .28, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
  lakeGlow.rotation.x = -Math.PI / 2; lakeGlow.position.set(19, 0.06, -15); scene.add(lakeGlow);

  // ---------- cozy cabin ----------
  const cabin = new THREE.Group();
  cabin.position.set(-16, terrainH(-16, -11), -11);
  cabin.rotation.y = .55;
  const wall = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.7, 3.6), new THREE.MeshStandardMaterial({ color: 0x4a352c, roughness: .92 }));
  wall.position.y = 1.35; cabin.add(wall);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.5, 2.1, 4), new THREE.MeshStandardMaterial({ color: 0xe6f1ff, roughness: .9, flatShading: true }));
  roof.position.y = 3.7; roof.rotation.y = Math.PI / 4; cabin.add(roof);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(1.1, .9), new THREE.MeshBasicMaterial({ color: 0xffd27a }));
  win.position.set(-1.1, 1.4, 1.82); cabin.add(win);
  const win2 = win.clone(); win2.position.x = 1.1; cabin.add(win2);
  const door = new THREE.Mesh(new THREE.BoxGeometry(.85, 1.7, .08), new THREE.MeshStandardMaterial({ color: 0x2a1d18 }));
  door.position.set(0, .85, 1.83); cabin.add(door);
  const chim = new THREE.Mesh(new THREE.BoxGeometry(.5, 1.6, .5), new THREE.MeshStandardMaterial({ color: 0x513b35 }));
  chim.position.set(1.1, 4.1, -.6); cabin.add(chim);
  const cabinLight = new THREE.PointLight(0xffb85c, 2.5, 18, 1.6);
  cabinLight.position.set(0, 2, 3.2); cabin.add(cabinLight);
  scene.add(cabin);

  // ---------- lantern path ----------
  const orbGeo = new THREE.SphereGeometry(.16, 10, 10);
  const orbMat = new THREE.MeshBasicMaterial({ color: 0xffdf9e });
  const postMat = new THREE.MeshStandardMaterial({ color: 0x22304a, roughness: .8 });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const x = Math.cos(a) * 10.5, z = Math.sin(a) * 10.5, y = terrainH(x, z);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.045, .06, 1.1, 6), postMat);
    post.position.set(x, y + .55, z); scene.add(post);
    const orb = new THREE.Mesh(orbGeo, orbMat); orb.position.set(x, y + 1.18, z); scene.add(orb);
  }

  // ---------- particle Christmas tree (morphing 3D point cloud) ----------
  const shapes = await loadShapes();
  const makeAttr = (arr, size) => new THREE.BufferAttribute(arr, size);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', makeAttr(new Float32Array(shapes[0].pos), 3));
  geo.setAttribute('aTarget', makeAttr(new Float32Array(shapes[0].pos), 3));
  geo.setAttribute('aColor', makeAttr(new Float32Array(shapes[0].col), 3));
  geo.setAttribute('aColorB', makeAttr(new Float32Array(shapes[0].col), 3));
  geo.setAttribute('aBright', makeAttr(new Float32Array(shapes[0].bright), 1));
  const rnd = new Float32Array(N * 2);
  for (let i = 0; i < N * 2; i++) rnd[i] = Math.random();
  geo.setAttribute('aSeed', makeAttr(rnd, 2));

  const treeUniforms = {
    uMorph: { value: 0 }, uTime: { value: 0 }, uSize: { value: 2.6 }, uPinish: { value: 1 }
  };
  const treeMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: treeUniforms,
    vertexShader: `attribute vec3 aTarget; attribute vec3 aColor; attribute vec3 aColorB;
      attribute float aBright; attribute vec2 aSeed;
      uniform float uMorph,uTime,uSize;
      varying vec3 vCol; varying float vAlpha;
      void main(){
        float v=smoothstep(0.0,1.0,uMorph);
        float q=4.0*v*(1.0-v);
        vec3 p=mix(position,aTarget,v);
        float ang=aSeed.x*6.28318+v*3.72;
        p.x+=cos(ang)*aSeed.y*q*1.95;
        p.y+=sin(ang)*aSeed.y*q*2.0-q*0.45;
        p.z+=sin(ang*1.3)*aSeed.y*q*1.4;
        p.y+=sin(uTime*1.7+aSeed.x*18.0)*0.015;
        vCol=mix(aColor,aColorB,v);
        float fade=uMorph>0.0001?smoothstep(0.0,0.14,uMorph):1.0;
        vAlpha=aBright*fade;
        vec4 mv=modelViewMatrix*vec4(p,1.0);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(uSize*aBright*(22.0/max(1.0,-mv.z)),1.0,13.0);
      }`,
    fragmentShader: `varying vec3 vCol; varying float vAlpha;
      void main(){ vec2 d=gl_PointCoord-0.5; float r=length(d);
        if(r>0.5) discard;
        float a=exp(-r*r*13.0)*vAlpha;
        float cross=max(0.0,1.0-abs(d.x)*14.0)*max(0.0,1.0-abs(d.y)*14.0)*0.28;
        gl_FragColor=vec4(vCol*(1.0+cross),a); }`
  });
  const tree = new THREE.Points(geo, treeMat);
  scene.add(tree);

  // golden spiral garland + ornaments + star (visible on pine shape)
  const pineDecor = new THREE.Group();
  const spiralPts = [];
  for (let i = 0; i <= 420; i++) {
    const t = i / 420, y = .5 + t * 6.2, rad = 2.15 * Math.pow(1 - t, .85) + .05;
    const a = t * Math.PI * 2 * 5.2;
    spiralPts.push(new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad));
  }
  const garland = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spiralPts), 420, .018, 5, false),
    new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: .8, blending: THREE.AdditiveBlending })
  );
  pineDecor.add(garland);
  const ornColors = [0xe0364b, 0xffd27a, 0x5ed6ff, 0xfff8ef];
  for (let i = 0; i < 26; i++) {
    const t = .1 + (i * .37 % .75), y = .5 + t * 6.2, rad = 2.15 * Math.pow(1 - t, .85);
    const a = i * 2.399;
    const o = new THREE.Mesh(new THREE.SphereGeometry(.07 + (i % 3) * .01, 10, 10), new THREE.MeshStandardMaterial({ color: ornColors[i % 4], emissive: ornColors[i % 4], emissiveIntensity: .5, roughness: .3 }));
    o.position.set(Math.cos(a) * rad, y, Math.sin(a) * rad);
    pineDecor.add(o);
  }
  const starSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffe6a8, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  starSprite.position.set(0, 7.35, 0); starSprite.scale.set(2.6, 2.6, 1);
  pineDecor.add(starSprite);
  scene.add(pineDecor);

  // rotating base light ring
  const ringN = 180, ringPos = new Float32Array(ringN * 3);
  for (let i = 0; i < ringN; i++) {
    const a = (i / ringN) * Math.PI * 2, rad = i % 3 ? 3.1 : 2.35;
    ringPos[i * 3] = Math.cos(a) * rad; ringPos[i * 3 + 1] = .06; ringPos[i * 3 + 2] = Math.sin(a) * rad;
  }
  const ringGeo = new THREE.BufferGeometry();
  ringGeo.setAttribute('position', new THREE.BufferAttribute(ringPos, 3));
  const lightRing = new THREE.Points(ringGeo, new THREE.PointsMaterial({ color: 0xffdf9e, size: .14, map: glowTexture(), transparent: true, opacity: .72, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(lightRing);

  // ---------- game booths (portals around the plaza) ----------
  const boothDefs = [
    { angle: -1.05, title: '星光接雪', sub: 'STAR CATCH', color: '#ffd682', game: 'catch' },
    { angle: 1.05, title: '雪球对决', sub: 'SNOW DUEL · 2P', color: '#ff7b8a', game: 'duel' },
    { angle: 2.25, title: '点亮圣诞树', sub: 'DECORATE', color: '#8fd8ff', game: 'decorate' },
    { angle: -2.25, title: '游戏库', sub: 'GAME LIBRARY', color: '#9be8c8', game: 'library' },
    { angle: Math.PI, title: '双人房间', sub: 'CO-OP ROOM', color: '#d0bffd', game: 'room' }
  ];
  const booths = [];
  boothDefs.forEach(d => {
    const rad = 10.8, x = Math.sin(d.angle) * rad, z = Math.cos(d.angle) * rad;
    const g = new THREE.Group();
    g.position.set(x, terrainH(x, z), z);
    g.lookAt(0, 0, 0);
    const col = new THREE.Color(d.color);
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1b3152, emissive: col, emissiveIntensity: .35, roughness: .5 });
    [-1.05, 1.05].forEach(px => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(.16, 2.9, .16), frameMat);
      p.position.set(px, 1.45, 0); g.add(p);
    });
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.35, .16, .16), frameMat);
    top.position.y = 2.9; g.add(top);
    const veil = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 2.65), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .16, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    veil.position.y = 1.45; g.add(veil);
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTexture(d.title, d.sub, d.color), transparent: true, depthWrite: false }));
    label.position.set(0, 3.55, 0); label.scale.set(2.6, .87, 1); g.add(label);
    scene.add(g);
    booths.push({ ...d, x, z, group: g });
  });

  // ---------- falling snow ----------
  const snowN = 1400, snowPos = new Float32Array(snowN * 3), snowVel = new Float32Array(snowN);
  for (let i = 0; i < snowN; i++) {
    snowPos[i * 3] = (Math.random() - .5) * 70;
    snowPos[i * 3 + 1] = Math.random() * 24;
    snowPos[i * 3 + 2] = (Math.random() - .5) * 70;
    snowVel[i] = .8 + Math.random() * 1.6;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: .12, map: glowTexture(), transparent: true, opacity: .75, depthWrite: false }));
  scene.add(snow);

  // ---------- remote player avatar ----------
  const avatar = new THREE.Group();
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: .85 });
  const b1 = new THREE.Mesh(new THREE.SphereGeometry(.42, 16, 12), snowMat); b1.position.y = .45; avatar.add(b1);
  const b2 = new THREE.Mesh(new THREE.SphereGeometry(.29, 16, 12), snowMat); b2.position.y = 1.08; avatar.add(b2);
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(.22, .22, .38, 12), new THREE.MeshStandardMaterial({ color: 0x1d3557 }));
  hat.position.y = 1.55; avatar.add(hat);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(.06, .26, 8), new THREE.MeshStandardMaterial({ color: 0xff9a3c, emissive: 0xff6a00, emissiveIntensity: .4 }));
  nose.rotation.x = Math.PI / 2; nose.position.set(0, 1.08, .3); avatar.add(nose);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0x9be8c8, transparent: true, opacity: .45, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.position.y = 1.1; halo.scale.set(2.2, 2.2, 1); avatar.add(halo);
  avatar.visible = false;
  scene.add(avatar);

  // ---------- state & API ----------
  let cur = 0, morphStart = -10, morphDur = 1.78, decorAlpha = 1;
  let slowFrames = 0, lowQuality = false;

  function setShape(i, now) {
    i = ((i % shapes.length) + shapes.length) % shapes.length;
    if (i === cur) return;
    const tgt = shapes[i];
    geo.attributes.aTarget.array.set(tgt.pos); geo.attributes.aTarget.needsUpdate = true;
    geo.attributes.aColorB.array.set(tgt.col); geo.attributes.aColorB.needsUpdate = true;
    geo.attributes.aBright.array.set(tgt.bright); geo.attributes.aBright.needsUpdate = true;
    morphStart = now;
    cur = i;
  }

  function update(dt, time, player, remoteState) {
    if (!lowQuality) {
      slowFrames = dt > .042 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
      if (slowFrames > 20) {
        lowQuality = true;
        geo.setDrawRange(0, 9000);
        snowGeo.setDrawRange(0, 700);
        renderer.setPixelRatio(1);
      }
    }
    auroraUniforms.uTime.value = time;
    treeUniforms.uTime.value = time;
    const u = Math.min(1, Math.max(0, (time - morphStart) / morphDur));
    treeUniforms.uMorph.value = u;
    if (u >= 1) {
      // 把当前形态固化为起点，方便下一次变形
      const s = shapes[cur];
      geo.attributes.position.array.set(s.pos); geo.attributes.position.needsUpdate = true;
      geo.attributes.aColor.array.set(s.col); geo.attributes.aColor.needsUpdate = true;
      morphStart = -10; treeUniforms.uMorph.value = 0;
    }
    decorAlpha += ((cur === 0 ? 1 : 0) - decorAlpha) * Math.min(1, dt * 2.4);
    pineDecor.visible = decorAlpha > .02;
    pineDecor.scale.setScalar(.85 + .15 * decorAlpha);
    garland.material.opacity = .8 * decorAlpha;
    starSprite.material.opacity = (.72 + .24 * Math.sin(time * 2.6)) * decorAlpha;
    treeLight.intensity = 1.6 + .8 * decorAlpha;
    lightRing.rotation.y = time * .12;
    tree.rotation.y = Math.sin(time * .18) * .12;

    // snow follows camera, drifts down
    const sp = snowGeo.attributes.position.array;
    for (let i = 0; i < snowN; i++) {
      sp[i * 3 + 1] -= snowVel[i] * dt;
      sp[i * 3] += Math.sin(time * .5 + i) * .12 * dt;
      if (sp[i * 3 + 1] < terrainH(sp[i * 3], sp[i * 3 + 2]) - .4) sp[i * 3 + 1] = 22;
    }
    snowGeo.attributes.position.needsUpdate = true;
    snow.position.set(player.x, 0, player.z);

    if (remoteState) {
      avatar.visible = true;
      avatar.position.x += (remoteState.x - avatar.position.x) * Math.min(1, dt * 9);
      avatar.position.z += (remoteState.z - avatar.position.z) * Math.min(1, dt * 9);
      avatar.position.y = terrainH(avatar.position.x, avatar.position.z) + Math.sin(time * 2) * .04;
      avatar.rotation.y = remoteState.yaw || 0;
    } else avatar.visible = false;
  }

  function getNearbyBooth(x, z) {
    let best = null, bestD = 2.35;
    for (const b of booths) {
      const d = Math.hypot(x - b.x, z - b.z);
      if (d < bestD) { bestD = d; best = b; }
    }
    return best;
  }

  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  }
  addEventListener('resize', resize);

  return { scene, camera, renderer, shapes, setShape, update, getNearbyBooth, booths, terrainH, getShape: () => cur, SHAPE_LABELS };
}
