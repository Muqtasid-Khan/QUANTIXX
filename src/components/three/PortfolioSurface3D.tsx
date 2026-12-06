import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { PortfolioMetrics } from '../../types/quant';
import {
  attachResponsiveThreeViewport,
  createQuantStudioScene,
  disposeObjectTree,
  observeSceneVisibility,
  prefersReducedMotion,
  QUANT_COLORS,
  scheduleAfterDraw,
} from './threeUtils';

interface PortfolioSurface3DProps {
  portfolio: PortfolioMetrics;
  riskFreeRate: number;
  heightClass?: string;
}

export const PortfolioSurface3D: React.FC<PortfolioSurface3DProps> = ({
  portfolio,
  riskFreeRate,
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
    const baseCameraPos = new THREE.Vector3(3.4, 2.3, 3.8);
    camera.position.copy(baseCameraPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl && !reduced;
    controls.dampingFactor = 0.07;
    controls.autoRotate = !reduced;
    controls.autoRotateSpeed = 0.35 * profile.autoRotateFactor;

    const vols = [
      ...portfolio.efficientFrontier.map((p) => p.volatility),
      ...portfolio.assetStats.map((a) => a.annualVolatility),
      portfolio.volatility,
    ];
    const rets = [
      ...portfolio.efficientFrontier.map((p) => p.expectedReturn),
      ...portfolio.assetStats.map((a) => a.annualReturn),
      portfolio.expectedReturn,
    ];
    const minV = Math.max(0.02, Math.min(...vols) * 0.85);
    const maxV = Math.max(minV + 0.05, Math.max(...vols) * 1.1);
    const minR = Math.min(...rets) - 0.03;
    const maxR = Math.max(minR + 0.05, Math.max(...rets) + 0.04);

    const mapX = (vol: number) => ((vol - minV) / (maxV - minV) - 0.5) * 3.0;
    const mapY = (ret: number) => ((ret - minR) / (maxR - minR) - 0.5) * 2.2;
    const mapZ = (beta: number) => Math.max(-1.4, Math.min(1.4, (beta - 1.0) * 1.4));

    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    const grid = new THREE.GridHelper(3.6, 10, 0x2c3e55, 0x131d2e);
    grid.position.y = -1.25;
    worldGroup.add(grid);

    const segU = Math.max(14, Math.round(26 * profile.segmentScale));
    const segV = segU;
    const positions: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const cLow = new THREE.Color(QUANT_COLORS.deepForest);
    const cMid = new THREE.Color(QUANT_COLORS.emerald);
    const cHigh = new THREE.Color(QUANT_COLORS.champagneGold);
    const _col = new THREE.Color();

    for (let i = 0; i <= segU; i++) {
      const u = i / segU;
      const vol = minV + u * (maxV - minV);
      for (let j = 0; j <= segV; j++) {
        const v = j / segV;
        const beta = 0.5 + v * 1.0;
        const frontierMaxR =
          riskFreeRate +
          portfolio.tangency.sharpeRatio * vol -
          0.35 * Math.pow(beta - portfolio.portfolioBeta, 2) * 0.15;
        const clampedR = Math.min(maxR, Math.max(minR, frontierMaxR));
        const sharpeNorm = Math.min(1, Math.max(0, (clampedR - riskFreeRate) / Math.max(0.04, vol) / 1.5));

        positions.push(mapX(vol), mapY(clampedR) - 0.15, mapZ(beta));
        if (sharpeNorm < 0.5) _col.copy(cLow).lerp(cMid, sharpeNorm * 2);
        else _col.copy(cMid).lerp(cHigh, (sharpeNorm - 0.5) * 2);
        colors.push(_col.r, _col.g, _col.b);
      }
    }
    for (let i = 0; i < segU; i++) {
      for (let j = 0; j < segV; j++) {
        const a = i * (segV + 1) + j;
        const b = a + segV + 1;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }

    const surfGeo = new THREE.BufferGeometry();
    surfGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    surfGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    surfGeo.setIndex(indices);
    surfGeo.computeVertexNormals();

    worldGroup.add(
      new THREE.Mesh(
        surfGeo,
        new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.45,
          metalness: 0.25,
          transparent: true,
          opacity: 0.62,
          side: THREE.DoubleSide,
        })
      )
    );

    const frontierPts = portfolio.efficientFrontier.map((pt) => {
      const avgBeta = pt.weights.reduce(
        (acc, w, idx) => acc + w * (portfolio.assetStats[idx]?.beta ?? 1),
        0
      );
      return new THREE.Vector3(mapX(pt.volatility), mapY(pt.expectedReturn), mapZ(avgBeta));
    });
    if (frontierPts.length >= 2) {
      const fCurve = new THREE.CatmullRomCurve3(frontierPts);
      const tubeSegs = Math.max(24, Math.round(48 * profile.segmentScale));
      worldGroup.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(fCurve, tubeSegs, 0.025, 6, false),
          new THREE.MeshStandardMaterial({
            color: QUANT_COLORS.champagneGold,
            metalness: 0.85,
            roughness: 0.2,
          })
        )
      );
    }

    const assetGeo = new THREE.SphereGeometry(0.055, 12, 12);
    const assetMat = new THREE.MeshStandardMaterial({
      color: QUANT_COLORS.ivory,
      metalness: 0.4,
      roughness: 0.3,
    });
    portfolio.assetStats.forEach((a) => {
      const m = new THREE.Mesh(assetGeo, assetMat);
      m.position.set(mapX(a.annualVolatility), mapY(a.annualReturn), mapZ(a.beta));
      worldGroup.add(m);
    });

    const activeBeacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.095, 16, 16),
      new THREE.MeshStandardMaterial({
        color: QUANT_COLORS.emerald,
        emissive: QUANT_COLORS.emerald,
        emissiveIntensity: 0.75,
        roughness: 0.2,
      })
    );
    activeBeacon.position.set(
      mapX(portfolio.volatility),
      mapY(portfolio.expectedReturn),
      mapZ(portfolio.portfolioBeta)
    );
    worldGroup.add(activeBeacon);

    const tanBeta = portfolio.tangency.weights.reduce(
      (acc, w, idx) => acc + w * (portfolio.assetStats[idx]?.beta ?? 1),
      0
    );
    const tanBeacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.095, 0),
      new THREE.MeshStandardMaterial({
        color: QUANT_COLORS.champagneGold,
        emissive: QUANT_COLORS.champagneGold,
        emissiveIntensity: 0.65,
        metalness: 0.8,
        roughness: 0.2,
      })
    );
    tanBeacon.position.set(
      mapX(portfolio.tangency.volatility),
      mapY(portfolio.tangency.expectedReturn),
      mapZ(tanBeta)
    );
    worldGroup.add(tanBeacon);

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
        minControlDistance: 2.4,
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
  }, [portfolio, riskFreeRate, liteMode]);

  if (fallback || liteMode) {
    return (
      <div className="rounded-lg border border-slate-800 bg-[#090F1A] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-[#F3F0E9]">
            Risk–Return–Beta Manifold Summary (Lightweight View)
          </div>
          {!fallback && (
            <button
              type="button"
              onClick={() => setLiteMode(false)}
              className="rounded border border-[#C5A66A]/45 bg-[#16263A] px-2.5 py-1 text-[11px] font-mono text-[#C5A66A]"
            >
              Restore 3D Manifold
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono tabular-nums">
          <div className="rounded border border-slate-800 bg-[#0B1523] p-3">
            <div className="text-emerald-400">● Active Portfolio</div>
            <div className="text-slate-200 mt-1">
              σ {(portfolio.volatility * 100).toFixed(2)}% · E[R] {(portfolio.expectedReturn * 100).toFixed(2)}% · β {portfolio.portfolioBeta.toFixed(2)}
            </div>
          </div>
          <div className="rounded border border-slate-800 bg-[#0B1523] p-3">
            <div className="text-[#D4AF37]">◆ Tangency (Max Sharpe)</div>
            <div className="text-slate-200 mt-1">
              σ {(portfolio.tangency.volatility * 100).toFixed(2)}% · E[R] {(portfolio.tangency.expectedReturn * 100).toFixed(2)}% · SR {portfolio.tangency.sharpeRatio.toFixed(2)}
            </div>
          </div>
          <div className="rounded border border-slate-800 bg-[#0B1523] p-3">
            <div className="text-sky-300">◆ GMVP</div>
            <div className="text-slate-200 mt-1">
              σ {(portfolio.gmvp.volatility * 100).toFixed(2)}% · E[R] {(portfolio.gmvp.expectedReturn * 100).toFixed(2)}%
            </div>
          </div>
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
      <div className="border-t border-slate-800/80 bg-[#0A101C] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-300">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-emerald-400">● Active Portfolio</span>
          <span className="text-[#D4AF37]">◆ Tangency & Frontier</span>
          <span className="text-slate-300">● Equities (σ, E[R], β)</span>
        </div>
        <span className="text-slate-500 text-[10px]">Drag to orbit 3D manifold</span>
      </div>
    </div>
  );
};
