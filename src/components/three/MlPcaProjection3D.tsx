import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { MlTaskType, PcaProjectionResult } from '../../types/quant';
import {
  attachResponsiveThreeViewport,
  createQuantStudioScene,
  disposeObjectTree,
  observeSceneVisibility,
  prefersReducedMotion,
  QUANT_COLORS,
  scheduleAfterDraw,
} from './threeUtils';

interface MlPcaProjection3DProps {
  pca: PcaProjectionResult;
  task: MlTaskType;
  heightClass?: string;
}

export const MlPcaProjection3D: React.FC<MlPcaProjection3DProps> = ({
  pca,
  task,
  heightClass = 'h-[250px] sm:h-[320px]',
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
      44,
      (container.clientWidth || 640) / (container.clientHeight || 300),
      0.1,
      100
    );
    const baseCameraPos = new THREE.Vector3(3.0, 2.2, 3.2);
    camera.position.copy(baseCameraPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl && !reduced;
    controls.dampingFactor = 0.07;
    controls.autoRotate = !reduced;
    controls.autoRotateSpeed = 0.35 * profile.autoRotateFactor;

    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    const grid = new THREE.GridHelper(3.4, 10, QUANT_COLORS.deepBlue, 0x132033);
    grid.position.y = -1.2;
    worldGroup.add(grid);

    const pts = pca.points;
    const maxAbs = Math.max(
      1,
      ...pts.map((p) => Math.max(Math.abs(p.pc1), Math.abs(p.pc2), Math.abs(p.pc3)))
    );
    const scale = 1.45 / maxAbs;
    const isClass =
      task === 'direction_classification' || task === 'risk_regime_classification';

    // Single InstancedMesh draw call instead of N individual Mesh draw calls
    const geo = new THREE.SphereGeometry(0.052, profile.tier === 'mobile' ? 8 : 12, profile.tier === 'mobile' ? 8 : 12);
    const instMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.28,
      metalness: 0.2,
    });
    const instMesh = new THREE.InstancedMesh(geo, instMat, Math.max(1, pts.length));
    const dummy = new THREE.Object3D();
    const cPos = new THREE.Color(QUANT_COLORS.champagneGold);
    const cMid = new THREE.Color(QUANT_COLORS.emerald);
    const cNeg = new THREE.Color(0x60a5fa);

    pts.forEach((pt, idx) => {
      dummy.position.set(pt.pc1 * scale, pt.pc2 * scale, pt.pc3 * scale);
      dummy.updateMatrix();
      instMesh.setMatrixAt(idx, dummy.matrix);

      let col = cMid;
      if (isClass) {
        col = pt.actual >= 0.5 ? cPos : cNeg;
      } else {
        col = pt.actual > 0.01 ? cPos : pt.actual < -0.01 ? cNeg : cMid;
      }
      instMesh.setColorAt(idx, col);
    });
    instMesh.instanceMatrix.needsUpdate = true;
    if (instMesh.instanceColor) instMesh.instanceColor.needsUpdate = true;
    worldGroup.add(instMesh);

    const axisMat = new THREE.LineBasicMaterial({ color: 0x475569 });
    [
      [new THREE.Vector3(-1.6, 0, 0), new THREE.Vector3(1.6, 0, 0)],
      [new THREE.Vector3(0, -1.3, 0), new THREE.Vector3(0, 1.3, 0)],
      [new THREE.Vector3(0, 0, -1.6), new THREE.Vector3(0, 0, 1.6)],
    ].forEach((pair) => {
      worldGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pair), axisMat));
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
        baseFov: 44,
        basePosition: baseCameraPos,
        minAspectForFit: 1.2,
        maxDistanceScale: 1.65,
        minControlDistance: 2.0,
        maxControlDistance: 8.0,
      },
      () => {
        controls.update();
        renderer.render(scene, camera);
      }
    );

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
      controls.update();
      renderer.render(scene, camera);
      if (!reduced) scheduleNext();
    };

    const visibility = observeSceneVisibility(container, (visible) => {
      if (visible && !disposed && !reduced) scheduleNext();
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
  }, [pca, task, liteMode]);

  if (fallback || liteMode) {
    return (
      <div className="rounded-lg border border-[#263C52] bg-[#0B1523] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-[#F3F0E9]">
            PCA Variance Summary ({pca.cumulativeExplainedPct.toFixed(1)}% explained)
          </div>
          {!fallback && (
            <button
              type="button"
              onClick={() => setLiteMode(false)}
              className="rounded border border-[#C5A66A]/45 bg-[#16263A] px-2.5 py-1 text-[11px] font-mono text-[#C5A66A]"
            >
              Restore 3D PCA Space
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs font-mono">
          {pca.pcLoadings.map((l) => (
            <div key={l.pc} className="rounded border border-[#263C52] bg-[#101C2C] p-2.5">
              <div className="text-[#C5A66A] font-semibold">{l.pc}</div>
              <div className="text-[#F3F0E9] truncate mt-0.5">Top driver: {l.topFeature}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full overflow-hidden rounded-lg border border-[#263C52]/80 bg-[#0A1320]">
      <div className="border-b border-[#263C52]/80 bg-[#0C1624] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#D8DEE5]">
        <div className="truncate">
          <span className="text-[#C5A66A] font-semibold">3D PCA Projection</span> · 11D → 3D (
          {pca.cumulativeExplainedPct.toFixed(1)}% variance)
        </div>
        <button
          type="button"
          onClick={() => setLiteMode(true)}
          className="rounded border border-[#263C52] bg-[#101C2C] px-2 py-0.5 text-[10px] text-[#D8DEE5]/80 hover:border-[#C5A66A] shrink-0"
        >
          Lite View
        </button>
      </div>
      <div className={`relative w-full ${heightClass} overflow-hidden`}>
        <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
      </div>
      <div className="border-t border-[#263C52]/80 bg-[#0C1624] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#D8DEE5]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-[#C5A66A]">● Positive / Class 1</span>
          <span className="text-sky-400">● Negative / Class 0</span>
        </div>
        <span className="text-[#D8DEE5]/65 text-[10px] truncate max-w-full">
          {pca.pcLoadings.map((l) => `${l.pc}: ${l.topFeature}`).join(' · ')}
        </span>
      </div>
    </div>
  );
};
