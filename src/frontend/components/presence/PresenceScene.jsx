"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { useRef, useSyncExternalStore } from "react";
import * as THREE from "three";
import RudraCore from "./RudraCore";

const MAX_PARALLAX_RAD = 0.12;

function subscribeReducedMotion(callback) {
  if (typeof window === "undefined") return () => {};
  const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  mediaQuery.addEventListener("change", callback);
  return () => mediaQuery.removeEventListener("change", callback);
}

function getReducedMotionSnapshot() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function getReducedMotionServerSnapshot() {
  return false;
}

function ParallaxRig({ reducedMotion, children }) {
  const rigRef = useRef(null);

  useFrame((frameState, delta) => {
    const group = rigRef.current;
    if (!group) return;

    const targetX = reducedMotion
      ? 0
      : THREE.MathUtils.clamp(-frameState.pointer.y * MAX_PARALLAX_RAD, -MAX_PARALLAX_RAD, MAX_PARALLAX_RAD);
    const targetY = reducedMotion
      ? 0
      : THREE.MathUtils.clamp(frameState.pointer.x * MAX_PARALLAX_RAD, -MAX_PARALLAX_RAD, MAX_PARALLAX_RAD);

    const smoothFactor = Math.min(1, delta * 4.5);
    group.rotation.x = THREE.MathUtils.lerp(group.rotation.x, targetX, smoothFactor);
    group.rotation.y = THREE.MathUtils.lerp(group.rotation.y, targetY, smoothFactor);
  });

  return <group ref={rigRef}>{children}</group>;
}

/**
 * PresenceScene — React Three Fiber Canvas boundary.
 * Renders the 3D visual engine behind the DOM UI HUD with subtle pointer parallax.
 */
export default function PresenceScene({ state }) {
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot
  );

  return (
    <div className="absolute inset-0 z-0 pointer-events-none">
      <Canvas
        camera={{ position: [0, 0, 9], fov: 45 }}
        gl={{ alpha: true, antialias: true }}
        eventSource={typeof window !== "undefined" ? window.document.body : undefined}
        eventPrefix="client"
      >
        <ambientLight intensity={0.18} />

        <ParallaxRig reducedMotion={reducedMotion}>
          <RudraCore state={state} reducedMotion={reducedMotion} />
        </ParallaxRig>
      </Canvas>
    </div>
  );
}
