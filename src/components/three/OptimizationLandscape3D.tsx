import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { OptimizationResult } from '../../types/quant';
import {
  attachResponsiveThreeViewport,
  createQuantStudioScene,
  disposeObjectTree,
  observeSceneVisibility,
  prefersReducedMotion,
  QUANT_COLORS,
  scheduleAfterDraw,
} from './threeUtils';

interface OptimizationLandscape3DProps {
  result: OptimizationResult;
  heightClass?: string;
}

export const OptimizationLandscape3D: React.FC<OptimizationLandscape3DProps> = ({
  result,
  heightClass = 'h-[250px] sm:h-[330px]',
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
      (container.clientWidth || 640) / (container.clientHeight || 310),
      0.1,
      100
    );
    const baseCameraPos = new THREE.Vector3(3.2, 2.5, 3.4);
    camera.position.copy(baseCameraPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl && !reduced;
    controls.dampingFactor = 0.07;
    controls.autoRotate = !reduced;
    controls.autoRotateSpeed = 0.35 * profile.autoRotateFactor;

    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    const grid = new THREE.GridHelper(3.4, 10, QUANT_COLORS.deepBlue, 0x132033);
    grid.position.y = -1.1;
    worldGroup.add(grid);

    const rankedIdx = result.weights
      .map((w, i) => ({ w, i }))
      .sort((a, b) => b.w - a.w)
      .slice(0, 3);
    const wOpt1 = rankedIdx[0]?.w ?? 0.4;
    const wOpt2 = rankedIdx[1]?.w ?? 0.35;
    const normSum = Math.max(1e-6, wOpt1 + wOpt2 + (rankedIdx[2]?.w ?? 0.25));
    const uOpt = wOpt1 / normSum;
    const vOpt = wOpt2 / normSum;

    const minW = Math.max(0, result.config.minWeight);
    const maxW = Math.min(1, result.config.maxWeight);

    const objHeight = (u: number, v: number) => {
      const w3 = 1 - u - v;
      if (w3 < -0.05) return -0.85;
      const d1 = u - uOpt;
      const d2 = v - vOpt;
      const curvature = 4.8 * (d1 * d1 + d2 * d2 + 0.65 * d1 * d2);
      return result.config.objective === 'min_variance'
        ? 0.85 - Math.min(1.6, curvature)
        : 0.9 - Math.min(1.6, curvature * 1.15);
    };

    const seg = Math.max(16, Math.round(28 * profile.segmentScale));
    const positions: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const cLow = new THREE.Color(QUANT_COLORS.deepBlue);
    const cMid = new THREE.Color(QUANT_COLORS.emerald);
    const cHigh = new THREE.Color(QUANT_COLORS.champagneGold);
    const _col = new THREE.Color();

    const gridIdx: number[][] = [];
    let vCounter = 0;

    for (let i = 0; i <= seg; i++) {
      const rowIdx: number[] = [];
      const u = i / seg;
      for (let j = 0; j <= seg; j++) {
        const v = j / seg;
        if (u + v <= 1.001) {
          const x = (u - 0.33) * 2.8;
          const z = (v - 0.33) * 2.8;
          const y =
            result.config.objective === 'min_variance'
              ? -0.75 + Math.min(1.5, 4.2 * ((u - uOpt) ** 2 + (v - vOpt) ** 2 + 0.5 * (u - uOpt) * (v - vOpt)))
              : objHeight(u, v);

          const isFeasible =
            u >= minW &&
            u <= maxW &&
            v >= minW &&
            v <= maxW &&
            1 - u - v >= minW &&
            1 - u - v <= maxW;

          const score =
            result.config.objective === 'min_variance'
              ? 1 - Math.min(1, (y + 0.75) / 1.4)
              : Math.min(1, Math.max(0, (y + 0.7) / 1.6));

          positions.push(x, y, z);
          if (score < 0.5) _col.copy(cLow).lerp(cMid, score * 2);
          else _col.copy(cMid).lerp(cHigh, (score - 0.5) * 2);
          if (!isFeasible) _col.multiplyScalar(0.5);
          colors.push(_col.r, _col.g, _col.b);
          rowIdx.push(vCounter++);
        } else {
          rowIdx.push(-1);
        }
      }
      gridIdx.push(rowIdx);
    }

    for (let i = 0; i < seg; i++) {
      for (let j = 0; j < seg; j++) {
        const a = gridIdx[i][j];
        const b = gridIdx[i + 1][j];
        const c = gridIdx[i][j + 1];
        const d = gridIdx[i + 1][j + 1];
        if (a >= 0 && b >= 0 && c >= 0) indices.push(a, b, c);
        if (b >= 0 && d >= 0 && c >= 0) indices.push(b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    worldGroup.add(
      new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.42,
          metalness: 0.25,
          transparent: true,
          opacity: 0.78,
          side: THREE.DoubleSide,
        })
      )
    );

    const trajPts: THREE.Vector3[] = [];
    const steps = Math.max(8, Math.min(24, result.convergenceHistory.length || 14));
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const ease = 1 - Math.pow(1 - t, 2.4);
      const uk = 0.333 + (uOpt - 0.333) * ease;
      const vk = 0.333 + (vOpt - 0.333) * ease;
      const yk =
        result.config.objective === 'min_variance'
          ? -0.75 + Math.min(1.5, 4.2 * ((uk - uOpt) ** 2 + (vk - vOpt) ** 2 + 0.5 * (uk - uOpt) * (vk - vOpt)))
          : objHeight(uk, vk);
      trajPts.push(new THREE.Vector3((uk - 0.33) * 2.8, yk + 0.04, (vk - 0.33) * 2.8));
    }

    const trajCurve = new THREE.CatmullRomCurve3(trajPts);
    worldGroup.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(trajCurve, Math.max(20, Math.round(36 * profile.segmentScale)), 0.024, 6, false),
        new THREE.MeshStandardMaterial({
          color: QUANT_COLORS.ivory,
          emissive: QUANT_COLORS.champagneGold,
          emissiveIntensity: 0.5,
          roughness: 0.2,
        })
      )
    );

    const endPt = trajPts[trajPts.length - 1];
    const optBeacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11, 0),
      new THREE.MeshStandardMaterial({
        color: QUANT_COLORS.champagneGold,
        emissive: QUANT_COLORS.champagneGold,
        emissiveIntensity: 0.75,
        metalness: 0.85,
        roughness: 0.15,
      })
    );
    optBeacon.position.copy(endPt);
    worldGroup.add(optBeacon);

    const tracer = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 12, 12),
      new THREE.MeshStandardMaterial({
        color: QUANT_COLORS.emerald,
        emissive: QUANT_COLORS.emerald,
        emissiveIntensity: 0.9,
      })
    );
    worldGroup.add(tracer);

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
        minAspectForFit: 1.25,
        maxDistanceScale: 1.65,
        minControlDistance: 2.2,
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
    let phase = 0;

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

      phase = (phase + 0.012) % 1;
      tracer.position.copy(trajCurve.getPointAt(reduced ? 1 : phase));
      optBeacon.rotation.y += reduced ? 0 : 0.018;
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
  }, [result, liteMode]);

  if (fallback || liteMode) {
    return (
      <div className="rounded-lg border border-[#263C52] bg-[#0B1523] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-[#F3F0E9]">
            Objective Simplex &amp; KKT Summary (Lightweight View)
          </div>
          {!fallback && (
            <button
              type="button"
              onClick={() => setLiteMode(false)}
              className="rounded border border-[#C5A66A]/45 bg-[#16263A] px-2.5 py-1 text-[11px] font-mono text-[#C5A66A]"
            >
              Restore 3D Surface
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono tabular-nums">
          <div className="rounded border border-[#263C52] bg-[#101C2C] p-3">
            <div className="text-[#C5A66A]">Solver Method</div>
            <div className="text-[#F3F0E9] mt-1 font-sans">{result.kkt.solverMethod}</div>
          </div>
          <div className="rounded border border-[#263C52] bg-[#101C2C] p-3">
            <div className="text-emerald-400">Optimal Sharpe</div>
            <div className="text-[#F3F0E9] mt-1">{result.sharpeRatio.toFixed(3)} ({result.kkt.iterations} iters)</div>
          </div>
          <div className="rounded border border-[#263C52] bg-[#101C2C] p-3">
            <div className="text-[#D8DEE5]/80">KKT ||∇L||₂</div>
            <div className="text-[#F3F0E9] mt-1">{result.kkt.stationarityResidual.toExponential(2)}</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full overflow-hidden rounded-lg border border-[#263C52]/80 bg-[#0A1320]">
      <div className={`relative w-full ${heightClass} overflow-hidden`}>
        <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
        <button
          type="button"
          onClick={() => setLiteMode(true)}
          className="absolute top-2.5 right-2.5 z-10 rounded-md border border-[#263C52] bg-[#101C2C]/85 px-2.5 py-1 text-[10px] font-mono text-[#D8DEE5]/80 hover:border-[#C5A66A]"
        >
          Lite View
        </button>
      </div>
      <div className="border-t border-[#263C52]/80 bg-[#0C1624] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#D8DEE5]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-[#C5A66A]">◆ KKT Optimum</span>
          <span className="text-emerald-400">● Gradient Trajectory</span>
          <span className="text-[#D8DEE5]/75">Shaded: Feasible Simplex</span>
        </div>
        <span className="text-[#D8DEE5]/60 text-[10px]">Drag to orbit · Scroll to zoom</span>
      </div>
    </div>
  );
};
