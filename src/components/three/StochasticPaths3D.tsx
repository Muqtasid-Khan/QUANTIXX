import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { StochasticResult } from '../../types/quant';
import {
  attachResponsiveThreeViewport,
  createQuantStudioScene,
  disposeObjectTree,
  observeSceneVisibility,
  prefersReducedMotion,
  QUANT_COLORS,
  scheduleAfterDraw,
} from './threeUtils';

interface StochasticPaths3DProps {
  result: StochasticResult;
  heightClass?: string;
}

export const StochasticPaths3D: React.FC<StochasticPaths3DProps> = ({
  result,
  heightClass = 'h-[260px] sm:h-[340px]',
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
      (container.clientWidth || 640) / (container.clientHeight || 320),
      0.1,
      100
    );
    const baseCameraPos = new THREE.Vector3(3.2, 1.9, 3.6);
    camera.position.copy(baseCameraPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl && !reduced;
    controls.dampingFactor = 0.07;
    controls.autoRotate = !reduced;
    controls.autoRotateSpeed = 0.3 * profile.autoRotateFactor;

    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    const grid = new THREE.GridHelper(3.8, 10, QUANT_COLORS.deepBlue, 0x132033);
    grid.position.y = -1.15;
    worldGroup.add(grid);

    const maxPaths = profile.tier === 'mobile' ? 14 : 24;
    const paths = result.samplePaths.slice(0, maxPaths);
    const nPaths = paths.length;
    const nSteps = result.timeGrid.length;
    const targetPoints = profile.tier === 'mobile' ? 35 : 60;
    const stride = Math.max(1, Math.floor(nSteps / targetPoints));

    let minY = result.config.s0;
    let maxY = result.config.s0;
    paths.forEach((p) => {
      for (let i = 0; i < p.length; i += stride) {
        if (p[i] < minY) minY = p[i];
        if (p[i] > maxY) maxY = p[i];
      }
    });
    const spanY = Math.max(1e-4, maxY - minY);
    const maxT = Math.max(1e-4, result.timeGrid[nSteps - 1] ?? 1);

    const mapX = (t: number) => (t / maxT - 0.5) * 3.2;
    const mapY = (val: number) => ((val - minY) / spanY - 0.5) * 2.0;
    const mapZ = (pathIdx: number) => ((pathIdx / Math.max(1, nPaths - 1)) - 0.5) * 2.4;

    const sortedByEnd = paths
      .map((p, idx) => ({ p, end: p[p.length - 1], idx }))
      .sort((a, b) => a.end - b.end);

    sortedByEnd.forEach((item, rank) => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < nSteps; i += stride) {
        pts.push(new THREE.Vector3(mapX(result.timeGrid[i]), mapY(item.p[i]), mapZ(rank)));
      }
      pts.push(
        new THREE.Vector3(
          mapX(result.timeGrid[nSteps - 1]),
          mapY(item.p[nSteps - 1]),
          mapZ(rank)
        )
      );
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const quantile = rank / Math.max(1, nPaths - 1);
      const color =
        quantile > 0.75
          ? QUANT_COLORS.champagneGold
          : quantile > 0.25
          ? QUANT_COLORS.emerald
          : 0x60a5fa;
      worldGroup.add(
        new THREE.Line(
          geo,
          new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.65 })
        )
      );
    });

    const meanPts: THREE.Vector3[] = [];
    const meanStride = Math.max(1, Math.floor(result.percentileBands.length / 40));
    for (let i = 0; i < result.percentileBands.length; i += meanStride) {
      const b = result.percentileBands[i];
      meanPts.push(new THREE.Vector3(mapX(b.t), mapY(b.mean), 0));
    }
    const meanCurve = new THREE.CatmullRomCurve3(meanPts);
    worldGroup.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(meanCurve, Math.max(20, Math.round(40 * profile.segmentScale)), 0.025, 6, false),
        new THREE.MeshStandardMaterial({
          color: QUANT_COLORS.ivory,
          emissive: QUANT_COLORS.champagneGold,
          emissiveIntensity: 0.45,
          roughness: 0.2,
        })
      )
    );

    const cloudCap = Math.max(100, Math.round(280 * profile.particleScale));
    const cloudCount = Math.min(cloudCap, result.terminalPrices.length);
    const cloudPos = new Float32Array(cloudCount * 3);
    const cloudCol = new Float32Array(cloudCount * 3);
    const cGold = new THREE.Color(QUANT_COLORS.champagneGold);
    const cEm = new THREE.Color(QUANT_COLORS.emerald);
    const cBlue = new THREE.Color(0x60a5fa);
    const _c = new THREE.Color();

    for (let i = 0; i < cloudCount; i++) {
      const tp = result.terminalPrices[i];
      const zSpread = (((i * 37) % 100) / 100 - 0.5) * 2.3;
      cloudPos[i * 3] = 1.64;
      cloudPos[i * 3 + 1] = Math.max(-1.05, Math.min(1.05, mapY(tp)));
      cloudPos[i * 3 + 2] = zSpread;
      _c.copy(tp >= result.config.s0 * 1.15 ? cGold : tp >= result.config.s0 ? cEm : cBlue);
      cloudCol[i * 3] = _c.r;
      cloudCol[i * 3 + 1] = _c.g;
      cloudCol[i * 3 + 2] = _c.b;
    }

    const cloudGeo = new THREE.BufferGeometry();
    cloudGeo.setAttribute('position', new THREE.BufferAttribute(cloudPos, 3));
    cloudGeo.setAttribute('color', new THREE.BufferAttribute(cloudCol, 3));
    worldGroup.add(
      new THREE.Points(
        cloudGeo,
        new THREE.PointsMaterial({ size: 0.055, vertexColors: true, transparent: true, opacity: 0.85 })
      )
    );

    const tracer = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 12, 12),
      new THREE.MeshStandardMaterial({
        color: QUANT_COLORS.champagneGold,
        emissive: QUANT_COLORS.champagneGold,
        emissiveIntensity: 0.85,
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
        maxDistanceScale: 1.7,
        minControlDistance: 2.2,
        maxControlDistance: 8.5,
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

      phase = (phase + 0.008) % 1;
      tracer.position.copy(meanCurve.getPointAt(reduced ? 1 : phase));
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
    const terminalBand = result.percentileBands[result.percentileBands.length - 1];
    const p05Value = terminalBand ? terminalBand.p05 : result.summaryStats.meanTerminal;
    const p95Value = terminalBand ? terminalBand.p95 : result.summaryStats.meanTerminal;
    return (
      <div className="rounded-lg border border-[#263C52] bg-[#0B1523] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-[#F3F0E9]">
            Stochastic Quantile Envelope (Lightweight View)
          </div>
          {!fallback && (
            <button
              type="button"
              onClick={() => setLiteMode(false)}
              className="rounded border border-[#C5A66A]/45 bg-[#16263A] px-2.5 py-1 text-[11px] font-mono text-[#C5A66A]"
            >
              Restore 3D Cloud
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono tabular-nums">
          <div className="rounded border border-[#263C52] bg-[#101C2C] p-3">
            <div className="text-[#D8DEE5]/70">5th Percentile (Downside)</div>
            <div className="text-sky-400 mt-1">{p05Value.toFixed(2)}</div>
          </div>
          <div className="rounded border border-[#263C52] bg-[#101C2C] p-3">
            <div className="text-[#D8DEE5]/70">Median (P50)</div>
            <div className="text-emerald-400 mt-1">{result.summaryStats.medianTerminal.toFixed(2)}</div>
          </div>
          <div className="rounded border border-[#263C52] bg-[#101C2C] p-3">
            <div className="text-[#D8DEE5]/70">95th Percentile (Upside)</div>
            <div className="text-[#C5A66A] mt-1">{p95Value.toFixed(2)}</div>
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
          <span className="text-[#F3F0E9]">— Expected Mean Path</span>
          <span className="text-[#C5A66A]">● Upper Quantile Cloud</span>
          <span className="text-sky-400">● Downside Tail Cloud</span>
        </div>
        <span className="text-[#D8DEE5]/60 text-[10px]">Axes: Time × Price × Quantile</span>
      </div>
    </div>
  );
};
