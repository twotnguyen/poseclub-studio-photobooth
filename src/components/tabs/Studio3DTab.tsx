import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Camera, Eye, User } from 'lucide-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Language, TRANSLATIONS } from '../../i18n/translations';

interface Studio3DTabProps {
  language: Language;
}

type ViewName = 'third' | 'first';

const THIRD_PERSON_DISTANCE = 5.5;
const THIRD_PERSON_CAMERA_HEIGHT = 3.9;
const THIRD_PERSON_TARGET_HEIGHT = 1.8;
const AVATAR_SCALE = (3.7 * 0.8) / 1.705; // 80% of the booth canopy height
const FIRST_PERSON_EYE_HEIGHT = 1.48 * AVATAR_SCALE;
const TOUCH_CONTROLS_QUERY = '(pointer: coarse), (max-height: 500px)';
const JOYSTICK_KNOB_RADIUS = 24;

export const Studio3DTab: React.FC<Studio3DTabProps> = ({ language }) => {
  const t = TRANSLATIONS[language].threeD;
  const containerRef = useRef<HTMLDivElement>(null);
  const frameViewRef = useRef<(view: ViewName) => void>(() => {});
  const captureRef = useRef<() => void>(() => {});
  const [view, setView] = useState<ViewName>('first');
  const [webglError, setWebglError] = useState(false);
  const inputRef = useRef({ forward: 0, right: 0 });
  const setDirection = (forward: number, right: number): void => {
    inputRef.current.forward = forward;
    inputRef.current.right = right;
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
  const joystickRef = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [touchControls, setTouchControls] = useState(() => window.matchMedia(TOUCH_CONTROLS_QUERY).matches);
  useEffect(() => {
    const query = window.matchMedia(TOUCH_CONTROLS_QUERY);
    const update = (): void => setTouchControls(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  const moveJoystick = (event: React.PointerEvent<HTMLDivElement>): void => {
    const rect = joystickRef.current?.getBoundingClientRect();
    if (!rect) return;
    const travel = rect.width / 2 - JOYSTICK_KNOB_RADIUS;
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    const scale = Math.min(1, travel / (Math.hypot(dx, dy) || 1));
    const x = dx * scale;
    const y = dy * scale;
    setKnob({ x, y });
    const magnitude = Math.hypot(x, y) / travel;
    setDirection(magnitude < 0.2 ? 0 : -y / travel, magnitude < 0.2 ? 0 : x / travel);
  };
  const releaseJoystick = (): void => {
    setKnob({ x: 0, y: 0 });
    setDirection(0, 0);
  };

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
      const behind = new THREE.Vector3(-Math.sin(avatar.rotation.y), 0, -Math.cos(avatar.rotation.y));
      controls.target.copy(avatar.position).setY(THIRD_PERSON_TARGET_HEIGHT);
      camera.position.copy(avatar.position).addScaledVector(behind, THIRD_PERSON_DISTANCE).setY(THIRD_PERSON_CAMERA_HEIGHT);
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
    const backWall = addBox(room, 8, 5.4, 0.12, pink, -2, 2.7, -5);
    backWall.castShadow = false;
    const leftWall = addBox(room, 0.12, 5.4, 16, pink, -6, 2.7, 1);
    leftWall.castShadow = false;
    const rightWall = addBox(room, 0.12, 5.4, 16, pink, 2, 2.7, 1);
    rightWall.castShadow = false;
    addBox(room, 8, 0.1, 16, mat('#e8a45d', { emissive: '#e8a45d', emissiveIntensity: 0.75, roughness: 1 }), -2, 5.42, 1).castShadow = false;
    addBox(room, 8, 0.18, 0.14, white, -2, 0.09, -4.93);
    addBox(room, 0.14, 0.18, 16, white, -5.93, 0.09, 1);
    addBox(room, 0.14, 0.18, 16, white, 1.93, 0.09, 1);
    // Walkable visitor avatar.
    const avatar = new THREE.Group();
    avatar.position.set(-4, 0, -2.8);
    avatar.rotation.y = 1.1;
    avatar.scale.setScalar(AVATAR_SCALE);
    room.add(avatar);
    const skin = mat('#f0c4a4', { roughness: 0.75 });
    const outfit = mat('#2a2729', { roughness: 0.85 });
    const hair = mat('#2a1d1a', { roughness: 0.55 });
    const cream = mat('#f6efe4', { roughness: 0.8 });
    const skirtPink = mat('#e8799c', { roughness: 0.8 });
    const bowPink = mat('#ff5f9a', { roughness: 0.5 });
    const goldTrim = mat('#d9b45c', { roughness: 0.3, metalness: 0.7 });
    const eyeDark = mat('#1d1514', { roughness: 0.3 });
    const part = (
      geometry: THREE.BufferGeometry,
      material: THREE.Material,
      x: number,
      y: number,
      z: number,
      parent: THREE.Object3D = avatar,
      scale?: [number, number, number]
    ): THREE.Mesh => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      if (scale) mesh.scale.set(...scale);
      mesh.castShadow = true;
      parent.add(mesh);
      return mesh;
    };
    const ball = (radius: number): THREE.SphereGeometry => new THREE.SphereGeometry(radius, 20, 14);
    // Head, face and ears.
    part(ball(0.14), skin, 0, 1.55, 0, avatar, [0.97, 1.07, 1]);
    for (const side of [-1, 1]) {
      part(ball(0.019), eyeDark, side * 0.052, 1.552, 0.123, avatar, [1, 1.35, 0.6]);
      part(ball(0.006), white, side * 0.045, 1.563, 0.133);
      part(new THREE.BoxGeometry(0.04, 0.007, 0.006), hair, side * 0.052, 1.593, 0.126).rotation.z = side * -0.12;
      part(ball(0.021), mat('#ff8fa8', { roughness: 1, transparent: true, opacity: 0.55 }), side * 0.08, 1.512, 0.1, avatar, [1, 0.7, 0.3]);
      part(ball(0.02), skin, side * 0.136, 1.545, 0, avatar, [0.5, 1, 0.9]);
    }
    part(ball(0.011), mat('#e6a98b', { roughness: 0.8 }), 0, 1.527, 0.138);
    const smile = part(new THREE.TorusGeometry(0.02, 0.0035, 6, 14, Math.PI), mat('#c4505e', { roughness: 0.5 }), 0, 1.508, 0.133);
    smile.rotation.z = Math.PI;
    // Hair: crown, fringe, long back and side locks, pink bow.
    part(new THREE.SphereGeometry(0.152, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.43), hair, 0, 1.553, -0.003, avatar, [0.97, 1.07, 1]);
    part(new THREE.SphereGeometry(0.153, 24, 10, Math.PI * 0.5 - 1.05, 2.1, Math.PI * 0.36, Math.PI * 0.1), hair, 0, 1.553, 0.002, avatar, [0.97, 1.07, 1]);
    part(ball(0.15), hair, 0, 1.42, -0.055, avatar, [1, 1.6, 0.82]);
    for (const side of [-1, 1]) part(ball(0.04), hair, side * 0.128, 1.44, 0.025, avatar, [0.8, 3.4, 1.4]);
    const bow = new THREE.Group();
    bow.position.set(0.085, 1.665, 0.03);
    bow.rotation.z = -0.5;
    avatar.add(bow);
    part(ball(0.022), bowPink, 0, 0, 0, bow);
    for (const wing of [-1, 1]) part(ball(0.03), bowPink, wing * 0.035, 0, 0, bow, [1.2, 0.8, 0.5]);
    // Neck, white collar, blazer, bow tie and buttons.
    part(new THREE.CylinderGeometry(0.04, 0.045, 0.09, 12), skin, 0, 1.4, 0);
    part(new THREE.CylinderGeometry(0.07, 0.09, 0.05, 16), cream, 0, 1.385, 0.005);
    part(new THREE.CylinderGeometry(0.135, 0.152, 0.46, 20), outfit, 0, 1.14, 0);
    part(new THREE.CylinderGeometry(0.157, 0.157, 0.02, 20), goldTrim, 0, 0.915, 0);
    for (const wing of [-1, 1]) part(new THREE.ConeGeometry(0.035, 0.06, 10), bowPink, wing * 0.034, 1.34, 0.145, avatar, [1, 1, 0.6]).rotation.z = wing * -Math.PI / 2;
    part(ball(0.016), bowPink, 0, 1.34, 0.15);
    for (const y of [1.22, 1.12, 1.02]) part(ball(0.011), goldTrim, 0, y, 0.147);
    // Pleated pink skirt.
    part(new THREE.CylinderGeometry(0.155, 0.215, 0.22, 24, 1, true), skirtPink, 0, 0.82, 0);
    part(new THREE.CylinderGeometry(0.155, 0.155, 0.02, 24), skirtPink, 0, 0.93, 0);
    const limbs: { arm: THREE.Group; leg: THREE.Group }[] = [];
    for (const side of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(side * 0.2, 1.34, 0);
      part(ball(0.056), outfit, 0, 0, 0, arm);
      part(new THREE.CylinderGeometry(0.05, 0.042, 0.34, 12), outfit, 0, -0.18, 0, arm);
      part(new THREE.CylinderGeometry(0.044, 0.044, 0.025, 12), cream, 0, -0.355, 0, arm);
      part(ball(0.04), skin, 0, -0.4, 0, arm);
      avatar.add(arm);
      const leg = new THREE.Group();
      leg.position.set(side * 0.085, 0.88, 0);
      part(new THREE.CylinderGeometry(0.055, 0.05, 0.32, 12), skin, 0, -0.16, 0, leg);
      part(new THREE.CylinderGeometry(0.05, 0.04, 0.48, 12), cream, 0, -0.56, 0, leg);
      part(new THREE.CylinderGeometry(0.052, 0.052, 0.025, 12), skirtPink, 0, -0.33, 0, leg);
      part(new THREE.BoxGeometry(0.1, 0.07, 0.17), white, 0, -0.835, 0.04, leg);
      part(ball(0.05), white, 0, -0.835, 0.115, leg, [1, 0.75, 1]);
      part(new THREE.BoxGeometry(0.11, 0.022, 0.25), mat('#d8d2c8'), 0, -0.869, 0.055, leg);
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
    mirror.position.set(-2.3, 3.22, -4.88);
    mirror.scale.setScalar(1.25); // top third rises above the booth (3.7)
    room.add(mirror);
    addBox(mirror, 3.5, 0.14, 0.12, gold, 0, 1.02, 0);
    addBox(mirror, 3.5, 0.14, 0.12, gold, 0, -1.02, 0);
    addBox(mirror, 0.14, 2.18, 0.12, gold, -1.68, 0, 0);
    addBox(mirror, 0.14, 2.18, 0.12, gold, 1.68, 0, 0);
    addPlane(mirror, 3.2, 1.86, mat('#ffffff', { map: mirrorTexture, metalness: 0.55, roughness: 0.18 }), 0, 0, 0.065);
    addPlane(mirror, 0.42, 0.55, mat('#fff8f0'), -1.0, -0.42, 0.07);
    addPlane(mirror, 0.5, 0.62, mat('#f3e7e2'), -0.45, -0.35, 0.072);

    // Narrow white shelf under the mirror holding standing fluffy spa headbands (full rings with ears / frog eyes / balls).
    addBox(room, 4.4, 0.04, 0.2, white, -2.3, 1.45, -4.84);
    const headbandColors = ['#f4a9b8', '#e8608f', '#9bb85a', '#c4e04a', '#f2e6d8', '#b9a3d6', '#e9c9a8', '#a9a9ad'];
    // C-shaped flat band: an annular sector open at the bottom, ends resting on the shelf.
    const bandShape = new THREE.Shape();
    bandShape.absarc(0, 0, 0.15, -0.2 * Math.PI, 1.2 * Math.PI, false);
    bandShape.absarc(0, 0, 0.12, 1.2 * Math.PI, -0.2 * Math.PI, true);
    const ringGeometry = new THREE.ExtrudeGeometry(bandShape, { depth: 0.06, bevelEnabled: false, curveSegments: 32 });
    ringGeometry.translate(0, 0, -0.03);
    const earGeometry = new THREE.SphereGeometry(0.05, 12, 10);
    const eyeGeometry = new THREE.SphereGeometry(0.045, 12, 10);
    const pupilGeometry = new THREE.SphereGeometry(0.02, 8, 8);
    const whiteFluff = mat('#ffffff', { roughness: 0.9 });
    const blackFluff = mat('#202024', { roughness: 0.6 });
    for (let i = 0; i < 14; i += 1) {
      const color = headbandColors[i % headbandColors.length];
      const fluff = mat(color, { roughness: 0.95 });
      const headband = new THREE.Group();
      headband.position.set(-4.3 + i * 0.31, 1.558, -4.82);
      headband.rotation.set(-0.12, ((i * 37) % 7 - 3) * 0.06, 0);
      room.add(headband);
      const ring = new THREE.Mesh(ringGeometry, fluff);
      ring.receiveShadow = true;
      ring.castShadow = true;
      headband.add(ring);
      const decoration = i % 4;
      if (decoration === 1) {
        for (const side of [-1, 1]) {
          const ear = new THREE.Mesh(earGeometry, fluff);
          ear.position.set(side * 0.075, 0.15, 0);
          headband.add(ear);
        }
      } else if (decoration === 2) {
        for (const side of [-1, 1]) {
          const eye = new THREE.Mesh(eyeGeometry, whiteFluff);
          eye.position.set(side * 0.06, 0.17, 0.01);
          headband.add(eye);
          const pupil = new THREE.Mesh(pupilGeometry, blackFluff);
          pupil.position.set(side * 0.06, 0.17, 0.05);
          headband.add(pupil);
        }
      } else if (decoration === 3) {
        for (const [x, y, c] of [[-0.05, 0.16, '#f7d96b'], [0.05, 0.17, '#f28a3c']] as const) {
          const ball = new THREE.Mesh(eyeGeometry, mat(c, { roughness: 0.8 }));
          ball.position.set(x, y, 0.01);
          headband.add(ball);
        }
      }
    }

    // Sheer mint curtain along the left wall.
    const curtainGeometry = new THREE.PlaneGeometry(5.4, 5.1, 32, 8);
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
    curtain.position.set(-5.82, 2.7, 0.4);
    curtain.rotation.y = Math.PI / 2;
    room.add(curtain);
    const sparklePositions = new Float32Array(90 * 3);
    for (let i = 0; i < 90; i += 1) {
      sparklePositions[i * 3] = (Math.random() - 0.5) * 5.2;
      sparklePositions[i * 3 + 1] = (Math.random() - 0.5) * 4.9;
      sparklePositions[i * 3 + 2] = 0.16;
    }
    const sparkleGeometry = new THREE.BufferGeometry();
    sparkleGeometry.setAttribute('position', new THREE.BufferAttribute(sparklePositions, 3));
    curtain.add(new THREE.Points(sparkleGeometry, new THREE.PointsMaterial({
      color: '#ffffff', size: 0.035, transparent: true, opacity: 0.85, depthWrite: false,
    })));
    addBox(room, 0.06, 0.06, 5.6, gold, -5.86, 5.3, 0.4);

    // Brass chandelier with glowing bulbs.
    const chandelier = new THREE.Group();
    chandelier.position.set(-2.7, 0.8, -2);
    room.add(chandelier);
    addBox(chandelier, 0.04, 1.5, 0.04, gold, 0, 3.87, 0);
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
    chandelierLight.position.set(-2.7, 3.85, -2);
    scene.add(chandelierLight);

    // Round velvet stool with a desk phone.
    const stool = new THREE.Group();
    stool.position.set(-5, 0, -3.6);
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
    // Vintage rotary desk phone.
    const rotary = new THREE.Group();
    rotary.position.set(-0.24, 0, 0.02);
    stool.add(rotary);
    const rotaryShell = mat('#1b1c23', { roughness: 0.42, metalness: 0.25 });
    const rotaryBase = addBox(rotary, 0.64, 0.08, 0.46, rotaryShell, 0, 1.1, 0);
    rotaryBase.castShadow = true;
    const rotaryHousing = addBox(rotary, 0.52, 0.18, 0.34, rotaryShell, 0, 1.23, -0.03);
    rotaryHousing.rotation.x = 0.45;
    rotaryHousing.castShadow = true;
    for (const x of [-0.24, 0.24]) addBox(rotary, 0.08, 0.04, 0.1, mat('#3a3733'), x, 1.05, 0.15);
    const cradle = new THREE.Group();
    cradle.position.set(0, 1.38, -0.08);
    rotary.add(cradle);
    for (const x of [-0.19, 0.19]) {
      const prong = addBox(cradle, 0.04, 0.12, 0.05, rotaryShell, x, 0, 0);
      prong.rotation.z = x < 0 ? 0.2 : -0.2;
    }
    const dial = new THREE.Group();
    dial.position.set(0, 1.29, 0.09);
    dial.rotation.x = 0.45;
    rotary.add(dial);
    const dialRing = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.018, 32), mat('#111218', { roughness: 0.35, metalness: 0.4 }));
    dial.add(dialRing);
    const dialFace = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.02, 32), mat('#ded8c8', { roughness: 0.7 }));
    dialFace.position.y = 0.01;
    dial.add(dialFace);
    for (let i = 0; i < 10; i += 1) {
      const angle = (i / 10) * Math.PI * 2;
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.008, 12), mat('#23252b'));
      hole.position.set(Math.cos(angle) * 0.11, 0.022, Math.sin(angle) * 0.11);
      dial.add(hole);
    }
    const dialLabel = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.008, 24), mat('#f3efe7'));
    dialLabel.position.y = 0.023;
    dial.add(dialLabel);
    const rotaryHandset = new THREE.Group();
    rotaryHandset.position.set(0, 1.48, -0.06);
    rotaryHandset.rotation.x = -0.06;
    rotary.add(rotaryHandset);
    const grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.42, 6, 12), rotaryShell);
    grip.rotation.z = Math.PI / 2;
    grip.castShadow = true;
    rotaryHandset.add(grip);
    for (const x of [-0.27, 0.27]) {
      const earpiece = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), rotaryShell);
      earpiece.scale.set(1, 0.85, 1.15);
      earpiece.position.x = x;
      earpiece.castShadow = true;
      rotaryHandset.add(earpiece);
    }
    const coilPoints: THREE.Vector3[] = [];
    for (let i = 0; i <= 48; i += 1) {
      const u = i / 48;
      coilPoints.push(new THREE.Vector3(
        -0.27 - u * 0.34,
        1.46 - u * 0.3 + Math.sin(u * Math.PI * 14) * 0.028,
        -0.06 - u * 0.22 + Math.cos(u * Math.PI * 14) * 0.028
      ));
    }
    rotary.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coilPoints), 128, 0.014, 6, false), rotaryShell));

    // Vintage cordless handset standing on its charging dock.
    const cordless = new THREE.Group();
    cordless.position.set(0.32, 0, 0);
    stool.add(cordless);
    const cordlessShell = mat('#23252b', { roughness: 0.5 });
    const dock = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.23, 0.06, 32), cordlessShell);
    dock.position.set(0, 1.1, 0.03);
    dock.scale.z = 1.25;
    dock.castShadow = true;
    cordless.add(dock);
    const dockRing = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.012, 8, 24), mat('#8d8d8d', { metalness: 0.6 }));
    dockRing.rotation.x = Math.PI / 2;
    dockRing.position.set(0, 1.135, 0.03);
    cordless.add(dockRing);
    const cordlessHandset = new THREE.Group();
    cordlessHandset.position.set(0, 1.33, -0.02);
    cordlessHandset.rotation.x = -0.12;
    cordless.add(cordlessHandset);
    addBox(cordlessHandset, 0.17, 0.36, 0.075, cordlessShell, 0, 0, 0);
    addBox(cordlessHandset, 0.02, 0.05, 0.02, cordlessShell, 0, 0.2, 0);
    addBox(cordlessHandset, 0.11, 0.07, 0.006, mat('#e8d9b8', { roughness: 0.6 }), 0, 0.11, 0.041);
    const speaker = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.006, 16), mat('#111318'));
    speaker.rotation.x = Math.PI / 2;
    speaker.position.set(0, 0.165, 0.042);
    cordlessHandset.add(speaker);
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col < 3; col += 1) {
        addBox(cordlessHandset, 0.025, 0.018, 0.006, mat('#b9b6ad', { roughness: 0.6 }), -0.045 + col * 0.045, 0.04 - row * 0.055, 0.041);
      }
    }

    // Tall gold metal shelving unit with marble boards: fluffy headbands, glasses and hair flowers.
    const shelf = new THREE.Group();
    shelf.position.set(1.55, 0, -3.65);
    room.add(shelf);
    shelf.rotation.y = -Math.PI / 2;
    const marble = mat('#f2eeea', { roughness: 0.35 });
    const shelfGold = mat('#e0b94a', { metalness: 0.35, roughness: 0.4, emissive: '#7a5a10', emissiveIntensity: 0.35 });
    // 0.7 x 0.7 square boards, 0.7 apart, top at the booth height (3.7).
    const boardYs = [0.2, 0.9, 1.6, 2.3, 3.0, 3.68];
    for (const x of [-0.33, 0.33]) {
      for (const z of [-0.33, 0.33]) addBox(shelf, 0.04, 3.7, 0.04, shelfGold, x, 1.85, z);
    }
    for (const y of boardYs) addBox(shelf, 0.7, 0.035, 0.7, marble, 0, y, 0);
    for (const y of boardYs.slice(0, 5)) {
      for (const x of [-0.33, 0.33]) addBox(shelf, 0.02, 0.02, 0.66, shelfGold, x, y + 0.35, 0);
      addBox(shelf, 0.66, 0.02, 0.02, shelfGold, 0, y + 0.35, -0.33);
    }
    for (let i = 0; i < 6; i += 1) addBox(shelf, 0.01, 0.01, 0.06, shelfGold, -0.25 + i * 0.1, 1.55, 0.25);
    const surface = (tier: number) => boardYs[tier] + 0.0175;
    // Tier 2: C-shaped headbands standing with ears, cat ears and a bow.
    for (const [x, z, color, deco] of [[-0.19, 0.1, '#f4a9b8', 'ears'], [0, -0.1, '#202024', 'cat'], [0.19, 0.1, '#f2e6d8', 'bow']] as const) {
      const headband = new THREE.Group();
      headband.position.set(x, surface(2) + 0.063, z);
      headband.scale.setScalar(0.8);
      headband.rotation.x = -0.12;
      shelf.add(headband);
      const band = new THREE.Mesh(ringGeometry, mat(color, { roughness: 0.9 }));
      band.scale.setScalar(0.9);
      headband.add(band);
      for (const side of [-1, 1]) {
        if (deco === 'ears') {
          const ear = new THREE.Mesh(earGeometry, mat(color, { roughness: 0.9 }));
          ear.position.set(side * 0.07, 0.135, 0);
          headband.add(ear);
        } else if (deco === 'cat') {
          const ear = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.07, 3), mat(color, { roughness: 0.7 }));
          ear.position.set(side * 0.07, 0.15, 0);
          ear.rotation.z = -side * 0.3;
          headband.add(ear);
        } else {
          const wing = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.06, 8), mat('#e8608f', { roughness: 0.8 }));
          wing.position.set(side * 0.04, 0.14, 0.01);
          wing.rotation.z = side * Math.PI / 2;
          headband.add(wing);
        }
      }
      if (deco === 'bow') {
        const knot = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), mat('#e8608f', { roughness: 0.8 }));
        knot.position.set(0, 0.14, 0.01);
        headband.add(knot);
      }
    }
    // Tier 1: sunglasses lying flat, round frames plus heart shades.
    const lensGeometry = new THREE.TorusGeometry(0.035, 0.006, 6, 16);
    const heartShape = new THREE.Shape();
    heartShape.moveTo(0, 0.02);
    heartShape.bezierCurveTo(0, 0.04, -0.03, 0.05, -0.04, 0.03);
    heartShape.bezierCurveTo(-0.05, 0, -0.02, -0.02, 0, -0.04);
    heartShape.bezierCurveTo(0.02, -0.02, 0.05, 0, 0.04, 0.03);
    heartShape.bezierCurveTo(0.03, 0.05, 0, 0.04, 0, 0.02);
    const heartGeometry = new THREE.ExtrudeGeometry(heartShape, { depth: 0.006, bevelEnabled: false });
    const glassesColors = ['#202024', '#e8608f', '#ffffff', '#202024', '#f4a9b8'];
    for (let i = 0; i < 5; i += 1) {
      const pair = new THREE.Group();
      pair.position.set(-0.2 + (i % 3) * 0.2, surface(1) + 0.006, -0.12 + Math.floor(i / 3) * 0.2);
      pair.rotation.set(-Math.PI / 2, 0, (i - 2) * 0.2);
      shelf.add(pair);
      const frameMaterial = mat(glassesColors[i], { roughness: 0.4 });
      for (const side of [-1, 1]) {
        const lens = new THREE.Mesh(i % 2 === 1 ? heartGeometry : lensGeometry, frameMaterial);
        lens.position.x = side * 0.045;
        pair.add(lens);
      }
      addBox(pair, 0.025, 0.008, 0.008, frameMaterial, 0, 0.01, 0);
    }
    // Tier 3: party cone hats, a beret and a straw hat.
    for (const [x, z, color] of [[-0.22, -0.1, '#f4a9b8'], [-0.1, 0.15, '#f7d96b'], [0.02, -0.18, '#b9e3d6']] as const) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 16), mat(color, { roughness: 0.6 }));
      cone.position.set(x, surface(3) + 0.08, z);
      shelf.add(cone);
      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), mat('#ffffff'));
      pom.position.set(x, surface(3) + 0.165, z);
      shelf.add(pom);
    }
    const beret = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 20), mat('#202024', { roughness: 0.9 }));
    beret.position.set(0.2, surface(3) + 0.015, 0.12);
    shelf.add(beret);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.01, 24), mat('#d9b26f', { roughness: 0.9 }));
    brim.position.set(0.17, surface(3) + 0.005, -0.18);
    shelf.add(brim);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.08, 20), mat('#d9b26f', { roughness: 0.9 }));
    crown.position.set(0.17, surface(3) + 0.05, -0.18);
    shelf.add(crown);
    // Tier 4: two plush toys and a pink feather boa.
    for (const [x, body, hasLongEars] of [[-0.18, '#a9764a', false], [0.12, '#f5f1ea', true]] as const) {
      const fur = mat(body, { roughness: 1 });
      const torso = new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 12), fur);
      torso.position.set(x, surface(4) + 0.07, -0.1);
      shelf.add(torso);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 12), fur);
      head.position.set(x, surface(4) + 0.17, -0.1);
      shelf.add(head);
      for (const side of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.SphereGeometry(hasLongEars ? 0.02 : 0.022, 10, 8), fur);
        ear.position.set(x + side * 0.035, surface(4) + (hasLongEars ? 0.26 : 0.21), -0.1);
        if (hasLongEars) ear.scale.y = 2.6;
        shelf.add(ear);
      }
    }
    for (let k = 0; k < 3; k += 1) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.028, 8, 20), mat('#e8408f', { roughness: 1 }));
      coil.rotation.x = Math.PI / 2;
      coil.position.set(0, surface(4) + 0.03 + k * 0.05, 0.2);
      shelf.add(coil);
    }
    // Hair flowers on the bottom board.
    for (const [x, z, color] of [
      [-0.24, 0.05, '#f3b6c9'], [-0.12, -0.12, '#f28a3c'], [0, 0.1, '#e8608f'], [0.12, -0.08, '#b9d4ee'], [0.24, 0.1, '#c0273b'], [-0.04, -0.2, '#f8df94'],
    ] as const) {
      const flower = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), mat(color, { roughness: 0.9 }));
      flower.scale.y = 0.45;
      flower.position.set(x, surface(0) + 0.02, z);
      shelf.add(flower);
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

    // Pink neon signs: glowing script wordmark drawn on a transparent canvas, one small on the right wall, one wall-sized on the front wall.
    const addNeonSign = (
      planeSize: number, fontScale: number,
      x: number, y: number, z: number, rotationY: number,
      lightPosition: THREE.Vector3, lightIntensity: number
    ) => {
      const draw = (ctx: CanvasRenderingContext2D, size: number) => {
        ctx.clearRect(0, 0, size, size);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const [blur, color] of [[70, '#ff2d8a'], [30, '#ff5fa8'], [0, '#fff0f7']] as const) {
          ctx.shadowColor = '#ff2d8a';
          ctx.shadowBlur = blur;
          ctx.fillStyle = color;
          ctx.font = `${size * 0.26 * fontScale}px "Alex Brush", "Pinyon Script", cursive`;
          ctx.fillText('Poseclub', size / 2, size * 0.46);
          ctx.font = `${size * 0.05 * fontScale}px sans-serif`;
          ctx.fillText('P H O T O B O O T H', size / 2, size * 0.66);
        }
      };
      const texture = makeTexture(draw, 1024);
      void document.fonts?.load('200px "Alex Brush"').then(() => {
        const context = (texture.image as HTMLCanvasElement).getContext('2d');
        if (context) {
          draw(context, 1024);
          texture.needsUpdate = true;
        }
      });
      addPlane(
        room, planeSize, planeSize,
        new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false }),
        x, y, z, 0, rotationY
      );
      const light = new THREE.PointLight('#ff4f9a', lightIntensity, 8, 2);
      light.position.copy(lightPosition);
      scene.add(light);
    };
    addNeonSign(2.2, 1, 1.93, 2.6, 3.4, -Math.PI / 2, new THREE.Vector3(1.5, 2.6, 3.4), 6);

    // Front wall (single-sided so the overview camera outside the room still sees in) carrying the wall-sized neon.
    addPlane(room, 8, 5.4, pink, -2, 2.7, 9, 0, Math.PI);
    addBox(room, 8, 0.18, 0.14, white, -2, 0.09, 8.93);
    addNeonSign(8, 1.1, -2, 2.7, 8.97, Math.PI, new THREE.Vector3(-2, 2.7, 8), 10);

    // The photobooth machine: the side profile of the real booth, extruded across its width.
    const machine = new THREE.Group();
    machine.position.set(1.49, 0, -1.5);
    machine.rotation.y = -Math.PI / 2;
    room.add(machine);
    const shell = mat('#f6f3ef', { roughness: 0.55, metalness: 0.12 });
    const trim = mat('#d9d4cc', { roughness: 0.6 });
    const dark = mat('#202329', { roughness: 0.5 });
    const ledMaterial = mat('#ffffff', { emissive: '#eaf4ff', emissiveIntensity: 1.8, roughness: 0.25 });
    const diffuserMaterial = mat('#ffffff', { emissive: '#eaf4ff', emissiveIntensity: 1.9, roughness: 0.25, side: THREE.DoubleSide });

    // Profile (z = depth, y = height): tall back, forward cabinet, sloped console, set-back mirror, slanted canopy.
    const boothWidth = 2.625;
    const profile = new THREE.Shape();
    profile.moveTo(-0.44, 0.13);
    profile.lineTo(-0.44, 3.7);
    profile.lineTo(0.36, 3.7);
    profile.lineTo(-0.14, 3.42);
    profile.lineTo(-0.14, 2.01);
    profile.lineTo(0.44, 1.47);
    profile.lineTo(0.44, 0.13);
    profile.closePath();
    const bodyGeometry = new THREE.ExtrudeGeometry(profile, { depth: boothWidth, bevelEnabled: false });
    bodyGeometry.rotateY(-Math.PI / 2);
    bodyGeometry.translate(boothWidth / 2, 0, 0);
    const body = new THREE.Mesh(bodyGeometry, shell);
    body.castShadow = true;
    body.receiveShadow = true;
    machine.add(body);

    // Mirror chamber: glass set back between the side walls, vertical LED bars, lens oval and bottom bar.
    addPlane(machine, 2.25, 1.27, mat('#aeb5ba', { metalness: 0.85, roughness: 0.14 }), 0, 2.725, -0.115);
    for (const x of [-0.87, 0.87]) addBox(machine, 0.05, 0.78, 0.012, ledMaterial, x, 2.76, -0.108);
    addBox(machine, 1.05, 0.05, 0.012, ledMaterial, 0, 2.2, -0.108);
    const lensRing = new THREE.Mesh(new THREE.ShapeGeometry(roundedRect(0.12, 0.4, 0.06)), trim);
    lensRing.position.set(0, 3.0, -0.107);
    machine.add(lensRing);
    const lensGlass = new THREE.Mesh(new THREE.ShapeGeometry(roundedRect(0.085, 0.36, 0.042)), mat('#14161a', { roughness: 0.3 }));
    lensGlass.position.set(0, 3.0, -0.106);
    machine.add(lensGlass);

    // Bright diffuser on the slanted canopy underside.
    addPlane(machine, 2.4, 0.55, diffuserMaterial, 0, 3.557, 0.1115, 1.0637);
    const canopyLight = new THREE.PointLight('#e9f5ff', 9, 4.5, 2);
    canopyLight.position.set(0, 3.25, 0.2);
    machine.add(canopyLight);

    // Sloped console: tablet in the middle, a pocket on each side, yellow card reader and two buttons.
    const consolePlate = new THREE.Group();
    consolePlate.position.set(0, 1.74, 0.15);
    consolePlate.rotation.x = 0.749;
    machine.add(consolePlate);
    const screenTexture = new THREE.TextureLoader().load('/images/photobooth.png');
    screenTexture.colorSpace = THREE.SRGBColorSpace;
    textures.push(screenTexture);
    addBox(consolePlate, 1.2, 0.03, 0.68, dark, 0, 0.015, 0);
    addBox(
      consolePlate, 1.1, 0.012, 0.62,
      new THREE.MeshBasicMaterial({ map: screenTexture, toneMapped: false }),
      0, 0.034, 0
    );
    for (const side of [-1, 1]) {
      const px = side * 0.9;
      addBox(consolePlate, 0.45, 0.01, 0.58, trim, px, 0.005, 0);
      for (const z of [-0.28, 0.28]) addBox(consolePlate, 0.45, 0.06, 0.02, shell, px, 0.03, z);
      for (const dx of [-0.21, 0.21]) addBox(consolePlate, 0.02, 0.06, 0.58, shell, px + dx, 0.03, 0);
    }
    addBox(consolePlate, 0.11, 0.1, 0.09, mat('#e8c93a', { roughness: 0.5 }), -0.9, 0.07, 0.02);
    for (const x of [1.0, 1.1]) {
      const button = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 16), dark);
      button.position.set(x, 0.006, -0.34);
      consolePlate.add(button);
    }

    // Lower cabinet front: door seam, glowing print slot, card reader and warning label.
    addBox(machine, 2.1, 0.01, 0.008, trim, 0, 1.3, 0.444);
    addBox(machine, 2.1, 0.01, 0.008, trim, 0, 0.28, 0.444);
    for (const x of [-1.05, 1.05]) addBox(machine, 0.01, 1.02, 0.008, trim, x, 0.79, 0.444);
    addBox(machine, 0.6, 0.17, 0.008, ledMaterial, -0.15, 0.62, 0.444);
    addBox(machine, 0.45, 0.09, 0.012, dark, -0.15, 0.62, 0.446);
    addBox(machine, 0.13, 0.17, 0.05, dark, -0.99, 1.28, 0.465);
    addBox(machine, 0.07, 0.04, 0.006, mat('#2f6fd6', { emissive: '#2f6fd6', emissiveIntensity: 0.6 }), -0.99, 1.32, 0.492);
    addBox(machine, 0.15, 0.1, 0.006, mat('#d33a2c'), -0.42, 1.24, 0.443);
    const printerLight = new THREE.PointLight('#dcefff', 2.5, 2.5, 2);
    printerLight.position.set(-0.15, 0.62, 0.9);
    machine.add(printerLight);
    for (const x of [-1.08, 1.08]) {
      for (const z of [-0.3, 0.3]) {
        const caster = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.12, 12), dark);
        caster.position.set(x, 0.06, z);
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
    frameView('first');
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
        if (avatar.position.z > -3.11 && avatar.position.z < 0.11) avatar.position.x = Math.min(avatar.position.x, 0.75);
        for (const [cx, cz, radius] of [[-5, -3.6, 0.85]]) {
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
        camera.position.add(followDelta);
        controls.target.add(followDelta);
        controls.update();
        camera.position.set(
          Math.max(-5.7, Math.min(1.7, camera.position.x)),
          Math.min(5.2, camera.position.y),
          Math.max(-4.7, Math.min(8.8, camera.position.z))
        );
      }
      avatar.visible = !firstPerson;
      lastAvatarPosition.copy(avatar.position);
      renderer.render(scene, camera);
    };
    captureRef.current = () => {
      renderer.render(scene, camera);
      renderer.domElement.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.download = `poseclub-studio-${Date.now()}.png`;
        link.href = url;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }, 'image/png');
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
      captureRef.current = () => {};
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

      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-end p-3 sm:p-5">
        <Link
          to="/studio"
          className="pointer-events-auto inline-flex items-center min-h-11 gap-1.5 rounded-full bg-[#FAF8F5]/90 px-3 sm:px-4 text-xs font-mono text-black shadow-sm hover:bg-white"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{t.back}</span>
        </Link>
      </div>

      {touchControls ? (
        <div
          ref={joystickRef}
          role="group"
          aria-label={t.joystick}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            moveJoystick(event);
          }}
          onPointerMove={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) moveJoystick(event);
          }}
          onPointerUp={releaseJoystick}
          onPointerCancel={releaseJoystick}
          className="absolute bottom-3 left-3 h-28 w-28 touch-none rounded-full border border-black/20 bg-[#FAF8F5]/60 backdrop-blur-sm sm:bottom-5 sm:left-5"
        >
          <span
            className="pointer-events-none absolute left-1/2 top-1/2 -ml-6 -mt-6 h-12 w-12 rounded-full border border-black/20 bg-[#FAF8F5] shadow-md"
            style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
          />
        </div>
      ) : (
        <div className="absolute bottom-3 left-3 flex flex-col items-center gap-1 sm:bottom-20 sm:left-5 sm:gap-2 xl:bottom-5">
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
      )}
      <button
        type="button"
        onClick={() => captureRef.current()}
        aria-label={t.screenshot}
        title={t.screenshot}
        className="absolute bottom-3 right-3 flex h-11 w-11 items-center justify-center rounded-full border border-black/20 bg-[#FAF8F5]/90 text-black hover:bg-white sm:bottom-5 sm:right-5"
      >
        <Camera className="h-4 w-4" />
      </button>
      <div className="pointer-events-none absolute bottom-0 left-[150px] right-14 flex justify-center pb-3 sm:inset-x-0 sm:items-center sm:p-5">
        <button
          type="button"
          onClick={() => {
            const next = view === 'first' ? 'third' : 'first';
            setView(next);
            frameViewRef.current(next);
          }}
          className="pointer-events-auto inline-flex items-center min-h-11 gap-1.5 whitespace-nowrap rounded-full border border-black/20 bg-[#FAF8F5]/90 px-2.5 sm:px-4 text-[11px] sm:text-xs font-mono text-black hover:bg-white"
        >
          {view === 'first' ? <User className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          <span>{view === 'first' ? t.thirdPerson : t.firstPerson}</span>
        </button>
      </div>
    </div>
  );
};
