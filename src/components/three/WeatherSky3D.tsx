import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { SceneOverride } from '../../types/weather';

interface WeatherSky3DProps {
  sceneType: Exclude<SceneOverride, 'auto'>;
  cloudCover: number; // 0-100
  windSpeedKmh: number;
  temperature: number;
}

interface SkyPalette {
  zenith: THREE.Color;
  mid: THREE.Color;
  horizon: THREE.Color;
  sunColor: THREE.Color;
  sunPos: THREE.Vector3;
  sunIntensity: number;
  cloudTint: THREE.Color;
  cloudOpacity: number;
  starOpacity: number;
  fogDensity: number;
}

function getSkyPalette(scene: Exclude<SceneOverride, 'auto'>): SkyPalette {
  switch (scene) {
    case 'clear-day':
      return {
        zenith: new THREE.Color('#041530'),
        mid: new THREE.Color('#0c386e'),
        horizon: new THREE.Color('#2872a8'),
        sunColor: new THREE.Color('#fff1c9'),
        sunPos: new THREE.Vector3(0.45, 0.34, -0.82).normalize(),
        sunIntensity: 1.0,
        cloudTint: new THREE.Color('#dbeafe'),
        cloudOpacity: 0.24,
        starOpacity: 0.0,
        fogDensity: 0.008,
      };
    case 'golden-hour':
      return {
        zenith: new THREE.Color('#0c1433'),
        mid: new THREE.Color('#3b2c54'),
        horizon: new THREE.Color('#d97236'),
        sunColor: new THREE.Color('#ffbe6b'),
        sunPos: new THREE.Vector3(0.32, 0.11, -0.94).normalize(),
        sunIntensity: 1.25,
        cloudTint: new THREE.Color('#fed7aa'),
        cloudOpacity: 0.38,
        starOpacity: 0.22,
        fogDensity: 0.012,
      };
    case 'cloudy':
      return {
        zenith: new THREE.Color('#0a111f'),
        mid: new THREE.Color('#1a2840'),
        horizon: new THREE.Color('#394c66'),
        sunColor: new THREE.Color('#cbd5e1'),
        sunPos: new THREE.Vector3(0.38, 0.28, -0.88).normalize(),
        sunIntensity: 0.32,
        cloudTint: new THREE.Color('#94a3b8'),
        cloudOpacity: 0.56,
        starOpacity: 0.0,
        fogDensity: 0.016,
      };
    case 'rain':
      return {
        zenith: new THREE.Color('#050b16'),
        mid: new THREE.Color('#0e1e36'),
        horizon: new THREE.Color('#1f3754'),
        sunColor: new THREE.Color('#7dd3fc'),
        sunPos: new THREE.Vector3(0.25, 0.25, -0.93).normalize(),
        sunIntensity: 0.16,
        cloudTint: new THREE.Color('#64748b'),
        cloudOpacity: 0.64,
        starOpacity: 0.0,
        fogDensity: 0.022,
      };
    case 'thunderstorm':
      return {
        zenith: new THREE.Color('#03060f'),
        mid: new THREE.Color('#0d1629'),
        horizon: new THREE.Color('#1c2a42'),
        sunColor: new THREE.Color('#93c5fd'),
        sunPos: new THREE.Vector3(0.0, 0.35, -0.94).normalize(),
        sunIntensity: 0.12,
        cloudTint: new THREE.Color('#475569'),
        cloudOpacity: 0.72,
        starOpacity: 0.0,
        fogDensity: 0.025,
      };
    case 'snow':
      return {
        zenith: new THREE.Color('#0b1628'),
        mid: new THREE.Color('#1e334f'),
        horizon: new THREE.Color('#5a7a99'),
        sunColor: new THREE.Color('#e0f2fe'),
        sunPos: new THREE.Vector3(0.35, 0.24, -0.9).normalize(),
        sunIntensity: 0.38,
        cloudTint: new THREE.Color('#cbd5e1'),
        cloudOpacity: 0.52,
        starOpacity: 0.05,
        fogDensity: 0.02,
      };
    case 'fog':
      return {
        zenith: new THREE.Color('#0d1522'),
        mid: new THREE.Color('#253345'),
        horizon: new THREE.Color('#64748b'),
        sunColor: new THREE.Color('#e2e8f0'),
        sunPos: new THREE.Vector3(0.2, 0.2, -0.95).normalize(),
        sunIntensity: 0.25,
        cloudTint: new THREE.Color('#cbd5e1'),
        cloudOpacity: 0.68,
        starOpacity: 0.0,
        fogDensity: 0.036,
      };
    case 'clear-night':
    default:
      return {
        zenith: new THREE.Color('#02050d'),
        mid: new THREE.Color('#071124'),
        horizon: new THREE.Color('#122645'),
        sunColor: new THREE.Color('#dbeafe'),
        sunPos: new THREE.Vector3(0.42, 0.36, -0.83).normalize(),
        sunIntensity: 0.45,
        cloudTint: new THREE.Color('#475569'),
        cloudOpacity: 0.18,
        starOpacity: 1.0,
        fogDensity: 0.008,
      };
  }
}

function createSoftCloudTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const puffs = [
    { x: 128, y: 128, r: 92, a: 0.48 },
    { x: 90, y: 138, r: 68, a: 0.36 },
    { x: 168, y: 136, r: 72, a: 0.36 },
    { x: 118, y: 102, r: 64, a: 0.34 },
    { x: 148, y: 112, r: 58, a: 0.3 },
  ];

  for (const p of puffs) {
    const grad = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, p.r);
    grad.addColorStop(0, `rgba(255,255,255,${p.a})`);
    grad.addColorStop(0.45, `rgba(235,245,255,${p.a * 0.55})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createSnowflakeTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 28);
  grad.addColorStop(0, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.4, 'rgba(224,242,254,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export const WeatherSky3D: React.FC<WeatherSky3DProps> = ({
  sceneType,
  cloudCover,
  windSpeedKmh,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({ sceneType, cloudCover, windSpeedKmh });

  useEffect(() => {
    stateRef.current = { sceneType, cloudCover, windSpeedKmh };
  }, [sceneType, cloudCover, windSpeedKmh]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      55,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      400
    );
    camera.position.set(0, 1.5, 16);

    // 1. Procedural Rayleigh/Mie Atmospheric Sky Dome Shader
    const initialPal = getSkyPalette(stateRef.current.sceneType);
    const skyUniforms = {
      uZenith: { value: initialPal.zenith.clone() },
      uMid: { value: initialPal.mid.clone() },
      uHorizon: { value: initialPal.horizon.clone() },
      uSunColor: { value: initialPal.sunColor.clone() },
      uSunDir: { value: initialPal.sunPos.clone() },
      uSunIntensity: { value: initialPal.sunIntensity },
      uLightning: { value: 0.0 },
      uTime: { value: 0.0 },
    };

    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: skyUniforms,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uZenith;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform float uSunIntensity;
        uniform float uLightning;
        uniform float uTime;
        varying vec3 vWorldPos;

        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
          float horizonBand = pow(1.0 - abs(dir.y), 3.2);

          vec3 col = mix(uHorizon, uMid, smoothstep(0.42, 0.68, h));
          col = mix(col, uZenith, smoothstep(0.62, 0.96, h));
          col += uHorizon * horizonBand * 0.25;

          // Subtle aurora / atmospheric wave shimmer near zenith
          float wave = sin(dir.x * 3.5 + uTime * 0.18) * cos(dir.z * 2.8 - uTime * 0.14);
          col += vec3(0.02, 0.06, 0.11) * max(0.0, wave) * smoothstep(0.15, 0.7, dir.y);

          // Sun / Moon scattering disk + subtle Mie aureole
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          float mieHalo = pow(sunDot, 12.0) * 0.28 * uSunIntensity;
          float sunCore = smoothstep(0.9982, 0.9997, sunDot) * 0.85 * uSunIntensity;
          col += uSunColor * (mieHalo + sunCore);

          // Lightning sky illumination
          col += vec3(0.55, 0.72, 1.0) * uLightning * (0.45 + 0.55 * max(0.0, dir.y));

          // Fade lower hemisphere cleanly into abyssal obsidian so content stays crisp
          float lowerFade = smoothstep(-0.28, 0.05, dir.y);
          col = mix(vec3(0.018, 0.031, 0.062), col, lowerFade);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(180, 48, 32), skyMat);
    scene.add(skyDome);

    // 2. Twinkling Starfield (visible at night & twilight)
    const starCount = 900;
    const starPos = new Float32Array(starCount * 3);
    const starSizes = new Float32Array(starCount);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 0.85 + 0.15);
      const r = 130;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      starSizes[i] = 0.6 + Math.random() * 1.8;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xe2f0ff,
      size: 0.72,
      transparent: true,
      opacity: initialPal.starOpacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    // 3. Volumetric 3D Layered Clouds
    const cloudTex = createSoftCloudTexture();
    const cloudGroup = new THREE.Group();
    const cloudCount = 44;
    const clouds: { sprite: THREE.Sprite; baseX: number; speed: number; baseOpacity: number }[] = [];
    for (let i = 0; i < cloudCount; i++) {
      const mat = new THREE.SpriteMaterial({
        map: cloudTex,
        color: initialPal.cloudTint.clone(),
        transparent: true,
        opacity: 0.25,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      const x = (Math.random() - 0.5) * 95;
      const y = 3.5 + Math.random() * 18;
      const z = -12 - Math.random() * 58;
      const scale = 14 + Math.random() * 24;
      sprite.position.set(x, y, z);
      sprite.scale.set(scale * 1.75, scale * 0.72, 1);
      cloudGroup.add(sprite);
      clouds.push({
        sprite,
        baseX: x,
        speed: 0.35 + Math.random() * 0.8,
        baseOpacity: 0.45 + Math.random() * 0.55,
      });
    }
    scene.add(cloudGroup);

    // 4. 3D Rain Streaks (LineSegments)
    const rainCount = 1100;
    const rainPositions = new Float32Array(rainCount * 6);
    const rainMeta: { x: number; y: number; z: number; speed: number; len: number }[] = [];
    for (let i = 0; i < rainCount; i++) {
      const x = (Math.random() - 0.5) * 52;
      const y = (Math.random() - 0.3) * 34;
      const z = -22 + Math.random() * 34;
      const speed = 22 + Math.random() * 14;
      const len = 0.7 + Math.random() * 0.9;
      rainMeta.push({ x, y, z, speed, len });
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
    const rainMat = new THREE.LineBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const rainLines = new THREE.LineSegments(rainGeo, rainMat);
    scene.add(rainLines);

    // 5. 3D Snowfall Particles
    const snowTex = createSnowflakeTexture();
    const snowCount = 950;
    const snowPos = new Float32Array(snowCount * 3);
    const snowVel: { vy: number; phase: number; amp: number }[] = [];
    for (let i = 0; i < snowCount; i++) {
      snowPos[i * 3] = (Math.random() - 0.5) * 54;
      snowPos[i * 3 + 1] = (Math.random() - 0.3) * 32;
      snowPos[i * 3 + 2] = -24 + Math.random() * 36;
      snowVel.push({
        vy: 1.6 + Math.random() * 2.2,
        phase: Math.random() * Math.PI * 2,
        amp: 0.5 + Math.random() * 1.4,
      });
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
    const snowMat = new THREE.PointsMaterial({
      map: snowTex,
      color: 0xe0f2fe,
      size: 0.42,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const snowPoints = new THREE.Points(snowGeo, snowMat);
    scene.add(snowPoints);

    // 6. 3D Lightning Bolt Line
    const boltSegments = 14;
    const boltPos = new Float32Array(boltSegments * 3);
    const boltGeo = new THREE.BufferGeometry();
    boltGeo.setAttribute('position', new THREE.BufferAttribute(boltPos, 3));
    const boltMat = new THREE.LineBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
    });
    const boltLine = new THREE.Line(boltGeo, boltMat);
    scene.add(boltLine);

    const regenerateBolt = () => {
      const startX = (Math.random() - 0.5) * 34;
      const startZ = -22 - Math.random() * 24;
      let cx = startX;
      let cy = 22;
      const attr = boltGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < boltSegments; i++) {
        attr.setXYZ(i, cx, cy, startZ + (Math.random() - 0.5) * 1.2);
        cx += (Math.random() - 0.5) * 2.8;
        cy -= 2.1 + Math.random() * 0.7;
      }
      attr.needsUpdate = true;
    };

    // Subtle atmospheric horizon grid / telemetry ring for observatory feel
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const onPointerMove = (e: PointerEvent) => {
      pointer.tx = (e.clientX / window.innerWidth - 0.5) * 2;
      pointer.ty = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let isDeepScrolled = false;
    const onScrollPassive = () => {
      isDeepScrolled = window.scrollY > window.innerHeight * 0.85;
    };
    window.addEventListener('scroll', onScrollPassive, { passive: true });
    onScrollPassive();

    let rafId = 0;
    let lastTime = performance.now();
    let lastRenderTime = 0;
    let lightningTimer = 2.5;
    let lightningFlash = 0;

    const animate = (now: number) => {
      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(animate);
      }
      if (document.hidden) {
        lastTime = now;
        return;
      }
      // Adaptive GPU power saving: throttle background sky to ~20fps once scrolled deep past Hero
      const minIntervalMs = isDeepScrolled ? 50 : 0;
      if (minIntervalMs > 0 && now - lastRenderTime < minIntervalMs) {
        return;
      }
      lastRenderTime = now;
      const dt = Math.min(0.06, (now - lastTime) / 1000);
      lastTime = now;
      const elapsed = now * 0.001;

      const { sceneType: activeScene, cloudCover: cc, windSpeedKmh: wind } = stateRef.current;
      const targetPal = getSkyPalette(activeScene);

      // Smoothly interpolate atmospheric colors
      const lerpRate = Math.min(1, dt * 2.2);
      skyUniforms.uZenith.value.lerp(targetPal.zenith, lerpRate);
      skyUniforms.uMid.value.lerp(targetPal.mid, lerpRate);
      skyUniforms.uHorizon.value.lerp(targetPal.horizon, lerpRate);
      skyUniforms.uSunColor.value.lerp(targetPal.sunColor, lerpRate);
      skyUniforms.uSunDir.value.lerp(targetPal.sunPos, lerpRate);
      skyUniforms.uSunIntensity.value += (targetPal.sunIntensity - skyUniforms.uSunIntensity.value) * lerpRate;
      skyUniforms.uTime.value = elapsed;

      // Stars
      starMat.opacity += (targetPal.starOpacity - starMat.opacity) * lerpRate;
      stars.rotation.y = elapsed * 0.006;

      // Clouds
      const effectiveCloudFactor =
        activeScene === 'clear-day' || activeScene === 'clear-night'
          ? Math.max(0.18, cc / 140)
          : Math.max(0.55, cc / 100);
      const windFactor = 0.4 + Math.min(wind, 80) * 0.045;
      for (const c of clouds) {
        c.sprite.position.x += c.speed * windFactor * dt;
        if (c.sprite.position.x > 52) c.sprite.position.x = -52;
        const m = c.sprite.material as THREE.SpriteMaterial;
        m.color.lerp(targetPal.cloudTint, lerpRate);
        const targetOp = targetPal.cloudOpacity * effectiveCloudFactor * c.baseOpacity;
        m.opacity += (targetOp - m.opacity) * lerpRate;
      }

      // Rain
      const isRaining = activeScene === 'rain' || activeScene === 'thunderstorm';
      const targetRainOp = activeScene === 'thunderstorm' ? 0.52 : activeScene === 'rain' ? 0.36 : 0;
      rainMat.opacity += (targetRainOp - rainMat.opacity) * Math.min(1, dt * 3.5);
      if (rainMat.opacity > 0.01) {
        const tilt = Math.min(0.45, wind * 0.012);
        const posAttr = rainGeo.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < rainCount; i++) {
          const r = rainMeta[i];
          r.y -= r.speed * dt;
          r.x += r.speed * tilt * dt;
          if (r.y < -12) {
            r.y = 22 + Math.random() * 6;
            r.x = (Math.random() - 0.5) * 56;
          }
          const idx = i * 6;
          rainPositions[idx] = r.x;
          rainPositions[idx + 1] = r.y;
          rainPositions[idx + 2] = r.z;
          rainPositions[idx + 3] = r.x - r.len * tilt;
          rainPositions[idx + 4] = r.y + r.len;
          rainPositions[idx + 5] = r.z;
        }
        posAttr.needsUpdate = true;
      }

      // Snow
      const isSnowing = activeScene === 'snow';
      const targetSnowOp = isSnowing ? 0.85 : 0;
      snowMat.opacity += (targetSnowOp - snowMat.opacity) * Math.min(1, dt * 3);
      if (snowMat.opacity > 0.01) {
        const posAttr = snowGeo.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < snowCount; i++) {
          const v = snowVel[i];
          let sx = snowPos[i * 3];
          let sy = snowPos[i * 3 + 1];
          sy -= v.vy * dt;
          sx += (Math.sin(elapsed * 1.4 + v.phase) * v.amp + wind * 0.04) * dt;
          if (sy < -12) {
            sy = 20 + Math.random() * 5;
            sx = (Math.random() - 0.5) * 54;
          }
          if (sx > 28) sx = -28;
          if (sx < -28) sx = 28;
          snowPos[i * 3] = sx;
          snowPos[i * 3 + 1] = sy;
        }
        posAttr.needsUpdate = true;
      }

      // Thunderstorm Lightning
      if (activeScene === 'thunderstorm') {
        lightningTimer -= dt;
        if (lightningTimer <= 0) {
          lightningFlash = 1.0;
          regenerateBolt();
          lightningTimer = 2.4 + Math.random() * 4.2;
        }
      }
      lightningFlash = Math.max(0, lightningFlash - dt * 4.5);
      skyUniforms.uLightning.value = lightningFlash;
      boltMat.opacity = lightningFlash > 0.15 ? lightningFlash : 0;

      // Pointer parallax on camera
      pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 3);
      pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 3);
      camera.position.x = pointer.x * 1.45;
      camera.position.y = 1.5 - pointer.y * 0.85;
      camera.lookAt(0, 2.2, -16);

      if (!isRaining && !isSnowing) {
        // gentle breathing drift
        camera.position.y += Math.sin(elapsed * 0.45) * 0.12;
      }

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScrollPassive);
      skyGeoDispose(skyDome, starGeo, rainGeo, snowGeo, boltGeo);
      starMat.dispose();
      rainMat.dispose();
      snowMat.dispose();
      boltMat.dispose();
      clouds.forEach((c) => (c.sprite.material as THREE.Material).dispose());
      cloudTex.dispose();
      snowTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className="fixed inset-0 z-0 pointer-events-none"
      aria-hidden="true"
    />
  );
};

function skyGeoDispose(
  skyDome: THREE.Mesh,
  starGeo: THREE.BufferGeometry,
  rainGeo: THREE.BufferGeometry,
  snowGeo: THREE.BufferGeometry,
  boltGeo: THREE.BufferGeometry
) {
  skyDome.geometry.dispose();
  (skyDome.material as THREE.Material).dispose();
  starGeo.dispose();
  rainGeo.dispose();
  snowGeo.dispose();
  boltGeo.dispose();
}
