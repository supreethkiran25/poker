import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { GamePublicState } from '@poker/shared';

const FELT_COLORS: Record<string, { felt: number; rail: number; trim: number }> = {
  classic: { felt: 0x164a38, rail: 0x261d17, trim: 0xb89658 },
  midnight: { felt: 0x162d4d, rail: 0x1a202c, trim: 0x7b93b5 },
  burgundy: { felt: 0x4d1822, rail: 0x2b1917, trim: 0xc2956e },
  charcoal: { felt: 0x23272a, rail: 0x16181a, trim: 0x8a939e },
};

export function Table3DScene({ game, feltTheme = 'classic' }: { game: GamePublicState; feltTheme?: string }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const potGroupRef = useRef<THREE.Group | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      return; // Graceful fallback if WebGL is unavailable
    }

    const palette = FELT_COLORS[feltTheme] ?? FELT_COLORS.classic;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 500;
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // Elevated 3/4 perspective camera
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 7.2, 6.4);
    camera.lookAt(0, 0, 0);

    // Warm club lighting
    const ambient = new THREE.AmbientLight(0xfff4e0, 0.65);
    scene.add(ambient);

    const spot = new THREE.SpotLight(0xffe8c2, 2.2, 30, Math.PI / 4, 0.45, 1.2);
    spot.position.set(0, 10, 2);
    spot.castShadow = true;
    spot.shadow.mapSize.set(1024, 1024);
    scene.add(spot);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.35);
    rimLight.position.set(-5, 4, -6);
    scene.add(rimLight);

    // Lounge floor
    const floorGeo = new THREE.PlaneGeometry(30, 30);
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x0d1210, roughness: 0.9, metalness: 0.05 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.85;
    floor.receiveShadow = true;
    scene.add(floor);

    // Table group (oval scaled)
    const tableGroup = new THREE.Group();
    tableGroup.scale.set(1.48, 1, 0.92);
    scene.add(tableGroup);

    // Felt surface
    const feltGeo = new THREE.CylinderGeometry(3.2, 3.2, 0.18, 64);
    const feltMat = new THREE.MeshStandardMaterial({ color: palette.felt, roughness: 0.85, metalness: 0.04 });
    const felt = new THREE.Mesh(feltGeo, feltMat);
    felt.receiveShadow = true;
    tableGroup.add(felt);

    // Padded leather outer rail
    const railGeo = new THREE.TorusGeometry(3.25, 0.24, 20, 64);
    const railMat = new THREE.MeshStandardMaterial({ color: palette.rail, roughness: 0.42, metalness: 0.15 });
    const rail = new THREE.Mesh(railGeo, railMat);
    rail.rotation.x = Math.PI / 2;
    rail.position.y = 0.08;
    rail.castShadow = true;
    rail.receiveShadow = true;
    tableGroup.add(rail);

    // Brass inner trim
    const trimGeo = new THREE.TorusGeometry(2.96, 0.035, 12, 64);
    const trimMat = new THREE.MeshStandardMaterial({ color: palette.trim, roughness: 0.28, metalness: 0.78 });
    const trim = new THREE.Mesh(trimGeo, trimMat);
    trim.rotation.x = Math.PI / 2;
    trim.position.y = 0.1;
    tableGroup.add(trim);

    // Central 3D chip pot group
    const potGroup = new THREE.Group();
    potGroup.position.set(0, 0.11, 0.25);
    scene.add(potGroup);
    potGroupRef.current = potGroup;

    let rafId = 0;
    const renderScene = () => {
      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(renderScene);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 500;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderScene();
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [feltTheme]);

  // Update 3D chip stacks in pot when game.pot changes
  useEffect(() => {
    const potGroup = potGroupRef.current;
    if (!potGroup) return;
    while (potGroup.children.length > 0) {
      potGroup.remove(potGroup.children[0]);
    }
    if (game.pot <= 0) return;

    const stackCount = game.pot >= 1000 ? 4 : game.pot >= 300 ? 3 : game.pot >= 100 ? 2 : 1;
    const chipColors = [0xeab308, 0xdc2626, 0x10b981, 0xf8fafc];
    const chipGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.032, 20);

    for (let s = 0; s < stackCount; s++) {
      const chipsInStack = Math.min(6, 2 + Math.floor(game.pot / (150 * (s + 1))));
      const mat = new THREE.MeshStandardMaterial({ color: chipColors[s % chipColors.length], roughness: 0.35, metalness: 0.25 });
      for (let c = 0; c < chipsInStack; c++) {
        const chip = new THREE.Mesh(chipGeo, mat);
        chip.position.set((s - (stackCount - 1) / 2) * 0.32, c * 0.034, (s % 2) * 0.12);
        chip.castShadow = true;
        potGroup.add(chip);
      }
    }
  }, [game.pot]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: -1,
        pointerEvents: 'none',
        overflow: 'hidden',
      }}
    />
  );
}
