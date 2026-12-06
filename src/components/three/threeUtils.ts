import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export type DeviceRenderTier = 'mobile' | 'tablet' | 'desktop';

export interface DeviceRenderProfile {
  tier: DeviceRenderTier;
  isCoarsePointer: boolean;
  isLowEndDevice: boolean;
  pixelRatioCap: number;
  segmentScale: number;
  particleScale: number;
  targetFps: number;
  autoRotateFactor: number;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function getDeviceRenderProfile(isSoftwareGl = false): DeviceRenderProfile {
  if (typeof window === 'undefined') {
    return {
      tier: 'desktop',
      isCoarsePointer: false,
      isLowEndDevice: false,
      pixelRatioCap: 1.5,
      segmentScale: 1,
      particleScale: 1,
      targetFps: 60,
      autoRotateFactor: 1,
    };
  }

  const w = window.innerWidth;
  const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;
  const cores = navigator.hardwareConcurrency || 4;
  const deviceMemory = (navigator as { deviceMemory?: number }).deviceMemory ?? 4;
  const isLowEndDevice = isSoftwareGl || cores <= 4 || deviceMemory <= 4;

  let tier: DeviceRenderTier = 'desktop';
  if (w < 640 || (isCoarsePointer && w < 768)) {
    tier = 'mobile';
  } else if (w < 1024 || isCoarsePointer) {
    tier = 'tablet';
  }

  if (tier === 'mobile') {
    return {
      tier,
      isCoarsePointer,
      isLowEndDevice,
      pixelRatioCap: isSoftwareGl || isLowEndDevice ? 1 : 1.35,
      segmentScale: 0.55,
      particleScale: 0.45,
      targetFps: isSoftwareGl ? 18 : 30,
      autoRotateFactor: 0.85,
    };
  }

  if (tier === 'tablet') {
    return {
      tier,
      isCoarsePointer,
      isLowEndDevice,
      pixelRatioCap: isSoftwareGl ? 1 : 1.5,
      segmentScale: 0.78,
      particleScale: 0.7,
      targetFps: isSoftwareGl ? 20 : 45,
      autoRotateFactor: 0.92,
    };
  }

  return {
    tier,
    isCoarsePointer,
    isLowEndDevice,
    pixelRatioCap: isSoftwareGl ? 1 : 2,
    segmentScale: 1,
    particleScale: 1,
    targetFps: isSoftwareGl ? 24 : 60,
    autoRotateFactor: 1,
  };
}

export function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export interface QuantRendererSetup {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  isSoftwareGl: boolean;
  profile: DeviceRenderProfile;
  disposeEnvironment: () => void;
}

export function createQuantStudioScene(
  container: HTMLElement,
  alpha = true
): QuantRendererSetup | null {
  const isSoftwareGl = detectSoftwareWebGL();
  const profile = getDeviceRenderProfile(isSoftwareGl);

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl && !profile.isLowEndDevice,
      alpha,
      powerPreference: profile.tier === 'mobile' ? 'default' : 'high-performance',
    });
  } catch {
    return null;
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, profile.pixelRatioCap));
  const initW = Math.max(240, container.clientWidth || 600);
  const initH = Math.max(180, container.clientHeight || 360);
  renderer.setSize(initW, initH);
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.maxWidth = '100%';

  container.innerHTML = '';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();

  // Studio environment reflection via PMREM RoomEnvironment (skip extra shader cost on low-end mobile software GL)
  let envTarget: THREE.WebGLRenderTarget | null = null;
  if (!isSoftwareGl || profile.tier === 'desktop') {
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();
  }

  // Balanced 3-point institutional lighting (warm champagne key + cool navy hemisphere + emerald rim)
  const hemi = new THREE.HemisphereLight(0x88b4e6, 0x0a221c, envTarget ? 0.85 : 1.15);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xf6e2b3, envTarget ? 1.9 : 2.1);
  keyLight.position.set(6, 7, 6);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x10b981, 1.25);
  rimLight.position.set(-6, -2, -5);
  scene.add(rimLight);

  const disposeEnvironment = () => {
    envTarget?.dispose();
  };

  return { renderer, scene, isSoftwareGl, profile, disposeEnvironment };
}

export interface ResponsiveCameraConfig {
  baseFov: number;
  basePosition: THREE.Vector3;
  target?: THREE.Vector3;
  minAspectForFit?: number;
  maxDistanceScale?: number;
  minControlDistance?: number;
  maxControlDistance?: number;
}

/**
 * Keeps Three.js canvas synchronized with parent container dimensions via ResizeObserver,
 * updates DPR cleanly, and pulls camera back proportionally on narrow portrait viewports
 * so 3D scenes never clip horizontally or overflow.
 */
export function attachResponsiveThreeViewport(
  container: HTMLElement,
  renderer: THREE.WebGLRenderer,
  camera: THREE.PerspectiveCamera,
  controls: OrbitControls,
  profile: DeviceRenderProfile,
  camConfig: ResponsiveCameraConfig,
  onAfterResize?: () => void
): () => void {
  const target = camConfig.target ?? new THREE.Vector3(0, 0, 0);
  const baseOffset = camConfig.basePosition.clone().sub(target);
  const baseDist = Math.max(0.5, baseOffset.length());
  const baseDir = baseOffset.clone().normalize();
  const minAspect = camConfig.minAspectForFit ?? 1.2;
  const maxScale = camConfig.maxDistanceScale ?? 1.95;

  // Preserve vertical page scrolling on touch devices while keeping horizontal 3D drag smooth
  if (profile.isCoarsePointer) {
    renderer.domElement.style.touchAction = 'pan-y';
  }

  let lastAppliedAspect = -1;

  const updateViewport = () => {
    const w = Math.max(200, container.clientWidth || 600);
    const h = Math.max(160, container.clientHeight || 320);
    const aspect = w / h;

    const nextProfile = getDeviceRenderProfile(profile.isLowEndDevice);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, nextProfile.pixelRatioCap));
    renderer.setSize(w, h, false);

    camera.aspect = aspect;

    // Pull camera slightly further back and widen FOV slightly on narrow/portrait containers
    const ratio = aspect < minAspect ? minAspect / Math.max(0.45, aspect) : 1;
    const distScale = Math.min(maxScale, Math.max(1, Math.pow(ratio, 0.72)));
    const fovBoost = aspect < minAspect ? Math.min(8, (ratio - 1) * 7) : 0;
    camera.fov = camConfig.baseFov + fovBoost;
    camera.updateProjectionMatrix();

    // Only re-adjust camera distance when container aspect category shifts significantly (don't fight user drag)
    if (lastAppliedAspect < 0 || Math.abs(lastAppliedAspect - aspect) > 0.08) {
      lastAppliedAspect = aspect;
      const desiredDist = baseDist * distScale;
      const currentOffset = camera.position.clone().sub(target);
      const currentDir = currentOffset.lengthSq() > 1e-4 ? currentOffset.normalize() : baseDir;
      camera.position.copy(target).addScaledVector(currentDir, desiredDist);

      if (camConfig.minControlDistance !== undefined) {
        controls.minDistance = camConfig.minControlDistance * distScale;
      }
      if (camConfig.maxControlDistance !== undefined) {
        controls.maxDistance = camConfig.maxControlDistance * Math.max(1.15, distScale);
      }
      controls.update();
    }

    onAfterResize?.();
  };

  updateViewport();

  let resizeObserver: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      updateViewport();
    });
    resizeObserver.observe(container);
  }
  window.addEventListener('resize', updateViewport);

  return () => {
    resizeObserver?.disconnect();
    window.removeEventListener('resize', updateViewport);
  };
}

/**
 * Pauses 3D animation loops when the canvas is scrolled off-screen or the browser tab is hidden.
 */
export function observeSceneVisibility(
  container: HTMLElement,
  onVisibilityChange: (visible: boolean) => void
): { isVisible: () => boolean; cleanup: () => void } {
  let inViewport = true;
  let tabVisible = typeof document === 'undefined' ? true : document.visibilityState !== 'hidden';

  const emit = () => onVisibilityChange(inViewport && tabVisible);

  let observer: IntersectionObserver | null = null;
  if (typeof IntersectionObserver !== 'undefined') {
    observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        const next = entry.isIntersecting || entry.intersectionRatio > 0;
        if (next !== inViewport) {
          inViewport = next;
          emit();
        }
      },
      { threshold: 0.02, rootMargin: '60px' }
    );
    observer.observe(container);
  }

  const onDocVis = () => {
    const next = document.visibilityState !== 'hidden';
    if (next !== tabVisible) {
      tabVisible = next;
      emit();
    }
  };
  document.addEventListener('visibilitychange', onDocVis);

  return {
    isVisible: () => inViewport && tabVisible,
    cleanup: () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', onDocVis);
    },
  };
}

/**
 * Software-WebGL safe post-draw fence callback to prevent starving CPU frames.
 */
export function scheduleAfterDraw(
  renderer: THREE.WebGLRenderer,
  callback: () => void,
  setTimer: (id: number) => void,
  delayMs = 64
) {
  try {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          setTimer(window.setTimeout(poll, 8));
        } else {
          if (sync) gl.deleteSync(sync);
          setTimer(window.setTimeout(callback, delayMs));
        }
      };
      setTimer(window.setTimeout(poll, 8));
      return;
    }
  } catch {
    // Fallback if WebGL1 context without fenceSync
  }
  setTimer(window.setTimeout(callback, Math.max(72, delayMs)));
}

export function disposeObjectTree(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => m.dispose());
    }
  });
}

export const QUANT_COLORS = {
  obsidian: 0x0b1420,
  midnightNavy: 0x101c2c,
  deepBlue: 0x263c52,
  deepForest: 0x14332d,
  champagneGold: 0xc5a66a,
  platinumSilver: 0xd8dee5,
  warmBronze: 0xb8924a,
  emerald: 0x10b981,
  ivory: 0xf3f0e9,
};
