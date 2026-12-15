import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { PressureLevelPoint } from '../../types/weather';
import { formatCoordinatePair } from '../../utils/weatherMeta';

interface AtmosphericGlobe3DProps {
  latitude: number;
  longitude: number;
  locationName: string;
  pressureProfile?: PressureLevelPoint[];
  onPickCoordinate: (lat: number, lon: number) => void;
}

function latLonToVec3(lat: number, lon: number, radius: number): THREE.Vector3 {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((lon + 180) * Math.PI) / 180;
  const x = -radius * Math.sin(phi) * Math.cos(theta);
  const y = radius * Math.cos(phi);
  const z = radius * Math.sin(phi) * Math.sin(theta);
  return new THREE.Vector3(x, y, z);
}

function vec3ToLatLon(v: THREE.Vector3): { lat: number; lon: number } {
  const n = v.clone().normalize();
  const lat = 90 - (Math.acos(THREE.MathUtils.clamp(n.y, -1, 1)) * 180) / Math.PI;
  const theta = Math.atan2(n.z, -n.x);
  let lon = (theta * 180) / Math.PI - 180;
  if (lon < -180) lon += 360;
  if (lon > 180) lon -= 360;
  return { lat: Number(lat.toFixed(4)), lon: Number(lon.toFixed(4)) };
}

/**
 * Generates an accurate procedural Earth map texture (continents, ocean bathymetry,
 * lat/lon graticule, and subtle city light glow points) on an offscreen canvas so it
 * renders at 60fps with zero external CORS failure risk.
 */
function createProceduralEarthTextures(): {
  dayMap: THREE.CanvasTexture;
  nightMap: THREE.CanvasTexture;
} {
  const w = 1024;
  const h = 512;

  const dayCanvas = document.createElement('canvas');
  dayCanvas.width = w;
  dayCanvas.height = h;
  const dctx = dayCanvas.getContext('2d')!;

  const nightCanvas = document.createElement('canvas');
  nightCanvas.width = w;
  nightCanvas.height = h;
  const nctx = nightCanvas.getContext('2d')!;

  // Deep ocean bathymetry gradient (vivid sunlit marine blue)
  const oceanGrad = dctx.createLinearGradient(0, 0, 0, h);
  oceanGrad.addColorStop(0, '#17406b');
  oceanGrad.addColorStop(0.2, '#0e325c');
  oceanGrad.addColorStop(0.5, '#123e70');
  oceanGrad.addColorStop(0.8, '#0e325c');
  oceanGrad.addColorStop(1, '#194573');
  dctx.fillStyle = oceanGrad;
  dctx.fillRect(0, 0, w, h);

  nctx.fillStyle = '#050c1b';
  nctx.fillRect(0, 0, w, h);

  const toXY = (lat: number, lon: number): [number, number] => [
    ((lon + 180) / 360) * w,
    ((90 - lat) / 180) * h,
  ];

  // Simplified accurate continental polygons [lat, lon][]
  const continents: [number, number][][] = [
    // Eurasia
    [
      [70, 28], [68, 60], [73, 105], [70, 145], [66, 172], [58, 162], [52, 141],
      [40, 129], [35, 121], [22, 114], [10, 106], [1, 103], [8, 98], [21, 90],
      [8, 77], [24, 67], [26, 56], [13, 44], [30, 34], [37, 27], [41, 29],
      [44, 14], [36, -6], [43, -9], [48, -4], [54, 8], [60, 5], [70, 20],
    ],
    // Japan
    [[44, 145], [41, 141], [35, 140], [31, 130], [34, 131], [39, 140]],
    // UK
    [[58, -5], [58, -2], [51, 1], [50, -5], [54, -4]],
    // Indonesia / Maritime Continent
    [[5, 95], [-6, 106], [-8, 116], [-6, 115], [1, 104]],
    [[6, 116], [1, 118], [-3, 115], [1, 109]],
    [[-1, 131], [-9, 147], [-6, 147], [-2, 138]],
    // Africa
    [
      [35, -6], [37, 10], [32, 24], [31, 32], [12, 44], [11, 51], [-1, 41],
      [-15, 40], [-26, 33], [-34, 20], [-29, 16], [-17, 12], [-5, 12], [5, 9],
      [5, -8], [15, -17], [28, -13],
    ],
    // Madagascar
    [[-12, 49], [-25, 47], [-25, 44], [-15, 46]],
    // North America
    [
      [70, -162], [71, -125], [68, -95], [60, -64], [47, -53], [41, -70],
      [30, -81], [25, -81], [29, -90], [21, -97], [15, -88], [8, -78],
      [15, -93], [23, -106], [32, -117], [48, -125], [60, -148], [64, -166],
    ],
    // Greenland
    [[82, -32], [76, -18], [60, -44], [68, -54], [78, -68]],
    // South America
    [
      [11, -74], [10, -62], [0, -50], [-6, -35], [-23, -43], [-35, -54],
      [-54, -68], [-52, -75], [-38, -73], [-18, -71], [-5, -81], [5, -77],
    ],
    // Australia
    [
      [-12, 131], [-12, 142], [-25, 153], [-38, 149], [-35, 136], [-34, 115],
      [-22, 114], [-15, 124],
    ],
    // New Zealand
    [[-35, 173], [-41, 176], [-46, 167], [-41, 172]],
    // Antarctica strip
    [[-72, -180], [-68, -60], [-70, 0], [-67, 70], [-71, 150], [-74, 180], [-89, 180], [-89, -180]],
  ];

  const drawLand = (ctx: CanvasRenderingContext2D, fill: string, stroke: string) => {
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.4;
    for (const poly of continents) {
      ctx.beginPath();
      poly.forEach(([lat, lon], idx) => {
        const [x, y] = toXY(lat, lon);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  };

  drawLand(dctx, '#265c87', 'rgba(125, 211, 252, 0.78)');
  drawLand(nctx, '#0d1b33', 'rgba(56, 189, 248, 0.32)');

  // Crisp meteorological lat/lon graticule
  const drawGrid = (ctx: CanvasRenderingContext2D, alpha: number) => {
    ctx.strokeStyle = `rgba(125, 211, 252, ${alpha})`;
    ctx.lineWidth = 0.7;
    for (let lat = -60; lat <= 60; lat += 30) {
      const y = ((90 - lat) / 180) * h;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    for (let lon = -150; lon <= 180; lon += 30) {
      const x = ((lon + 180) / 360) * w;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    // Equator highlight
    ctx.strokeStyle = `rgba(56, 189, 248, ${alpha * 2.1})`;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();
  };
  drawGrid(dctx, 0.14);
  drawGrid(nctx, 0.08);

  // Night city light clusters
  const hubs: [number, number][] = [
    [39.9, 116.4], [31.2, 121.5], [22.3, 114.2], [35.7, 139.7], [37.5, 127.0],
    [1.3, 103.8], [19.1, 72.9], [28.6, 77.2], [51.5, -0.1], [48.9, 2.35],
    [52.5, 13.4], [55.7, 37.6], [40.7, -74.0], [34.0, -118.2], [41.9, -87.6],
    [-23.5, -46.6], [-33.9, 151.2], [30.0, 31.2], [25.2, 55.3], [47.4, 8.5],
  ];
  for (const [lat, lon] of hubs) {
    const [x, y] = toXY(lat, lon);
    const g = nctx.createRadialGradient(x, y, 0.5, x, y, 9);
    g.addColorStop(0, 'rgba(254, 215, 130, 0.95)');
    g.addColorStop(0.4, 'rgba(251, 146, 60, 0.35)');
    g.addColorStop(1, 'rgba(251, 146, 60, 0)');
    nctx.fillStyle = g;
    nctx.beginPath();
    nctx.arc(x, y, 9, 0, Math.PI * 2);
    nctx.fill();
  }

  const dayMap = new THREE.CanvasTexture(dayCanvas);
  dayMap.colorSpace = THREE.SRGBColorSpace;
  const nightMap = new THREE.CanvasTexture(nightCanvas);
  nightMap.colorSpace = THREE.SRGBColorSpace;
  return { dayMap, nightMap };
}

/** Computes real-time solar subpoint unit vector matching SphereGeometry lat/lon space */
function getLiveSunDirection(): THREE.Vector3 {
  const now = new Date();
  const start = Date.UTC(now.getUTCFullYear(), 0, 0);
  const dayOfYear = Math.floor((now.getTime() - start) / 86400000);
  const declinationDeg = -23.44 * Math.cos(((2 * Math.PI) / 365) * (dayOfYear + 10));
  const utcHours = now.getUTCHours() + now.getUTCMinutes() / 60;
  // At 03:30 UTC (11:30 CST), subsolar longitude is ~+127.5°E (East Asia midday!)
  let subsolarLon = (12 - utcHours) * 15;
  if (subsolarLon > 180) subsolarLon -= 360;
  if (subsolarLon < -180) subsolarLon += 360;
  return latLonToVec3(declinationDeg, subsolarLon, 1).normalize();
}

export const AtmosphericGlobe3D: React.FC<AtmosphericGlobe3DProps> = ({
  latitude,
  longitude,
  locationName,
  pressureProfile,
  onPickCoordinate,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [hoverCoord, setHoverCoord] = useState<{ lat: number; lon: number } | null>(null);
  const targetRef = useRef({ lat: latitude, lon: longitude });
  const profileRef = useRef(pressureProfile);
  const callbackRef = useRef(onPickCoordinate);

  useEffect(() => {
    targetRef.current = { lat: latitude, lon: longitude };
  }, [latitude, longitude]);

  useEffect(() => {
    profileRef.current = pressureProfile;
  }, [pressureProfile]);

  useEffect(() => {
    callbackRef.current = onPickCoordinate;
  }, [onPickCoordinate]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(el.clientWidth, el.clientHeight);
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, el.clientWidth / Math.max(1, el.clientHeight), 0.1, 100);
    camera.position.set(0, 0, 6.2);

    const globeGroup = new THREE.Group();
    scene.add(globeGroup);

    // Subtle deep-space background stars inside Globe canvas
    const bgStarsCount = 320;
    const bgStarsPos = new Float32Array(bgStarsCount * 3);
    for (let i = 0; i < bgStarsCount; i++) {
      const r = 14 + Math.random() * 14;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      bgStarsPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      bgStarsPos[i * 3 + 1] = r * Math.cos(ph);
      bgStarsPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    }
    const bgStarsGeo = new THREE.BufferGeometry();
    bgStarsGeo.setAttribute('position', new THREE.BufferAttribute(bgStarsPos, 3));
    const bgStars = new THREE.Points(
      bgStarsGeo,
      new THREE.PointsMaterial({ color: 0xbae6fd, size: 0.06, transparent: true, opacity: 0.55 })
    );
    scene.add(bgStars);

    const { dayMap, nightMap } = createProceduralEarthTextures();
    const sunDir = getLiveSunDirection();

    // 1. Earth Sphere with Real-Time Solar Terminator Day/Night + Atmospheric Limb Scatter
    const earthRadius = 2.0;
    const earthMat = new THREE.ShaderMaterial({
      uniforms: {
        uDayMap: { value: dayMap },
        uNightMap: { value: nightMap },
        uSunDir: { value: sunDir },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalObj;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          vNormalObj = normalize(normal);
          vNormalView = normalize(normalMatrix * normal);
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform sampler2D uDayMap;
        uniform sampler2D uNightMap;
        uniform vec3 uSunDir;
        varying vec2 vUv;
        varying vec3 vNormalObj;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        void main() {
          vec3 dayCol = texture2D(uDayMap, vUv).rgb;
          vec3 nightCol = texture2D(uNightMap, vUv).rgb;
          float ndotl = dot(normalize(vNormalObj), normalize(uSunDir));
          float dayMix = smoothstep(-0.18, 0.22, ndotl);
          float twilight = exp(-pow(ndotl * 5.2, 2.0));

          vec3 col = mix(nightCol * 1.15, dayCol * (0.85 + 0.55 * max(ndotl, 0.0)), dayMix);
          // Warm twilight solar terminator band
          col += vec3(0.55, 0.28, 0.12) * twilight * 0.36;

          // Front-surface Rayleigh atmospheric rim scattering
          float rim = pow(1.0 - max(dot(normalize(vNormalView), normalize(vViewDir)), 0.0), 3.2);
          col += vec3(0.22, 0.72, 1.0) * rim * (0.35 + 0.45 * dayMix);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const earthMesh = new THREE.Mesh(new THREE.SphereGeometry(earthRadius, 64, 48), earthMat);
    globeGroup.add(earthMesh);

    // 2. Feathery Outer Atmospheric Fresnel Halo Shell
    const atmosMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          // On BackSide, dot(vNormal, vViewDir) is near 0 at outer edge and -1 at center
          float edge = clamp(0.68 + dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
          float glow = pow(edge, 4.2) * 0.82;
          gl_FragColor = vec4(0.22, 0.74, 0.99, glow);
        }
      `,
    });
    const atmosMesh = new THREE.Mesh(new THREE.SphereGeometry(earthRadius * 1.16, 48, 36), atmosMat);
    globeGroup.add(atmosMesh);

    // 3. Animated 3D Jet-Stream Wind Arcs around the globe
    const jetGroup = new THREE.Group();
    const jetBands = [
      { lat: 38, color: 0x38bdf8, speed: 0.28 },
      { lat: -40, color: 0x22d3ee, speed: 0.24 },
      { lat: 12, color: 0x818cf8, speed: -0.18 },
    ];
    for (const band of jetBands) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 90; i++) {
        const lon = -180 + (i / 90) * 360;
        const latWave = band.lat + Math.sin((lon * Math.PI) / 45) * 7.5;
        pts.push(latLonToVec3(latWave, lon, earthRadius * 1.045));
      }
      const curve = new THREE.CatmullRomCurve3(pts, true);
      const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(160));
      const mat = new THREE.LineBasicMaterial({
        color: band.color,
        transparent: true,
        opacity: 0.34,
      });
      const line = new THREE.Line(geo, mat);
      line.userData = { speed: band.speed };
      jetGroup.add(line);
    }
    globeGroup.add(jetGroup);

    // 4. Location Beacon + Vertical 3D Pressure-Level Sounding Column
    const beaconGroup = new THREE.Group();
    const stemGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.62, 12);
    stemGeo.translate(0, 0.31, 0);
    const stemMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const stemMesh = new THREE.Mesh(stemGeo, stemMat);
    beaconGroup.add(stemMesh);

    const pulseRingGeo = new THREE.RingGeometry(0.05, 0.075, 32);
    pulseRingGeo.rotateX(-Math.PI / 2);
    const pulseRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    const pulseRing = new THREE.Mesh(pulseRingGeo, pulseRingMat);
    pulseRing.position.y = 0.015;
    beaconGroup.add(pulseRing);

    // Pressure level altitude rings along the column (1000, 850, 500, 200 hPa)
    const levelRingMeshes: THREE.Mesh[] = [];
    const ringHeights = [0.08, 0.22, 0.4, 0.6];
    const ringColors = [0xf59e0b, 0x38bdf8, 0x818cf8, 0xc084fc];
    ringHeights.forEach((h, i) => {
      const rGeo = new THREE.TorusGeometry(0.065 + i * 0.014, 0.008, 10, 28);
      rGeo.rotateX(Math.PI / 2);
      const rMat = new THREE.MeshBasicMaterial({ color: ringColors[i], transparent: true, opacity: 0.9 });
      const mesh = new THREE.Mesh(rGeo, rMat);
      mesh.position.y = h;
      beaconGroup.add(mesh);
      levelRingMeshes.push(mesh);
    });
    globeGroup.add(beaconGroup);

    const positionBeacon = (lat: number, lon: number) => {
      const pos = latLonToVec3(lat, lon, earthRadius);
      beaconGroup.position.copy(pos);
      const normal = pos.clone().normalize();
      beaconGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
    };
    positionBeacon(latitude, longitude);

    // Compute initial rotation facing the selected location
    const computeTargetRotation = (lat: number, lon: number) => ({
      rotY: ((-lon - 90) * Math.PI) / 180,
      rotX: (lat * Math.PI) / 180,
    });

    let { rotY: curRotY, rotX: curRotX } = computeTargetRotation(latitude, longitude);
    let targetRotY = curRotY;
    let targetRotX = curRotX;
    let isDragging = false;
    let dragDistance = 0;
    let prevX = 0;
    let prevY = 0;
    let lastSyncedKey = `${latitude.toFixed(3)},${longitude.toFixed(3)}`;

    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();

    const getHitLatLon = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObject(earthMesh);
      if (hits.length > 0) {
        const localPoint = globeGroup.worldToLocal(hits[0].point.clone());
        return vec3ToLatLon(localPoint);
      }
      return null;
    };

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      dragDistance = 0;
      prevX = e.clientX;
      prevY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isDragging) {
        const dx = e.clientX - prevX;
        const dy = e.clientY - prevY;
        dragDistance += Math.abs(dx) + Math.abs(dy);
        targetRotY += dx * 0.006;
        targetRotX = THREE.MathUtils.clamp(targetRotX + dy * 0.005, -1.25, 1.25);
        prevX = e.clientX;
        prevY = e.clientY;
      } else {
        const coord = getHitLatLon(e.clientX, e.clientY);
        setHoverCoord(coord);
        renderer.domElement.style.cursor = coord ? 'crosshair' : 'grab';
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (isDragging && dragDistance < 6) {
        const coord = getHitLatLon(e.clientX, e.clientY);
        if (coord) {
          callbackRef.current(coord.lat, coord.lon);
        }
      }
      isDragging = false;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      camera.position.z = THREE.MathUtils.clamp(camera.position.z + e.deltaY * 0.003, 3.6, 8.6);
    };

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: false });

    const ro = new ResizeObserver(() => {
      if (!el) return;
      const w = el.clientWidth;
      const h = Math.max(1, el.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(el);

    let rafId = 0;
    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      if (document.hidden) return;
      const t = now * 0.001;

      const { lat, lon } = targetRef.current;
      const key = `${lat.toFixed(3)},${lon.toFixed(3)}`;
      if (key !== lastSyncedKey) {
        lastSyncedKey = key;
        positionBeacon(lat, lon);
        const next = computeTargetRotation(lat, lon);
        targetRotY = next.rotY;
        targetRotX = next.rotX;
      }

      if (!isDragging) {
        targetRotY += 0.00055; // slow orbital drift
      }

      curRotY += (targetRotY - curRotY) * 0.08;
      curRotX += (targetRotX - curRotX) * 0.08;
      globeGroup.rotation.y = curRotY;
      globeGroup.rotation.x = curRotX;

      // Animate jet streams
      jetGroup.children.forEach((child) => {
        child.rotation.y = t * (child.userData.speed as number);
      });

      // Animate beacon pulse ring
      const pulse = (t * 0.9) % 1;
      const sc = 1 + pulse * 2.2;
      pulseRing.scale.set(sc, sc, 1);
      pulseRingMat.opacity = (1 - pulse) * 0.85;

      // Subtle vertical oscillation on pressure rings
      levelRingMeshes.forEach((m, i) => {
        m.rotation.z = t * (0.4 + i * 0.25);
      });

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
      dayMap.dispose();
      nightMap.dispose();
      bgStarsGeo.dispose();
      (bgStars.material as THREE.Material).dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
      renderer.dispose();
      if (dom.parentNode === el) el.removeChild(dom);
    };
  }, []);

  return (
    <div className="relative w-full h-full min-h-[380px] select-none overflow-hidden rounded-[calc(1.65rem-5px)] bg-radial from-[#0c1a33] via-[#060d1c] to-[#03060d]">
      <div ref={containerRef} className="w-full h-full" />

      {/* Top HUD */}
      <div className="pointer-events-none absolute top-4 left-4 right-4 flex items-center justify-between gap-2">
        <div className="rounded-full bg-slate-950/75 px-3.5 py-1.5 text-[11px] font-mono text-sky-300 ring-1 ring-white/10">
          3D 晨昏线气象地球 · 拖拽旋转 / 点击球面精准取点
        </div>
        {hoverCoord && (
          <div className="rounded-full bg-slate-950/80 px-3 py-1 text-[11px] font-mono text-slate-200 ring-1 ring-sky-400/30 tabular-nums">
            {formatCoordinatePair(hoverCoord.lat, hoverCoord.lon)}
          </div>
        )}
      </div>

      {/* Bottom Legend */}
      <div className="pointer-events-none absolute bottom-4 left-4 right-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300/90">
        <div className="flex items-center gap-2 rounded-full bg-slate-950/75 px-3 py-1 ring-1 ring-white/10">
          <span className="h-2 w-2 rounded-full bg-sky-400 shadow-[0_0_8px_#38bdf8]" />
          <span className="font-medium text-white">{locationName}</span>
          <span className="font-mono text-slate-400 tabular-nums">
            {formatCoordinatePair(latitude, longitude)}
          </span>
        </div>
        <div className="flex items-center gap-3 rounded-full bg-slate-950/75 px-3 py-1 font-mono text-[10px] text-slate-400 ring-1 ring-white/10">
          <span className="flex items-center gap-1"><i className="h-1.5 w-1.5 rounded-full bg-amber-400 inline-block" />1000hPa</span>
          <span className="flex items-center gap-1"><i className="h-1.5 w-1.5 rounded-full bg-sky-400 inline-block" />850hPa</span>
          <span className="flex items-center gap-1"><i className="h-1.5 w-1.5 rounded-full bg-indigo-400 inline-block" />500hPa</span>
          <span className="flex items-center gap-1"><i className="h-1.5 w-1.5 rounded-full bg-purple-400 inline-block" />200hPa</span>
        </div>
      </div>
    </div>
  );
};
