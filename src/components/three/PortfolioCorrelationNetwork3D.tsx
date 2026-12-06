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

interface PortfolioCorrelationNetwork3DProps {
  portfolio: PortfolioMetrics;
  heightClass?: string;
}

export const PortfolioCorrelationNetwork3D: React.FC<PortfolioCorrelationNetwork3DProps> = ({
  portfolio,
  heightClass = 'h-[250px] sm:h-[320px]',
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [fallback, setFallback] = useState(false);
  const [liteMode, setLiteMode] = useState(false);
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(
    portfolio.symbols[0] ?? null
  );

  // Store material map + render callback so selecting a symbol never tears down WebGL
  const nodeMatMapRef = useRef<Map<string, THREE.MeshStandardMaterial>>(new Map());
  const renderOnceRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    nodeMatMapRef.current.forEach((mat, sym) => {
      const isSelected = sym === selectedSymbol;
      mat.color.setHex(isSelected ? QUANT_COLORS.champagneGold : QUANT_COLORS.ivory);
      mat.emissive.setHex(isSelected ? QUANT_COLORS.champagneGold : QUANT_COLORS.deepBlue);
      mat.emissiveIntensity = isSelected ? 0.65 : 0.25;
      mat.needsUpdate = true;
    });
    renderOnceRef.current?.();
  }, [selectedSymbol]);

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
    const baseCameraPos = new THREE.Vector3(0, 1.85, 4.5);
    camera.position.copy(baseCameraPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl && !reduced;
    controls.dampingFactor = 0.07;
    controls.autoRotate = !reduced;
    controls.autoRotateSpeed = 0.4 * profile.autoRotateFactor;

    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    const n = portfolio.symbols.length;
    const rets = portfolio.assetStats.map((a) => a.annualReturn);
    const minR = Math.min(...rets);
    const maxR = Math.max(minR + 0.05, Math.max(...rets));

    const nodePositions: THREE.Vector3[] = portfolio.symbols.map((_, i) => {
      const angle = (i / Math.max(1, n)) * Math.PI * 2;
      const beta = portfolio.assetStats[i]?.beta ?? 1;
      const radius = 1.25 + (beta - 0.8) * 0.45;
      const y = ((rets[i] - minR) / (maxR - minR) - 0.5) * 1.4;
      return new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    });

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const rho = portfolio.corrMatrix[i]?.[j] ?? 0;
        const absRho = Math.abs(rho);
        if (absRho < 0.15) continue;
        const p1 = nodePositions[i];
        const p2 = nodePositions[j];
        const dir = new THREE.Vector3().subVectors(p2, p1);
        const len = dir.length();
        const cylGeo = new THREE.CylinderGeometry(
          0.008 + absRho * 0.018,
          0.008 + absRho * 0.018,
          len,
          5
        );
        const color =
          rho >= 0.55
            ? QUANT_COLORS.champagneGold
            : rho >= 0.25
            ? QUANT_COLORS.emerald
            : QUANT_COLORS.deepBlue;
        const mat = new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: absRho * 0.35,
          transparent: true,
          opacity: 0.35 + absRho * 0.5,
          roughness: 0.4,
        });
        const edge = new THREE.Mesh(cylGeo, mat);
        edge.position.copy(p1).addScaledVector(dir, 0.5);
        edge.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        worldGroup.add(edge);
      }
    }

    const clickableNodes: THREE.Mesh[] = [];
    const sphereSeg = Math.max(12, Math.round(20 * profile.segmentScale));
    const matMap = new Map<string, THREE.MeshStandardMaterial>();
    portfolio.symbols.forEach((sym, i) => {
      const weight = Math.max(0.02, portfolio.weights[i] ?? 0.1);
      const r = 0.08 + Math.sqrt(weight) * 0.18;
      const isSelected = sym === selectedSymbol;
      const mat = new THREE.MeshStandardMaterial({
        color: isSelected ? QUANT_COLORS.champagneGold : QUANT_COLORS.ivory,
        emissive: isSelected ? QUANT_COLORS.champagneGold : QUANT_COLORS.deepBlue,
        emissiveIntensity: isSelected ? 0.65 : 0.25,
        metalness: 0.65,
        roughness: 0.25,
      });
      matMap.set(sym, mat);
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, sphereSeg, sphereSeg), mat);
      mesh.position.copy(nodePositions[i]);
      mesh.userData = { symbol: sym };
      clickableNodes.push(mesh);
      worldGroup.add(mesh);
    });
    nodeMatMapRef.current = matMap;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerDown = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableNodes, false);
      if (hits.length > 0 && hits[0].object.userData.symbol) {
        setSelectedSymbol(String(hits[0].object.userData.symbol));
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setFallback(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const renderOnce = () => {
      controls.update();
      renderer.render(scene, camera);
    };
    renderOnceRef.current = renderOnce;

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
      renderOnce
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
      renderOnceRef.current = null;
      nodeMatMapRef.current = new Map();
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
  }, [portfolio, liteMode]);

  const activeStat =
    portfolio.assetStats.find((a) => a.symbol === selectedSymbol) ?? portfolio.assetStats[0];
  const activeIdx = portfolio.symbols.findIndex((s) => s === activeStat?.symbol);
  const activeWeight = activeIdx >= 0 ? portfolio.weights[activeIdx] : 0;

  if (fallback || liteMode) {
    return (
      <div className="rounded-lg border border-[#263C52] bg-[#0B1523] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-[#F3F0E9]">
            Asset Weight &amp; Beta Network (Lightweight View)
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
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs font-mono tabular-nums">
          {portfolio.assetStats.map((a, idx) => (
            <div key={a.symbol} className="rounded border border-[#263C52] bg-[#101C2C] p-2.5">
              <div className="text-[#C5A66A] font-semibold">{a.symbol}</div>
              <div className="text-[11px] text-[#D8DEE5]/80">
                W {(portfolio.weights[idx] * 100).toFixed(1)}% · β {a.beta.toFixed(2)}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full overflow-hidden rounded-lg border border-[#263C52]/80 bg-[#0A1320]">
      {activeStat && (
        <div className="border-b border-[#263C52]/80 bg-[#0C1624] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
          <div className="min-w-0 truncate">
            <span className="text-[#C5A66A] font-semibold">
              {activeStat.symbol} · {activeStat.sector}
            </span>
            <span className="mx-2 text-slate-500">·</span>
            <span className="text-[#D8DEE5] tabular-nums">
              Wt {(activeWeight * 100).toFixed(1)}% · β {activeStat.beta.toFixed(2)} · E[R]{' '}
              {(activeStat.annualReturn * 100).toFixed(1)}%
            </span>
          </div>
          <button
            type="button"
            onClick={() => setLiteMode(true)}
            className="rounded border border-[#263C52] bg-[#101C2C] px-2 py-0.5 text-[10px] text-[#D8DEE5]/80 hover:border-[#C5A66A] shrink-0"
          >
            Lite View
          </button>
        </div>
      )}

      <div className={`relative w-full ${heightClass} overflow-hidden`}>
        <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
      </div>

      <div className="border-t border-[#263C52]/80 bg-[#0C1624] px-3 py-2 space-y-2">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {portfolio.symbols.map((sym) => (
            <button
              key={sym}
              type="button"
              onClick={() => setSelectedSymbol(sym)}
              className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-mono transition-colors ${
                sym === activeStat?.symbol
                  ? 'bg-[#C5A66A] text-[#101C2C] font-semibold'
                  : 'border border-[#263C52] bg-[#0B1523] text-[#D8DEE5]/75 hover:text-[#F3F0E9]'
              }`}
            >
              {sym}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-[#D8DEE5]/80">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-[#C5A66A]">— High Corr (&gt;0.55)</span>
            <span className="text-emerald-400">— Moderate Link</span>
            <span>Node Size = Allocation</span>
          </div>
          <span className="text-[#D8DEE5]/60">Tap sphere or ticker</span>
        </div>
      </div>
    </div>
  );
};
