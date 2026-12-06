import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { MlModelMetrics } from '../../types/quant';
import {
  attachResponsiveThreeViewport,
  createQuantStudioScene,
  disposeObjectTree,
  observeSceneVisibility,
  prefersReducedMotion,
  QUANT_COLORS,
  scheduleAfterDraw,
} from './threeUtils';

interface NeuralNetwork3DProps {
  model: MlModelMetrics;
  heightClass?: string;
}

export const NeuralNetwork3D: React.FC<NeuralNetwork3DProps> = ({
  model,
  heightClass = 'h-[240px] sm:h-[290px]',
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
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
      42,
      (container.clientWidth || 600) / (container.clientHeight || 280),
      0.1,
      100
    );
    const baseCameraPos = new THREE.Vector3(0.4, 1.0, 5.4);
    camera.position.copy(baseCameraPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl && !reduced;
    controls.dampingFactor = 0.06;
    controls.autoRotate = !reduced;
    controls.autoRotateSpeed = 0.35 * profile.autoRotateFactor;

    const netGroup = new THREE.Group();
    scene.add(netGroup);

    const topFeatures = model.featureImportances.slice(0, 7);
    const maxImp = Math.max(1e-4, ...topFeatures.map((f) => f.importance));

    const layerSpecs = [
      { x: -2.1, count: topFeatures.length },
      { x: -0.7, count: 5 },
      { x: 0.7, count: 4 },
      { x: 2.1, count: 1 },
    ];

    const nodePositions: THREE.Vector3[][] = [];
    const goldMat = new THREE.MeshStandardMaterial({
      color: QUANT_COLORS.champagneGold,
      emissive: QUANT_COLORS.champagneGold,
      emissiveIntensity: 0.35,
      metalness: 0.85,
      roughness: 0.22,
    });
    const emeraldMat = new THREE.MeshStandardMaterial({
      color: QUANT_COLORS.emerald,
      emissive: QUANT_COLORS.emerald,
      emissiveIntensity: 0.45,
      metalness: 0.45,
      roughness: 0.25,
    });
    const hiddenMat = new THREE.MeshPhysicalMaterial({
      color: QUANT_COLORS.midnightNavy,
      metalness: 0.65,
      roughness: 0.25,
      clearcoat: profile.tier === 'mobile' ? 0.25 : 0.7,
    });

    const nodeSeg = Math.max(10, Math.round(16 * profile.segmentScale));
    layerSpecs.forEach((layer, lIdx) => {
      const layerPts: THREE.Vector3[] = [];
      for (let i = 0; i < layer.count; i++) {
        const y = (i - (layer.count - 1) / 2) * 0.42;
        const z = Math.sin(i * 1.4 + lIdx) * 0.48;
        const pos = new THREE.Vector3(layer.x, y, z);
        layerPts.push(pos);

        let radius = 0.075;
        let mat: THREE.Material = hiddenMat;
        if (lIdx === 0) {
          const impRatio = (topFeatures[i]?.importance ?? 0.1) / maxImp;
          radius = 0.055 + impRatio * 0.065;
          mat = impRatio > 0.55 ? goldMat : emeraldMat;
        } else if (lIdx === layerSpecs.length - 1) {
          radius = 0.125;
          mat = model.nextForecastValue >= 0 ? emeraldMat : goldMat;
        }

        const sphere = new THREE.Mesh(new THREE.SphereGeometry(radius, nodeSeg, nodeSeg), mat);
        sphere.position.copy(pos);
        netGroup.add(sphere);
      }
      nodePositions.push(layerPts);
    });

    const lineVertices: number[] = [];
    const activePaths: { a: THREE.Vector3; b: THREE.Vector3; phase: number; speed: number }[] = [];

    for (let l = 0; l < nodePositions.length - 1; l++) {
      const fromLayer = nodePositions[l];
      const toLayer = nodePositions[l + 1];
      fromLayer.forEach((pA, i) => {
        toLayer.forEach((pB, j) => {
          lineVertices.push(pA.x, pA.y, pA.z, pB.x, pB.y, pB.z);
          if ((i + j) % 3 === 0) {
            activePaths.push({ a: pA, b: pB, phase: (i * 0.23 + j * 0.31) % 1, speed: 0.35 + (j % 3) * 0.1 });
          }
        });
      });
    }

    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(lineVertices, 3));
    netGroup.add(
      new THREE.LineSegments(
        lineGeo,
        new THREE.LineBasicMaterial({
          color: QUANT_COLORS.warmBronze,
          transparent: true,
          opacity: 0.32,
        })
      )
    );

    const pulseGeo = new THREE.SphereGeometry(0.025, 6, 6);
    const pulseMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
    const pulseLimit = profile.tier === 'mobile' ? 8 : 14;
    const pulses = activePaths.slice(0, pulseLimit).map((path) => {
      const mesh = new THREE.Mesh(pulseGeo, pulseMat);
      netGroup.add(mesh);
      return { mesh, ...path };
    });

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
        baseFov: 42,
        basePosition: baseCameraPos,
        minAspectForFit: 1.45,
        maxDistanceScale: 1.85,
      },
      () => {
        controls.update();
        renderer.render(scene, camera);
      }
    );

    const _v = new THREE.Vector3();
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
        for (let i = 0; i < pulses.length; i++) {
          const p = pulses[i];
          const u = (elapsed * p.speed + p.phase) % 1;
          _v.copy(p.a).lerp(p.b, u);
          p.mesh.position.copy(_v);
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

    if (!isSoftwareGl) renderer.compile(scene, camera);
    tick(performance.now());

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(timerId);
      visibility.cleanup();
      cleanupResize();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      controls.dispose();
      disposeObjectTree(scene);
      disposeEnvironment();
      renderer.dispose();
    };
  }, [model, liteMode]);

  if (fallback || liteMode) {
    return (
      <div className="rounded-lg border border-slate-800 bg-[#070B14] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-[#F3F0E9]">
            {model.modelName} — Top Input Drivers
          </div>
          {!fallback && (
            <button
              type="button"
              onClick={() => setLiteMode(false)}
              className="rounded border border-[#C5A66A]/45 bg-[#16263A] px-2.5 py-1 text-[11px] font-mono text-[#C5A66A]"
            >
              Restore 3D Network
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
          {model.featureImportances.slice(0, 4).map((f) => (
            <div key={f.feature} className="rounded border border-slate-800 bg-[#0B1523] p-2.5">
              <div className="text-[#C5A66A] truncate">{f.feature}</div>
              <div className="text-slate-200 mt-0.5">{(f.importance * 100).toFixed(1)}%</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full overflow-hidden rounded-lg border border-slate-800/80 bg-[#070B14]">
      <div className={`relative w-full ${heightClass} overflow-hidden`}>
        <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
        <button
          type="button"
          onClick={() => setLiteMode(true)}
          className="absolute top-2.5 right-2.5 z-10 rounded-md border border-[#263C52] bg-[#06090F]/85 px-2.5 py-1 text-[10px] font-mono text-slate-300 hover:border-[#C5A66A]"
        >
          Lite View
        </button>
      </div>
      <div className="border-t border-slate-800/80 bg-[#090F1A] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
        <span>Input Features (scaled by Importance) → Hidden → Forecast</span>
        <span className="text-[#D4AF37]">{model.modelName}</span>
      </div>
    </div>
  );
};
