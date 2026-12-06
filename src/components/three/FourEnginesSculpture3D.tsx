import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { NavSectionId } from '../../types/quant';
import {
  attachResponsiveThreeViewport,
  createQuantStudioScene,
  disposeObjectTree,
  observeSceneVisibility,
  prefersReducedMotion,
  QUANT_COLORS,
  scheduleAfterDraw,
} from './threeUtils';

interface EngineNodeMeta {
  id: NavSectionId;
  title: string;
  subtitle: string;
  formula: string;
}

const ENGINES: EngineNodeMeta[] = [
  {
    id: 'optimization',
    title: 'Optimization Theory',
    subtitle: 'Simplex LP · KKT Quadratic Programming',
    formula: '∇f(w*) − λ1 − ν + η = 0',
  },
  {
    id: 'portfolio',
    title: 'Portfolio Theory',
    subtitle: 'Markowitz Frontier · CAPM · Utility',
    formula: 'σp² = wᵀΣw  |  U = E(Rp) − (A/2)σp²',
  },
  {
    id: 'stochastic',
    title: 'Stochastic Calculus',
    subtitle: 'Itô SDEs · GBM · Heston · Black-Scholes',
    formula: 'dS(t) = μS(t)dt + σS(t)dW(t)',
  },
  {
    id: 'ml',
    title: 'Machine Learning',
    subtitle: 'Walk-Forward Ensembles · Explainable AI',
    formula: 'min_θ Σ L(y_t, f_θ(X_t)) + λΩ(θ)',
  },
];

interface FourEnginesSculpture3DProps {
  onSelectEngine?: (id: NavSectionId) => void;
  heightClass?: string;
}

export const FourEnginesSculpture3D: React.FC<FourEnginesSculpture3DProps> = ({
  onSelectEngine,
  heightClass = 'h-[260px] sm:h-[320px] lg:h-[360px]',
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [activeIdx, setActiveIdx] = useState<number>(0);
  const [fallback, setFallback] = useState(false);
  const [liteMode, setLiteMode] = useState(false);

  useEffect(() => {
    if (liteMode) return;
    const container = mountRef.current;
    if (!container) return;

    const studio = createQuantStudioScene(container, true);
    if (!studio) {
      setFallback(true);
      return;
    }

    const { renderer, scene, isSoftwareGl, profile, disposeEnvironment } = studio;
    const reduced = prefersReducedMotion();

    const camera = new THREE.PerspectiveCamera(
      44,
      (container.clientWidth || 720) / (container.clientHeight || 340),
      0.1,
      100
    );
    const baseCameraPos = new THREE.Vector3(0, 2.35, 6.5);
    camera.position.copy(baseCameraPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl && !reduced;
    controls.dampingFactor = 0.06;
    controls.autoRotate = !reduced;
    controls.autoRotateSpeed = 0.45 * profile.autoRotateFactor;

    const goldMat = new THREE.MeshStandardMaterial({
      color: QUANT_COLORS.champagneGold,
      metalness: 0.92,
      roughness: 0.18,
    });
    const emeraldMat = new THREE.MeshStandardMaterial({
      color: QUANT_COLORS.emerald,
      metalness: 0.55,
      roughness: 0.28,
    });
    const obsidianMat = new THREE.MeshPhysicalMaterial({
      color: QUANT_COLORS.midnightNavy,
      metalness: 0.4,
      roughness: 0.35,
      clearcoat: profile.tier === 'mobile' ? 0.25 : 0.6,
    });
    const wireGoldMat = new THREE.MeshBasicMaterial({
      color: QUANT_COLORS.champagneGold,
      wireframe: true,
      transparent: true,
      opacity: 0.35,
    });

    const masterGroup = new THREE.Group();
    scene.add(masterGroup);

    const ringSeg = Math.max(36, Math.round(96 * profile.segmentScale));
    const hubRing = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.014, 10, ringSeg), goldMat);
    hubRing.rotation.x = Math.PI / 2;
    masterGroup.add(hubRing);

    const sculptGroups: THREE.Group[] = [];
    const hitTargets: THREE.Mesh[] = [];
    const hitGeo = new THREE.SphereGeometry(0.95, 8, 8);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });

    const positions: [number, number, number][] = [
      [-2.15, 0.25, 0],
      [0, 0.25, 2.15],
      [2.15, 0.25, 0],
      [0, 0.25, -2.15],
    ];

    // 1. Optimization Theory: Simplex Octahedron + Dual Plane Rings
    const optGroup = new THREE.Group();
    optGroup.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), obsidianMat));
    optGroup.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.64, 0), wireGoldMat));
    const optRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.75, 0.015, 8, Math.max(24, Math.round(48 * profile.segmentScale))),
      goldMat
    );
    optRing.rotation.x = Math.PI / 3;
    optGroup.add(optRing);
    sculptGroups.push(optGroup);

    // 2. Portfolio Theory: Interlocking Torus Knot Frontier Manifold
    const portGroup = new THREE.Group();
    portGroup.add(
      new THREE.Mesh(
        new THREE.TorusKnotGeometry(
          0.42,
          0.11,
          Math.max(40, Math.round(72 * profile.segmentScale)),
          Math.max(8, Math.round(14 * profile.segmentScale)),
          2,
          3
        ),
        emeraldMat
      )
    );
    const portBase = new THREE.Mesh(
      new THREE.TorusGeometry(0.72, 0.012, 8, Math.max(24, Math.round(48 * profile.segmentScale))),
      goldMat
    );
    portBase.rotation.x = Math.PI / 2;
    portGroup.add(portBase);
    sculptGroups.push(portGroup);

    // 3. Stochastic Calculus: 3D Brownian Helical Drift-Diffusion Ribbon
    const stochGroup = new THREE.Group();
    const helixPts: THREE.Vector3[] = [];
    const helixSamples = profile.tier === 'mobile' ? 28 : 40;
    for (let k = 0; k <= helixSamples; k++) {
      const t = (k / helixSamples) * Math.PI * 3.5;
      const jitter = Math.sin(k * 1.7) * 0.08;
      helixPts.push(
        new THREE.Vector3(Math.cos(t) * (0.45 + jitter), (k / helixSamples - 0.5) * 1.1, Math.sin(t) * (0.45 - jitter))
      );
    }
    const stochCurve = new THREE.CatmullRomCurve3(helixPts);
    stochGroup.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(stochCurve, Math.max(28, Math.round(56 * profile.segmentScale)), 0.045, 6, false),
        goldMat
      )
    );
    stochGroup.add(new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.2, 6), emeraldMat));
    sculptGroups.push(stochGroup);

    // 4. Machine Learning: Geodesic Icosahedron + Synaptic Nodes
    const mlGroup = new THREE.Group();
    mlGroup.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), obsidianMat));
    mlGroup.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.56, 1), wireGoldMat));
    const satGeo = new THREE.SphereGeometry(0.065, 10, 10);
    for (let s = 0; s < 6; s++) {
      const a = (s / 6) * Math.PI * 2;
      const sat = new THREE.Mesh(satGeo, emeraldMat);
      sat.position.set(Math.cos(a) * 0.72, Math.sin(a * 2) * 0.25, Math.sin(a) * 0.72);
      mlGroup.add(sat);
    }
    sculptGroups.push(mlGroup);

    sculptGroups.forEach((grp, idx) => {
      grp.position.set(...positions[idx]);
      masterGroup.add(grp);

      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.position.set(...positions[idx]);
      hit.userData.engineIdx = idx;
      masterGroup.add(hit);
      hitTargets.push(hit);
    });

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerDown = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(hitTargets, false);
      if (hits.length > 0) {
        const idx = hits[0].object.userData.engineIdx as number;
        setActiveIdx(idx);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setFallback(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const cleanupResize = attachResponsiveThreeViewport(
      container,
      renderer,
      camera,
      controls,
      profile,
      {
        baseFov: 44,
        basePosition: baseCameraPos,
        minAspectForFit: 1.5,
        maxDistanceScale: 1.9,
      },
      () => {
        controls.update();
        renderer.render(scene, camera);
      }
    );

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
      if (disposed || !visibility.isVisible()) return;
      if (profile.targetFps < 60 && now - lastDrawTime < frameInterval * 0.85) {
        scheduleNext();
        return;
      }
      lastDrawTime = now;

      const elapsed = clock.getElapsedTime();
      if (!reduced) {
        sculptGroups.forEach((g, idx) => {
          g.rotation.y = elapsed * (0.35 + idx * 0.05);
          g.position.y = 0.25 + Math.sin(elapsed * 1.4 + idx * 1.5) * 0.08;
        });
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

    if (!isSoftwareGl) renderer.compile(scene, camera);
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

  const current = ENGINES[activeIdx];

  return (
    <div className="space-y-3 min-w-0">
      {!fallback && !liteMode ? (
        <div className="w-full overflow-hidden rounded-xl border border-slate-800/80 bg-[#070B14]">
          <div className={`relative w-full ${heightClass} overflow-hidden`}>
            <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
            <button
              type="button"
              onClick={() => setLiteMode(true)}
              className="absolute top-2.5 right-2.5 z-10 rounded-md border border-[#263C52] bg-[#06090F]/85 px-2.5 py-1 text-[10px] font-mono text-[#D8DEE5]/80 hover:border-[#C5A66A] hover:text-[#F3F0E9]"
            >
              Lite View
            </button>
          </div>
          <div className="border-t border-slate-800/80 bg-[#0A101C] px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
            <span className="truncate">Tap sculpture or select a discipline card below</span>
            <span className="hidden sm:inline shrink-0">Drag to orbit 3D engines</span>
          </div>
        </div>
      ) : (
        !fallback && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setLiteMode(false)}
              className="rounded-md border border-[#C5A66A]/45 bg-[#16263A] px-3 py-1 text-[11px] font-mono text-[#C5A66A] hover:bg-[#1E324B]"
            >
              Show Interactive 3D Sculpture
            </button>
          </div>
        )
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {ENGINES.map((eng, idx) => {
          const active = idx === activeIdx;
          return (
            <button
              key={eng.id}
              type="button"
              onClick={() => {
                setActiveIdx(idx);
                if (onSelectEngine) onSelectEngine(eng.id);
              }}
              className={`min-w-0 rounded-lg border p-3.5 text-left transition-colors ${
                active
                  ? 'border-[#D4AF37]/60 bg-[#0E1828]'
                  : 'border-slate-800/90 bg-[#0A101C] hover:border-slate-700'
              }`}
            >
              <div className="text-xs font-semibold text-[#F5F3EE]">{eng.title}</div>
              <div className="text-[11px] text-slate-400 mt-0.5">{eng.subtitle}</div>
              <div className="font-mono text-[10px] text-[#D4AF37] mt-2 truncate">{eng.formula}</div>
            </button>
          );
        })}
      </div>
      <div className="text-xs text-slate-400 flex flex-wrap items-center justify-between gap-2">
        <span>
          Selected Sculpture: <strong className="text-[#F5F3EE]">{current.title}</strong>
        </span>
        {onSelectEngine && (
          <button
            type="button"
            onClick={() => onSelectEngine(current.id)}
            className="text-xs font-medium text-[#D4AF37] hover:text-[#E8CB6B]"
          >
            Launch {current.title} →
          </button>
        )}
      </div>
    </div>
  );
};
