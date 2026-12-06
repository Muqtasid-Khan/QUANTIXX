import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  attachResponsiveThreeViewport,
  createQuantStudioScene,
  disposeObjectTree,
  observeSceneVisibility,
  prefersReducedMotion,
  QUANT_COLORS,
  scheduleAfterDraw,
} from './threeUtils';

interface FinancialHub {
  name: string;
  code: string;
  lat: number;
  lon: number;
  role: string;
  isPrimary?: boolean;
}

const GLOBAL_HUBS: FinancialHub[] = [
  { name: 'Karachi (PSX)', code: 'PSX', lat: 24.86, lon: 67.0, role: 'Primary Active Market', isPrimary: true },
  { name: 'London', code: 'LSE', lat: 51.5, lon: -0.12, role: 'European Liquidity Node' },
  { name: 'New York', code: 'NYSE', lat: 40.71, lon: -74.0, role: 'North America Benchmark' },
  { name: 'Dubai', code: 'DFM', lat: 25.2, lon: 55.27, role: 'MENA Capital Corridor' },
  { name: 'Frankfurt', code: 'FRA', lat: 50.11, lon: 8.68, role: 'Eurozone Clearing' },
  { name: 'Singapore', code: 'SGX', lat: 1.35, lon: 103.82, role: 'ASEAN Trading Hub' },
  { name: 'Tokyo', code: 'TSE', lat: 35.67, lon: 139.65, role: 'East Asia Liquidity' },
  { name: 'Hong Kong', code: 'HKEX', lat: 22.31, lon: 114.17, role: 'APAC Equity Gateway' },
];

function latLonToVec3(lat: number, lon: number, radius: number, out = new THREE.Vector3()): THREE.Vector3 {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lon + 180) * (Math.PI / 180);
  out.set(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
  return out;
}

interface FinancialGlobe3DProps {
  className?: string;
  heightClass?: string;
}

export const FinancialGlobe3D: React.FC<FinancialGlobe3DProps> = ({
  className = '',
  heightClass = 'h-[290px] sm:h-[380px] lg:h-[470px]',
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [fallbackActive, setFallbackActive] = useState(false);
  const [liteMode, setLiteMode] = useState(false);
  const [selectedHub, setSelectedHub] = useState<FinancialHub>(GLOBAL_HUBS[0]);

  useEffect(() => {
    if (liteMode) return;
    const container = mountRef.current;
    if (!container) return;

    const studio = createQuantStudioScene(container, true);
    if (!studio) {
      setFallbackActive(true);
      return;
    }

    const { renderer, scene, isSoftwareGl, profile, disposeEnvironment } = studio;
    const reduced = prefersReducedMotion();

    const camera = new THREE.PerspectiveCamera(
      40,
      (container.clientWidth || 600) / (container.clientHeight || 420),
      0.1,
      100
    );
    const baseCameraPos = new THREE.Vector3(2.9, 1.45, 4.45);
    camera.position.copy(baseCameraPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl && !reduced;
    controls.dampingFactor = 0.06;
    controls.autoRotate = !reduced;
    controls.autoRotateSpeed = 0.55 * profile.autoRotateFactor;

    const globeGroup = new THREE.Group();
    globeGroup.rotation.y = -2.1;
    globeGroup.rotation.x = 0.18;
    scene.add(globeGroup);

    const R = 1.62;
    const sphereSegs = Math.max(24, Math.round(48 * profile.segmentScale));
    const ringSegs = Math.max(48, Math.round(96 * profile.segmentScale));

    // 1. Primary Silhouette: Deep Midnight Navy Obsidian Core
    const coreGeo = new THREE.SphereGeometry(R * 0.985, sphereSegs, sphereSegs);
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: QUANT_COLORS.midnightNavy,
      roughness: 0.42,
      metalness: 0.35,
      clearcoat: profile.tier === 'mobile' ? 0.2 : 0.4,
      clearcoatRoughness: 0.35,
    });
    globeGroup.add(new THREE.Mesh(coreGeo, coreMat));

    // 2. Geodesic Gold Latitude/Longitude Cage
    const cageDetail = profile.tier === 'mobile' ? 2 : 3;
    const cageGeo = new THREE.IcosahedronGeometry(R * 1.005, cageDetail);
    const wireGeo = new THREE.WireframeGeometry(cageGeo);
    cageGeo.dispose();
    const wireMat = new THREE.LineBasicMaterial({
      color: QUANT_COLORS.warmBronze,
      transparent: true,
      opacity: 0.18,
    });
    globeGroup.add(new THREE.LineSegments(wireGeo, wireMat));

    // 3. Procedural Fibonacci Lattice Surface Points
    const numLattice = Math.max(260, Math.round(750 * profile.particleScale));
    const latticePos = new Float32Array(numLattice * 3);
    const goldenRatio = (1 + Math.sqrt(5)) / 2;
    for (let i = 0; i < numLattice; i++) {
      const theta = (2 * Math.PI * i) / goldenRatio;
      const phi = Math.acos(1 - (2 * (i + 0.5)) / numLattice);
      latticePos[i * 3] = R * 1.012 * Math.sin(phi) * Math.cos(theta);
      latticePos[i * 3 + 1] = R * 1.012 * Math.cos(phi);
      latticePos[i * 3 + 2] = R * 1.012 * Math.sin(phi) * Math.sin(theta);
    }
    const latticeGeo = new THREE.BufferGeometry();
    latticeGeo.setAttribute('position', new THREE.BufferAttribute(latticePos, 3));
    globeGroup.add(
      new THREE.Points(
        latticeGeo,
        new THREE.PointsMaterial({
          color: QUANT_COLORS.emerald,
          size: profile.tier === 'mobile' ? 0.032 : 0.026,
          transparent: true,
          opacity: 0.65,
        })
      )
    );

    // 4. Outer Champagne Gold Gimbal & Ecliptic Orbital Rings
    const eqRing = new THREE.Mesh(
      new THREE.TorusGeometry(R * 1.24, 0.009, 8, ringSegs),
      new THREE.MeshStandardMaterial({
        color: QUANT_COLORS.champagneGold,
        metalness: 0.92,
        roughness: 0.22,
      })
    );
    eqRing.rotation.x = Math.PI / 2.2;
    globeGroup.add(eqRing);

    const tiltRing = new THREE.Mesh(
      new THREE.TorusGeometry(R * 1.38, 0.006, 8, ringSegs),
      new THREE.MeshStandardMaterial({
        color: QUANT_COLORS.emerald,
        metalness: 0.75,
        roughness: 0.3,
      })
    );
    tiltRing.rotation.x = Math.PI / 3.1;
    tiltRing.rotation.y = 0.45;
    globeGroup.add(tiltRing);

    // 5. Financial Hub Beacons + Clickable Raycast Proxies
    const hubMeshes: THREE.Mesh[] = [];
    const beaconGeo = new THREE.SphereGeometry(0.042, 12, 12);
    const primaryGeo = new THREE.SphereGeometry(0.062, 14, 14);
    const hitGeo = new THREE.SphereGeometry(0.16, 8, 8);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });

    const beaconGoldMat = new THREE.MeshStandardMaterial({
      color: QUANT_COLORS.champagneGold,
      emissive: QUANT_COLORS.champagneGold,
      emissiveIntensity: 0.6,
      metalness: 0.6,
      roughness: 0.2,
    });
    const beaconPrimaryMat = new THREE.MeshStandardMaterial({
      color: QUANT_COLORS.emerald,
      emissive: QUANT_COLORS.emerald,
      emissiveIntensity: 0.9,
      metalness: 0.3,
      roughness: 0.2,
    });

    const hubVectors = GLOBAL_HUBS.map((hub) => {
      const pos = latLonToVec3(hub.lat, hub.lon, R * 1.025);
      const mesh = new THREE.Mesh(
        hub.isPrimary ? primaryGeo : beaconGeo,
        hub.isPrimary ? beaconPrimaryMat : beaconGoldMat
      );
      mesh.position.copy(pos);
      globeGroup.add(mesh);

      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.position.copy(pos);
      hit.userData.hub = hub;
      globeGroup.add(hit);
      hubMeshes.push(hit);
      return pos;
    });

    // 6. Capital Flow Arcs connecting Karachi (PSX) & Global Exchanges + Animated Data Pulses
    const pulseMeshes: { mesh: THREE.Mesh; curve: THREE.CatmullRomCurve3; offset: number; speed: number }[] = [];
    const pulseGeo = new THREE.SphereGeometry(0.028, 8, 8);
    const pulseMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
    const arcMat = new THREE.MeshStandardMaterial({
      color: QUANT_COLORS.champagneGold,
      metalness: 0.7,
      roughness: 0.28,
      transparent: true,
      opacity: 0.68,
    });

    const connections: [number, number][] = [
      [0, 1],
      [0, 3],
      [0, 5],
      [1, 2],
      [3, 4],
      [5, 6],
      [5, 7],
    ];

    const _mid = new THREE.Vector3();
    const tubeSegs = profile.tier === 'mobile' ? 20 : 36;
    connections.forEach(([a, b], idx) => {
      const pA = hubVectors[a];
      const pB = hubVectors[b];
      _mid.copy(pA).add(pB).multiplyScalar(0.5);
      const dist = pA.distanceTo(pB);
      _mid.normalize().multiplyScalar(R + 0.16 + dist * 0.22);

      const curve = new THREE.CatmullRomCurve3([pA.clone(), _mid.clone(), pB.clone()]);
      globeGroup.add(new THREE.Mesh(new THREE.TubeGeometry(curve, tubeSegs, 0.007, 5, false), arcMat));

      const pulse = new THREE.Mesh(pulseGeo, pulseMat);
      globeGroup.add(pulse);
      pulseMeshes.push({ mesh: pulse, curve, offset: idx * 0.17, speed: 0.22 + (idx % 3) * 0.05 });
    });

    // 7. Ambient Dust Particles
    const dustCount = Math.max(55, Math.round(160 * profile.particleScale));
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      const rad = R * (1.45 + ((i * 73) % 100) / 110);
      const th = i * 2.39996;
      const ph = Math.acos(1 - (2 * (i + 0.5)) / dustCount);
      dustPos[i * 3] = rad * Math.sin(ph) * Math.cos(th);
      dustPos[i * 3 + 1] = rad * Math.cos(ph);
      dustPos[i * 3 + 2] = rad * Math.sin(ph) * Math.sin(th);
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    scene.add(
      new THREE.Points(
        dustGeo,
        new THREE.PointsMaterial({
          color: QUANT_COLORS.ivory,
          size: 0.018,
          transparent: true,
          opacity: 0.35,
        })
      )
    );

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerDown = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(hubMeshes, false);
      if (hits.length > 0 && hits[0].object.userData.hub) {
        setSelectedHub(hits[0].object.userData.hub as FinancialHub);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setFallbackActive(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const renderOnce = () => {
      controls.update();
      renderer.render(scene, camera);
    };

    const cleanupResize = attachResponsiveThreeViewport(
      container,
      renderer,
      camera,
      controls,
      profile,
      {
        baseFov: 40,
        basePosition: baseCameraPos,
        minAspectForFit: 1.05,
        maxDistanceScale: 1.55,
      },
      renderOnce
    );

    const _pulsePos = new THREE.Vector3();
    const clock = new THREE.Clock();
    const frameInterval = 1000 / profile.targetFps;
    let lastDrawTime = 0;
    let frameId = 0;
    let timerId = 0;
    let disposed = false;
    let loopScheduled = false;

    const scheduleNext = () => {
      if (disposed || reduced || !visibility.isVisible() || loopScheduled) return;
      loopScheduled = true;
      if (isSoftwareGl) {
        scheduleAfterDraw(
          renderer,
          () => {
            loopScheduled = false;
            tick(performance.now());
          },
          (id) => {
            timerId = id;
          },
          Math.max(48, Math.round(frameInterval))
        );
      } else {
        frameId = requestAnimationFrame((now) => {
          loopScheduled = false;
          tick(now);
        });
      }
    };

    const tick = (now = performance.now()) => {
      if (disposed) return;
      if (!visibility.isVisible()) return;

      if (profile.targetFps < 60 && now - lastDrawTime < frameInterval * 0.85) {
        scheduleNext();
        return;
      }
      lastDrawTime = now;

      const elapsed = clock.getElapsedTime();
      if (!reduced) {
        eqRing.rotation.z = elapsed * 0.08;
        tiltRing.rotation.z = -elapsed * 0.06;
        for (let i = 0; i < pulseMeshes.length; i++) {
          const p = pulseMeshes[i];
          const u = (elapsed * p.speed + p.offset) % 1;
          p.curve.getPointAt(u, _pulsePos);
          p.mesh.position.copy(_pulsePos);
        }
      }
      controls.update();
      renderer.render(scene, camera);
      if (!reduced) scheduleNext();
    };

    const visibility = observeSceneVisibility(container, (visible) => {
      if (visible && !disposed && !reduced) {
        clock.getDelta();
        scheduleNext();
      }
    });

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    tick(performance.now());

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(timerId);
      visibility.cleanup();
      cleanupResize();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      controls.dispose();
      disposeObjectTree(scene);
      disposeEnvironment();
      renderer.dispose();
    };
  }, [liteMode]);

  if (fallbackActive || liteMode) {
    return (
      <div
        className={`relative w-full rounded-xl border border-[#C5A66A]/30 bg-[#0A1322] p-4 sm:p-5 flex flex-col justify-between gap-4 overflow-hidden ${className}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-mono text-[#C5A66A]">GLOBAL CAPITAL CONNECTIVITY</div>
            <div className="font-editorial text-lg sm:text-xl text-[#F3F0E9]">
              {selectedHub.name} ({selectedHub.code})
            </div>
            <div className="text-xs text-[#D8DEE5]/70">
              {selectedHub.role} · {selectedHub.lat.toFixed(2)}°N, {selectedHub.lon.toFixed(2)}°E
            </div>
          </div>
          {!fallbackActive && (
            <button
              type="button"
              onClick={() => setLiteMode(false)}
              className="rounded-md border border-[#C5A66A]/45 bg-[#16263A] px-2.5 py-1 text-[11px] font-medium text-[#C5A66A] hover:bg-[#1E324B]"
            >
              Enable 3D Globe
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {GLOBAL_HUBS.map((hub) => {
            const active = hub.code === selectedHub.code;
            return (
              <button
                key={hub.code}
                type="button"
                onClick={() => setSelectedHub(hub)}
                className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                  active
                    ? 'border-[#C5A66A] bg-[#16263A] text-[#F3F0E9]'
                    : 'border-[#263C52] bg-[#0B1523] text-[#D8DEE5]/75 hover:text-[#F3F0E9]'
                }`}
              >
                <div className="font-mono text-xs font-semibold text-[#C5A66A]">{hub.code}</div>
                <div className="text-[11px] truncate">{hub.name}</div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className={`w-full overflow-hidden rounded-xl border border-[#263C52]/80 bg-[#0A1320]/60 ${className}`}>
      <div className={`relative w-full ${heightClass} overflow-hidden`}>
        <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
        <button
          type="button"
          onClick={() => setLiteMode(true)}
          className="absolute top-2.5 right-2.5 z-10 rounded-md border border-[#263C52] bg-[#06090F]/85 px-2.5 py-1 text-[10px] font-mono text-[#D8DEE5]/80 hover:border-[#C5A66A] hover:text-[#F3F0E9] transition-colors"
        >
          Hubs List
        </button>
      </div>
      <div className="border-t border-[#263C52]/80 bg-[#08101C] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#D8DEE5]">
        <div className="truncate max-w-full">
          <span className="text-[#C5A66A] font-semibold">{selectedHub.code}</span>
          <span className="mx-1.5 text-slate-500">·</span>
          <span>{selectedHub.name}</span>
          <span className="hidden sm:inline mx-1.5 text-slate-500">·</span>
          <span className="hidden sm:inline text-[#D8DEE5]/65">
            {selectedHub.lat.toFixed(2)}°N, {selectedHub.lon.toFixed(2)}°E
          </span>
        </div>
        <div className="text-[10px] text-[#D8DEE5]/60 whitespace-nowrap">
          Drag to orbit · Tap beacon
        </div>
      </div>
    </div>
  );
};
