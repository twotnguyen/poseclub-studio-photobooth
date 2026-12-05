import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Box, Eye, Focus, Grid2X2 } from 'lucide-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Language, TRANSLATIONS } from '../../i18n/translations';

interface Studio3DTabProps {
  language: Language;
}

type PresetView = 'overview' | 'machine';
type ViewName = PresetView | 'first';

const VIEWS: Record<PresetView, { position: [number, number, number]; target: [number, number, number] }> = {
  overview: { position: [-2.5, 2.8, 9.8], target: [-0.5, 1.7, -1.2] },
  machine: { position: [1, 2.9, 3.5], target: [1.3, 1.9, -1.5] },
};
const AVATAR_SCALE = (3.45 * 0.8) / 1.705; // 80% of the booth canopy height
const FIRST_PERSON_EYE_HEIGHT = 1.48 * AVATAR_SCALE;

export const Studio3DTab: React.FC<Studio3DTabProps> = ({ language }) => {
  const t = TRANSLATIONS[language].threeD;
  const containerRef = useRef<HTMLDivElement>(null);
  const frameViewRef = useRef<(view: ViewName) => void>(() => {});
  const [following, setFollowing] = useState(true);
  const [webglError, setWebglError] = useState(false);
  const followRef = useRef(true);
  const inputRef = useRef({ forward: 0, right: 0 });
  const setDirection = (forward: number, right: number): void => {
    inputRef.current.forward = forward;
    inputRef.current.right = right;
  };
  const toggleFollow = (): void => {
    followRef.current = !followRef.current;
    setFollowing(followRef.current);
  };
  const directionProps = (forward: number, right: number) => ({
    onPointerDown: () => setDirection(forward, right),
    onPointerUp: () => setDirection(0, 0),
    onPointerLeave: () => setDirection(0, 0),
    onPointerCancel: () => setDirection(0, 0),
    onKeyDown: (event: React.KeyboardEvent<HTMLButtonElement>) => {
      if (event.key === 'Enter' || event.key === ' ') setDirection(forward, right);
    },
    onKeyUp: (event: React.KeyboardEvent<HTMLButtonElement>) => {
      if (event.key === 'Enter' || event.key === ' ') setDirection(0, 0);
    },
    onBlur: () => setDirection(0, 0),
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#e6a2b8');
    scene.fog = new THREE.Fog('#e6a2b8', 16, 34);

    const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 100);

    const renderer = (() => {
      try {
        return new THREE.WebGLRenderer({ antialias: true });
      } catch {
        return null;
      }
    })();
    if (!renderer) {
      setWebglError(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);
    renderer.domElement.style.touchAction = 'none';

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    let firstPerson = false;
    let lookYaw = 0;
    let lookPitch = 0;
    let dragging = false;
    let lastPointerX = 0;
    let lastPointerY = 0;
    const frameView = (view: ViewName): void => {
      if (view === 'first') {
        firstPerson = true;
        lookYaw = avatar.rotation.y;
        lookPitch = 0;
        dragging = false;
        controls.enabled = false;
        return;
      }
      firstPerson = false;
      controls.enabled = true;
      const [px, py, pz] = VIEWS[view].position;
      const [tx, ty, tz] = VIEWS[view].target;
      const aspect = camera.aspect || 1;
      const portrait = aspect < 0.8;
      const focusX = portrait ? (view === 'machine' ? 1.3 : -0.5) : tx;
      const focus = new THREE.Vector3(focusX, ty, tz);
      const destination = new THREE.Vector3(px, py, pz);
      if (portrait) destination.sub(focus).multiplyScalar(Math.min(1.8, 0.9 / aspect)).add(focus);
      camera.position.copy(destination);
      controls.target.copy(focus);
      controls.update();
    };
    frameViewRef.current = frameView;
    const onPointerDown = (event: PointerEvent): void => {
      if (!firstPerson) return;
      dragging = true;
      lastPointerX = event.clientX;
      lastPointerY = event.clientY;
      renderer.domElement.setPointerCapture(event.pointerId);
    };
    const onPointerMove = (event: PointerEvent): void => {
      if (!dragging || !firstPerson) return;
      lookYaw -= (event.clientX - lastPointerX) * 0.004;
      lookPitch = Math.max(-1.45, Math.min(1.45, lookPitch - (event.clientY - lastPointerY) * 0.004));
      lastPointerX = event.clientX;
      lastPointerY = event.clientY;
    };
    const onPointerUp = (): void => { dragging = false; };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerUp);
    controls.enablePan = false;
    controls.minDistance = 2.5;
    controls.maxDistance = 13;
    controls.minPolarAngle = 0.25;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.minAzimuthAngle = -1.5;
    controls.maxAzimuthAngle = 1.2;
    controls.update();

    const textures: THREE.Texture[] = [];
    const makeTexture = (
      draw: (ctx: CanvasRenderingContext2D, size: number) => void,
      size = 256
    ): THREE.Texture => {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (ctx) draw(ctx, size);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      textures.push(texture);
      return texture;
    };

    const mat = (
      color: THREE.ColorRepresentation,
      opts: THREE.MeshStandardMaterialParameters = {}
    ): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...opts });

    const addBox = (
      parent: THREE.Object3D,
      w: number, h: number, d: number,
      material: THREE.Material,
      x: number, y: number, z: number
    ): THREE.Mesh => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };

    const addPlane = (
      parent: THREE.Object3D,
      w: number, h: number,
      material: THREE.Material,
      x: number, y: number, z: number,
      rotationX = 0, rotationY = 0
    ): THREE.Mesh => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
      mesh.position.set(x, y, z);
      mesh.rotation.set(rotationX, rotationY, 0);
      parent.add(mesh);
      return mesh;
    };

    const roundedRect = (w: number, h: number, r: number): THREE.Shape => {
      const shape = new THREE.Shape();
      shape.moveTo(-w / 2 + r, -h / 2);
      shape.lineTo(w / 2 - r, -h / 2);
      shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
      shape.lineTo(w / 2, h / 2 - r);
      shape.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
      shape.lineTo(-w / 2 + r, h / 2);
      shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
      shape.lineTo(-w / 2, -h / 2 + r);
      shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
      return shape;
    };

    // Room shell: pink walls, warm ceiling, dark tiled floor, white skirting.
    const room = new THREE.Group();
    scene.add(room);
    const pink = mat('#e08bad', { roughness: 0.95 });
    const white = mat('#f6f3ef', { roughness: 0.7 });
    const gold = mat('#c9a24f', { metalness: 0.75, roughness: 0.3 });

    const tileTexture = makeTexture((ctx, size) => {
      ctx.fillStyle = '#3d3d40';
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = '#2e2e31';
      ctx.lineWidth = 5;
      ctx.strokeRect(0, 0, size, size);
      ctx.strokeStyle = 'rgba(255,255,255,0.035)';
      ctx.lineWidth = 1;
      ctx.strokeRect(4, 4, size - 8, size - 8);
    });
    tileTexture.wrapS = THREE.RepeatWrapping;
    tileTexture.wrapT = THREE.RepeatWrapping;
    tileTexture.repeat.set(2, 6);

    const floor = addBox(room, 8, 0.08, 16, mat('#ffffff', { map: tileTexture, roughness: 0.55 }), -2, -0.04, 1);
    floor.castShadow = false;
    const backWall = addBox(room, 8, 4.2, 0.12, pink, -2, 2.1, -5);
    backWall.castShadow = false;
    const leftWall = addBox(room, 0.12, 4.2, 16, pink, -6, 2.1, 1);
    leftWall.castShadow = false;
    const rightWall = addBox(room, 0.12, 4.2, 16, pink, 2, 2.1, 1);
    rightWall.castShadow = false;
    addBox(room, 8, 0.1, 16, mat('#e8a45d', { emissive: '#e8a45d', emissiveIntensity: 0.75, roughness: 1 }), -2, 4.22, 1).castShadow = false;
    addBox(room, 8, 0.18, 0.14, white, -2, 0.09, -4.93);
    addBox(room, 0.14, 0.18, 16, white, -5.93, 0.09, 1);
    addBox(room, 0.14, 0.18, 16, white, 1.93, 0.09, 1);
    // Walkable visitor avatar.
    const avatar = new THREE.Group();
    avatar.position.set(-4.9, 0, -4.1);
    avatar.rotation.y = 1.1;
    avatar.scale.setScalar(AVATAR_SCALE);
    room.add(avatar);
    const skin = mat('#e8bb9a', { roughness: 0.8 });
    const outfit = mat('#242226', { roughness: 0.9 });
    const hair = mat('#2b211d', { roughness: 0.9 });
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), skin);
    head.position.y = 1.55;
    head.castShadow = true;
    avatar.add(head);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), hair);
    cap.position.y = 1.56;
    avatar.add(cap);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.5, 14), outfit);
    torso.position.y = 1.16;
    torso.castShadow = true;
    avatar.add(torso);
    const limbs: { arm: THREE.Group; leg: THREE.Group }[] = [];
    for (const side of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(side * 0.2, 1.36, 0);
      const armMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.44, 10), outfit);
      armMesh.position.y = -0.22;
      armMesh.castShadow = true;
      arm.add(armMesh);
      avatar.add(arm);
      const leg = new THREE.Group();
      leg.position.set(side * 0.085, 0.88, 0);
      const legMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.72, 10), outfit);
      legMesh.position.y = -0.36;
      legMesh.castShadow = true;
      leg.add(legMesh);
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.2), mat('#f3efe9'));
      shoe.position.set(0, -0.71, 0.04);
      leg.add(shoe);
      avatar.add(leg);
      limbs.push({ arm, leg });
    }

    // Gold-framed mirror with a faked reflection painted onto the glass.
    const mirrorTexture = makeTexture((ctx, size) => {
      const gradient = ctx.createLinearGradient(0, 0, size, size);
      gradient.addColorStop(0, '#c9c6c0');
      gradient.addColorStop(0.45, '#ddd4cc');
      gradient.addColorStop(1, '#b6a7a4');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillRect(16, 18, 62, 96);
      ctx.fillStyle = 'rgba(220,180,170,0.5)';
      ctx.fillRect(112, 120, 78, 110);
      ctx.fillStyle = 'rgba(255,240,210,0.8)';
      for (const [x, y, r] of [[40, 34, 8], [75, 46, 6], [110, 28, 7], [160, 52, 5]]) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    const mirror = new THREE.Group();
    mirror.position.set(-2.3, 2.3, -4.88);
    room.add(mirror);
    addBox(mirror, 3.5, 0.14, 0.12, gold, 0, 1.02, 0);
    addBox(mirror, 3.5, 0.14, 0.12, gold, 0, -1.02, 0);
    addBox(mirror, 0.14, 2.18, 0.12, gold, -1.68, 0, 0);
    addBox(mirror, 0.14, 2.18, 0.12, gold, 1.68, 0, 0);
    addPlane(mirror, 3.2, 1.86, mat('#ffffff', { map: mirrorTexture, metalness: 0.55, roughness: 0.18 }), 0, 0, 0.065);
    addPlane(mirror, 0.42, 0.55, mat('#fff8f0'), -1.0, -0.42, 0.07);
    addPlane(mirror, 0.5, 0.62, mat('#f3e7e2'), -0.45, -0.35, 0.072);

    // Sheer mint curtain along the left wall.
    const curtainGeometry = new THREE.PlaneGeometry(5.4, 3.9, 32, 8);
    const curtainPositions = curtainGeometry.attributes.position;
    for (let i = 0; i < curtainPositions.count; i += 1) {
      const x = curtainPositions.getX(i);
      const y = curtainPositions.getY(i);
      curtainPositions.setZ(i, 0.08 * Math.sin(x * 4) + 0.035 * Math.sin(x * 9 + y));
    }
    curtainGeometry.computeVertexNormals();
    const curtain = new THREE.Mesh(
      curtainGeometry,
      mat('#b5e0dc', { emissive: '#7fc7c0', emissiveIntensity: 0.25, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false })
    );
    curtain.position.set(-5.82, 2.1, 0.4);
    curtain.rotation.y = Math.PI / 2;
    room.add(curtain);
    const sparklePositions = new Float32Array(90 * 3);
    for (let i = 0; i < 90; i += 1) {
      sparklePositions[i * 3] = (Math.random() - 0.5) * 5.2;
      sparklePositions[i * 3 + 1] = (Math.random() - 0.5) * 3.7;
      sparklePositions[i * 3 + 2] = 0.16;
    }
    const sparkleGeometry = new THREE.BufferGeometry();
    sparkleGeometry.setAttribute('position', new THREE.BufferAttribute(sparklePositions, 3));
    curtain.add(new THREE.Points(sparkleGeometry, new THREE.PointsMaterial({
      color: '#ffffff', size: 0.035, transparent: true, opacity: 0.85, depthWrite: false,
    })));
    addBox(room, 0.06, 0.06, 5.6, gold, -5.86, 4.1, 0.4);

    // Brass chandelier with glowing bulbs.
    const chandelier = new THREE.Group();
    chandelier.position.set(-2.7, 0, -2);
    room.add(chandelier);
    addBox(chandelier, 0.04, 1.1, 0.04, gold, 0, 3.67, 0);
    addBox(chandelier, 1.9, 0.035, 0.035, gold, 0, 3.16, 0);
    const armB = addBox(chandelier, 1.4, 0.035, 0.035, gold, 0, 3.16, 0);
    armB.rotation.y = Math.PI / 2;
    const bulbMaterial = mat('#fff3dc', { emissive: '#ffdda0', emissiveIntensity: 2.4, roughness: 0.2 });
    for (const [x, z] of [[-0.92, 0], [0.92, 0], [0, -0.68], [0, 0.68], [0, 0]]) {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), bulbMaterial);
      bulb.position.set(x, 3.07, z);
      chandelier.add(bulb);
    }
    const chandelierLight = new THREE.PointLight('#ffd5a0', 22, 9, 2);
    chandelierLight.position.set(-2.7, 3.05, -2);
    scene.add(chandelierLight);

    // Round velvet stool with props tray.
    const stool = new THREE.Group();
    stool.position.set(-2.9, 0, 0.7);
    room.add(stool);
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.09, 32), mat('#f7f4f0', { roughness: 0.9 }));
    seat.position.y = 1.02;
    seat.castShadow = true;
    stool.add(seat);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.2, 0.96, 24), gold);
    stem.position.y = 0.52;
    stem.castShadow = true;
    stool.add(stem);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.5, 0.05, 32), gold);
    foot.position.y = 0.03;
    foot.castShadow = true;
    stool.add(foot);
    const tray = addBox(stool, 0.62, 0.07, 0.4, mat('#1f1f22', { roughness: 0.5 }), 0, 1.1, 0);
    tray.rotation.y = 0.35;
    for (const [x, color] of [[-0.18, '#f4c7d7'], [0.08, '#ffffff'], [0.26, '#f6d98a']] as const) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.018, 8, 20, Math.PI * 1.35), mat(color));
      band.position.set(x, 1.17, 0);
      band.rotation.set(Math.PI / 2, 0, 0.35);
      stool.add(band);
    }

    // Gold display shelf with small props.
    const shelf = new THREE.Group();
    shelf.position.set(1.55, 0, -3.5);
    room.add(shelf);
    shelf.rotation.y = -Math.PI / 2;
    for (const x of [-0.68, 0.68]) addBox(shelf, 0.045, 2.1, 0.05, gold, x, 1.05, 0);
    for (const y of [0.35, 1.0, 1.65]) addBox(shelf, 1.42, 0.045, 0.52, gold, 0, y, 0);
    for (const [x, y, color] of [
      [-0.4, 0.48, '#f3b6c9'], [0.15, 0.5, '#f8df94'], [0.5, 0.5, '#bfe4df'],
      [-0.35, 1.14, '#ffffff'], [0.3, 1.15, '#f0a9c0'], [-0.1, 1.78, '#f8d98a'],
    ] as const) {
      const prop = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), mat(color));
      prop.position.set(x, y, 0);
      shelf.add(prop);
    }

    // Corkboard of printed strips on the right wall.
    const corkTexture = makeTexture((ctx, size) => {
      ctx.fillStyle = '#a97a52';
      ctx.fillRect(0, 0, size, size);
      const colors = ['#fdf8f1', '#f4d9dd', '#e9f0ea', '#f6e6c8'];
      for (let i = 0; i < 12; i += 1) {
        ctx.save();
        ctx.translate(24 + (i % 4) * 54, 24 + Math.floor(i / 4) * 68);
        ctx.rotate((i % 3 - 1) * 0.08);
        ctx.fillStyle = colors[i % colors.length];
        ctx.fillRect(0, 0, 40, 52);
        ctx.fillStyle = '#c6a8a8';
        ctx.fillRect(5, 6, 30, 26);
        ctx.fillStyle = '#9c8b8b';
        ctx.fillRect(5, 36, 22, 2);
        ctx.restore();
      }
    });
    addBox(room, 0.06, 1.5, 1.8, mat('#ffffff', { map: corkTexture }), 1.89, 2.5, 0.9);

    // The photobooth machine itself.
    const machine = new THREE.Group();
    machine.position.set(1.3, 0, -1.5);
    machine.rotation.y = -Math.PI / 2;
    room.add(machine);
    addBox(machine, 2, 1.35, 1.25, white, 0, 0.675, 0);
    addBox(machine, 1.66, 1.0, 0.03, mat('#ebe8e4'), 0, 0.7, 0.64);
    addBox(machine, 0.14, 0.03, 0.04, mat('#1e1e1e'), 0.6, 0.72, 0.67);
    const ledMaterial = mat('#ffffff', { emissive: '#e6f4ff', emissiveIntensity: 1.8, roughness: 0.25 });
    addBox(machine, 0.56, 0.09, 0.035, ledMaterial, -0.35, 0.42, 0.665);
    const printerLight = new THREE.PointLight('#dcefff', 3, 2.5, 2);
    printerLight.position.set(-0.35, 0.42, 0.9);
    machine.add(printerLight);
    addBox(machine, 0.16, 0.1, 0.02, mat('#c94a45'), -0.62, 0.93, 0.66);

    const consoleBlock = addBox(machine, 2, 0.6, 1.25, white, 0, 1.62, 0);
    consoleBlock.rotation.x = 0.55;
    const screenTexture = makeTexture((ctx, size) => {
      const gradient = ctx.createLinearGradient(0, 0, size, size);
      gradient.addColorStop(0, '#16262e');
      gradient.addColorStop(1, '#0b141a');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(40, 34, size - 80, size - 90);
      ctx.fillStyle = '#f8f2ea';
      ctx.font = 'italic 40px Georgia';
      ctx.textAlign = 'center';
      ctx.fillText('Poseclub', size / 2, size / 2 - 8);
      ctx.font = '13px sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.fillText('STUDIO  ·  FULLERTON', size / 2, size / 2 + 18);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(70, size - 56, size - 140, 16);
    });
    const screenTilt = -Math.PI / 2 + 0.55;
    const bezel = addBox(machine, 1.38, 0.03, 0.6, mat('#101820'), 0, 1.9, 0.2);
    bezel.rotation.x = 0.55;
    const screen = addPlane(
      machine, 1.28, 0.52,
      mat('#ffffff', { map: screenTexture, emissiveMap: screenTexture, emissive: '#ffffff', emissiveIntensity: 0.8, side: THREE.DoubleSide }),
      0, 1.94, 0.22, screenTilt
    );
    screen.castShadow = false;
    addBox(machine, 0.18, 0.32, 0.1, mat('#202225'), 0.82, 1.98, 0.28).rotation.x = 0.55;
    addBox(machine, 0.13, 0.06, 0.11, mat('#c94a45'), 0.82, 2.02, 0.35).rotation.x = 0.55;
    for (const x of [-0.82, -0.66]) {
      const button = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 16), gold);
      button.position.set(x, 1.95, 0.2);
      machine.add(button);
    }

    // Upper camera chamber, dark glass and vertical light bars.
    addBox(machine, 2, 1.05, 1.25, white, 0, 2.52, 0);
    addPlane(
      machine, 1.74, 0.94,
      mat('#294248', { metalness: 0.45, roughness: 0.12, transparent: true, opacity: 0.94 }),
      0, 2.55, 0.632
    );
    const frameShape = new THREE.ShapeGeometry(roundedRect(0.44, 0.74, 0.2));
    const innerFrame = new THREE.Mesh(frameShape, mat('#c9a24f', { metalness: 0.7, roughness: 0.3, side: THREE.DoubleSide }));
    innerFrame.position.set(0, 2.62, 0.64);
    machine.add(innerFrame);
    const innerGlass = new THREE.Mesh(
      new THREE.ShapeGeometry(roundedRect(0.37, 0.67, 0.17)),
      mat('#3b5358', { metalness: 0.6, roughness: 0.16, side: THREE.DoubleSide })
    );
    innerGlass.position.set(0, 2.62, 0.645);
    machine.add(innerGlass);
    addBox(machine, 0.055, 0.84, 0.03, ledMaterial, -0.79, 2.55, 0.646);
    addBox(machine, 0.055, 0.84, 0.03, ledMaterial, 0.79, 2.55, 0.646);
    addBox(machine, 0.8, 0.045, 0.03, ledMaterial, 0, 2.1, 0.646);

    // Sloped canopy with a bright diffuser and side panels.
    const hood = addBox(machine, 2.16, 0.16, 1.35, white, 0, 3.15, -0.08);
    hood.rotation.x = -0.3;
    addPlane(machine, 1.9, 0.6, mat('#ffffff', { emissive: '#e6f4ff', emissiveIntensity: 1.8, side: THREE.DoubleSide }), 0, 3, 0.48, 0.55);
    for (const x of [-1.06, 1.06]) {
      addBox(machine, 0.06, 0.5, 1.3, white, x, 3.02, -0.05).rotation.x = -0.3;
    }
    const canopyLight = new THREE.PointLight('#e9f5ff', 9, 4.5, 2);
    canopyLight.position.set(0, 2.95, 0.3);
    machine.add(canopyLight);
    for (const x of [-0.85, 0.85]) {
      for (const z of [-0.5, 0.5]) {
        const caster = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.09, 12), mat('#202124'));
        caster.position.set(x, 0.04, z);
        machine.add(caster);
      }
    }

    // Lighting: soft ambient fill, one key light and the practical lights above.
    scene.add(new THREE.HemisphereLight('#fff1f6', '#4b3c42', 1.5));
    const key = new THREE.DirectionalLight('#fff5e9', 2.1);
    key.position.set(2, 7, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -9;
    key.shadow.camera.right = 9;
    key.shadow.camera.top = 9;
    key.shadow.camera.bottom = -9;
    key.shadow.bias = -0.0005;
    scene.add(key);
    const fill = new THREE.PointLight('#ffd3e2', 7, 12, 2);
    fill.position.set(-3.5, 2.5, 3);
    scene.add(fill);

    const resize = (): void => {
      const width = container.clientWidth;
      const height = container.clientHeight;
      if (!width || !height) return;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    };
    resize();
    frameView('overview');
    const observer = new ResizeObserver(resize);
    observer.observe(container);

    const clock = new THREE.Clock();
    const keys = new Set<string>();
    const orbitKeys = new Set<string>();
    const orbitOffset = new THREE.Vector3();
    const orbitSpherical = new THREE.Spherical();
    const onKeyDown = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null;
      if (
        event.ctrlKey || event.metaKey || event.altKey ||
        target?.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName ?? '')
      ) return;
      const key = event.key.toLowerCase();
      if (target === container && ['arrowleft', 'arrowright', 'arrowup', 'arrowdown', '+', '=', '-', '_'].includes(key)) {
        orbitKeys.add(key);
        event.preventDefault();
        return;
      }
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
        keys.add(key);
        event.preventDefault();
      }
    };
    const onKeyUp = (event: KeyboardEvent): void => {
      const key = event.key.toLowerCase();
      keys.delete(key);
      orbitKeys.delete(key);
    };
    const clearInput = (): void => {
      keys.clear();
      orbitKeys.clear();
      inputRef.current = { forward: 0, right: 0 };
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearInput);
    document.addEventListener('visibilitychange', clearInput);
    let walkPhase = 0;
    const lastAvatarPosition = avatar.position.clone();
    let frame = 0;
    const animate = (): void => {
      frame = requestAnimationFrame(animate);
      const delta = clock.getDelta();
      ledMaterial.emissiveIntensity = 1.7 + 0.25 * Math.sin(clock.getElapsedTime() * 1.6);
      const forward = Math.max(-1, Math.min(1, inputRef.current.forward + Number(keys.has('w') || keys.has('arrowup')) - Number(keys.has('s') || keys.has('arrowdown'))));
      const right = Math.max(-1, Math.min(1, inputRef.current.right + Number(keys.has('d') || keys.has('arrowright')) - Number(keys.has('a') || keys.has('arrowleft'))));
      const moving = forward !== 0 || right !== 0;
      if (moving) {
        const forwardVector = firstPerson
          ? new THREE.Vector3(Math.sin(lookYaw), 0, Math.cos(lookYaw))
          : new THREE.Vector3().subVectors(controls.target, camera.position);
        forwardVector.y = 0;
        forwardVector.normalize();
        const rightVector = new THREE.Vector3().crossVectors(forwardVector, new THREE.Vector3(0, 1, 0)).normalize();
        const direction = forwardVector.multiplyScalar(forward).addScaledVector(rightVector, right).normalize();
        avatar.position.addScaledVector(direction, delta * 1.8);
        avatar.position.x = Math.max(-5.2, Math.min(1.2, avatar.position.x));
        avatar.position.z = Math.max(-4.3, Math.min(6.2, avatar.position.z));
        for (const [cx, cz, radius] of [[1.3, -1.5, 1.3], [-2.9, 0.7, 0.85]]) {
          const dx = avatar.position.x - cx;
          const dz = avatar.position.z - cz;
          const distance = Math.hypot(dx, dz);
          if (distance > 0 && distance < radius) {
            avatar.position.x = cx + (dx / distance) * radius;
            avatar.position.z = cz + (dz / distance) * radius;
          }
        }
        if (!firstPerson) avatar.rotation.y = Math.atan2(direction.x, direction.z);
        walkPhase += delta * 10;
      } else {
        walkPhase += delta * 2;
      }
      const swing = Math.sin(walkPhase) * (moving ? 0.55 : 0.03);
      limbs.forEach(({ arm, leg }, index) => {
        arm.rotation.x = index === 0 ? swing : -swing;
        leg.rotation.x = index === 0 ? -swing : swing;
      });
      avatar.position.y = moving ? Math.abs(Math.sin(walkPhase)) * 0.035 : 0;
      const followDelta = new THREE.Vector3(avatar.position.x - lastAvatarPosition.x, 0, avatar.position.z - lastAvatarPosition.z);
      if (firstPerson) {
        avatar.rotation.y = lookYaw;
        const facing = new THREE.Vector3(
          Math.sin(lookYaw) * Math.cos(lookPitch),
          Math.sin(lookPitch),
          Math.cos(lookYaw) * Math.cos(lookPitch)
        );
        camera.position.set(avatar.position.x, avatar.position.y + FIRST_PERSON_EYE_HEIGHT, avatar.position.z).addScaledVector(facing, 0.05);
        const lookAt = camera.position.clone().addScaledVector(facing, 3);
        camera.lookAt(lookAt);
      } else {
        if (orbitKeys.size > 0) {
          orbitOffset.copy(camera.position).sub(controls.target);
          orbitSpherical.setFromVector3(orbitOffset);
          if (orbitKeys.has('arrowleft')) orbitSpherical.theta -= delta * 1.2;
          if (orbitKeys.has('arrowright')) orbitSpherical.theta += delta * 1.2;
          if (orbitKeys.has('arrowup')) orbitSpherical.phi -= delta * 0.8;
          if (orbitKeys.has('arrowdown')) orbitSpherical.phi += delta * 0.8;
          if (orbitKeys.has('+') || orbitKeys.has('=')) orbitSpherical.radius -= delta * 4;
          if (orbitKeys.has('-') || orbitKeys.has('_')) orbitSpherical.radius += delta * 4;
          orbitSpherical.phi = Math.max(controls.minPolarAngle, Math.min(controls.maxPolarAngle, orbitSpherical.phi));
          orbitSpherical.theta = Math.max(controls.minAzimuthAngle, Math.min(controls.maxAzimuthAngle, orbitSpherical.theta));
          orbitSpherical.radius = Math.max(controls.minDistance, Math.min(controls.maxDistance, orbitSpherical.radius));
          camera.position.copy(controls.target).add(orbitOffset.setFromSpherical(orbitSpherical));
        }
        if (followRef.current) {
          camera.position.add(followDelta);
          controls.target.add(followDelta);
        }
        controls.update();
      }
      avatar.visible = !firstPerson;
      lastAvatarPosition.copy(avatar.position);
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(frame);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearInput);
      document.removeEventListener('visibilitychange', clearInput);
      frameViewRef.current = () => {};
      controls.dispose();
      scene.traverse((object) => {
        const renderable = object as THREE.Mesh;
        renderable.geometry?.dispose();
        const material = renderable.material;
        if (Array.isArray(material)) material.forEach((item) => item.dispose());
        else material?.dispose();
      });
      textures.forEach((texture) => texture.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);


  if (webglError) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-4 bg-[#FAF8F5] px-6 text-center">
        <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-black/50">{t.badge}</span>
        <p className="font-editorial text-xl text-black">{t.webglUnavailable}</p>
        <Link to="/studio" className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-black/25 px-4 font-mono text-xs uppercase tracking-wider text-black hover:bg-black hover:text-white">
          <ArrowLeft className="w-3.5 h-3.5" />
          {t.back}
        </Link>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#e6a2b8]">
      <div ref={containerRef} className="absolute inset-0" style={{ touchAction: 'none' }} role="img" aria-label={t.canvasLabel} tabIndex={0} />

      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-3 sm:p-5">
        <div className="pointer-events-auto rounded-xl bg-[#FAF8F5]/90 px-3 py-2 sm:px-5 sm:py-3 shadow-sm">
          <span className="text-[9px] sm:text-[10px] font-mono tracking-widest text-black/50 uppercase">
            {t.badge}
          </span>
          <h2 className="font-editorial text-lg sm:text-2xl text-black leading-tight">{t.title}</h2>
          <p className="text-[10px] sm:text-xs text-black/60 [@media(max-height:500px)]:hidden">
            {t.subtitle}
          </p>
        </div>
        <Link
          to="/studio"
          className="pointer-events-auto inline-flex items-center min-h-11 gap-1.5 rounded-full bg-[#FAF8F5]/90 px-3 sm:px-4 text-xs font-mono text-black shadow-sm hover:bg-white"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{t.back}</span>
        </Link>
      </div>

      <div className="absolute bottom-16 left-3 flex flex-col items-center gap-1 sm:bottom-20 sm:left-5 sm:gap-2">
        <button
          type="button"
          onClick={toggleFollow}
          className="min-h-8 rounded-full border border-black/20 bg-[#FAF8F5]/90 px-2.5 text-[10px] font-mono text-black"
        >
          {following ? t.followOn : t.followOff}
        </button>
        <div className="grid w-[138px] grid-cols-3 gap-1">
          <span />
          <button type="button" aria-label={t.moveUp} {...directionProps(1, 0)} className="h-11 rounded-full border border-black/20 bg-[#FAF8F5]/90 font-mono text-lg text-black">↑</button>
          <span />
          <button type="button" aria-label={t.moveLeft} {...directionProps(0, -1)} className="h-11 rounded-full border border-black/20 bg-[#FAF8F5]/90 font-mono text-lg text-black">←</button>
          <button type="button" aria-label={t.moveDown} {...directionProps(-1, 0)} className="h-11 rounded-full border border-black/20 bg-[#FAF8F5]/90 font-mono text-lg text-black">↓</button>
          <button type="button" aria-label={t.moveRight} {...directionProps(0, 1)} className="h-11 rounded-full border border-black/20 bg-[#FAF8F5]/90 font-mono text-lg text-black">→</button>
        </div>
        <span className="hidden rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-mono text-white sm:block">{t.moveHint}</span>
      </div>
      <div className="absolute inset-x-0 bottom-0 flex justify-center gap-2 p-3 sm:p-5">
        <button
          type="button"
          onClick={() => frameViewRef.current('overview')}
          className="inline-flex items-center min-h-11 gap-1.5 rounded-full border border-black/20 bg-[#FAF8F5]/90 px-3 sm:px-4 text-[11px] sm:text-xs font-mono text-black hover:bg-white"
        >
          <Grid2X2 className="w-3.5 h-3.5" />
          <span>{t.overview}</span>
        </button>
        <button
          type="button"
          onClick={() => frameViewRef.current('machine')}
          className="inline-flex items-center min-h-11 gap-1.5 rounded-full border border-black/20 bg-[#FAF8F5]/90 px-3 sm:px-4 text-[11px] sm:text-xs font-mono text-black hover:bg-white"
        >
          <Focus className="w-3.5 h-3.5" />
          <span>{t.machine}</span>
        </button>
        <button
          type="button"
          onClick={() => frameViewRef.current('first')}
          className="inline-flex items-center min-h-11 gap-1.5 rounded-full border border-black/20 bg-[#FAF8F5]/90 px-3 sm:px-4 text-[11px] sm:text-xs font-mono text-black hover:bg-white"
        >
          <Eye className="w-3.5 h-3.5" />
          <span>{t.firstPerson}</span>
        </button>
        <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-black/70 px-3 text-[11px] font-mono text-white">
          <Box className="w-3.5 h-3.5" />
          {t.hint}
        </span>
      </div>
    </div>
  );
};
