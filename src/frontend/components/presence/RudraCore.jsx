"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import OrbitalRings from "./OrbitalRings";
import PresenceParticles from "./PresenceParticles";
import NeuralNetwork from "./NeuralNetwork";
import RadialEnergy from "./RadialEnergy";

import { presenceAudioAnalyzer } from "@frontend/lib/presenceAudio";

export const STATE_COLORS = {
  idle: "#fe7b2b",
  listening: "#22d3ee",
  thinking: "#a855f7",
  speaking: "#fbbf24",
  error: "#ef4444",
};

const TARGET_COLOR_MAP = {
  idle: new THREE.Color(STATE_COLORS.idle),
  listening: new THREE.Color(STATE_COLORS.listening),
  thinking: new THREE.Color(STATE_COLORS.thinking),
  speaking: new THREE.Color(STATE_COLORS.speaking),
  error: new THREE.Color(STATE_COLORS.error),
};

const HOT_WHITE = new THREE.Color("#ffffff");

export default function RudraCore({ state, reducedMotion }) {
  const coreGroupRef = useRef(null);
  const innerMeshRef = useRef(null);
  const wireframeRef = useRef(null);
  const materialRef = useRef(null);
  const innerMaterialRef = useRef(null);
  const lightRef = useRef(null);

  // State interpolation variables
  const currentColor = useRef(new THREE.Color(STATE_COLORS.idle));
  const targetScale = useRef(1);

  // Smooth continuous phase clock that never resets on state changes
  const timeRef = useRef(0);

  useFrame((_, delta) => {
    const speed = reducedMotion ? 0.1 : 1;
    timeRef.current += delta * speed;
    const time = timeRef.current;

    // Update audio analysis once per frame
    const audioData = presenceAudioAnalyzer.update();
    const isSpeaking = state === "speaking";

    // 1. Base Core Rotation
    if (coreGroupRef.current) {
      coreGroupRef.current.rotation.y += delta * 0.15 * speed;
      coreGroupRef.current.rotation.x = Math.sin(time * 0.5) * 0.05;
    }

    if (wireframeRef.current) {
      wireframeRef.current.rotation.y -= delta * 0.2 * speed;
      wireframeRef.current.rotation.z += delta * 0.1 * speed;
    }

    // 2. State-Reactive Animation Parameters
    let targetS = 1;
    let pulseSpeed = 1;
    let baseLightIntensity = 2.5;

    // Audio multipliers
    let audioScaleMod = 0;
    let audioLightMod = 0;

    if (state === "listening") {
      targetS = 1.05;
      pulseSpeed = 2.2;
      baseLightIntensity = 3.2;
    } else if (state === "thinking") {
      targetS = 1.1;
      pulseSpeed = 4;
      baseLightIntensity = 4.2;
    } else if (isSpeaking) {
      targetS = 1.02;
      pulseSpeed = 3;
      baseLightIntensity = 3.2;

      if (!reducedMotion) {
        audioScaleMod = audioData.audioLevel * 0.16 + audioData.bass * 0.12;
        audioLightMod = audioData.audioLevel * 2.2;
      }
    } else if (state === "error") {
      targetS = 0.94;
      pulseSpeed = 0;
      baseLightIntensity = 1.2;
    }

    // 3. Interpolate Scale & Color
    targetScale.current = THREE.MathUtils.lerp(targetScale.current, targetS + audioScaleMod, delta * 3.5);
    if (coreGroupRef.current) {
      coreGroupRef.current.scale.setScalar(targetScale.current);
    }

    const targetColor = TARGET_COLOR_MAP[state] || TARGET_COLOR_MAP.idle;
    currentColor.current.lerp(targetColor, delta * 3.0);

    // Procedural pulse (disabled when reduced motion or error)
    const pulse = reducedMotion || state === "error" ? 0 : Math.sin(time * pulseSpeed) * 0.2;

    // 4. Apply to Materials and Lights
    if (materialRef.current) {
      materialRef.current.color.copy(currentColor.current);
      materialRef.current.opacity = (state === "error" ? 0.2 : 0.45) + pulse * 0.45;
    }

    // Keep the innermost nucleus hot white (#ffffff) with subtle warmth
    if (innerMaterialRef.current) {
      innerMaterialRef.current.color.lerpColors(
        HOT_WHITE,
        currentColor.current,
        isSpeaking ? 0.08 : 0.18
      );
      innerMaterialRef.current.opacity = state === "error" ? 0.8 : 1.0;
    }

    if (innerMeshRef.current && isSpeaking && !reducedMotion) {
      const nucleusBoost = 1 + audioData.audioLevel * 0.14;
      innerMeshRef.current.scale.setScalar(nucleusBoost);
    } else if (innerMeshRef.current) {
      innerMeshRef.current.scale.setScalar(1);
    }

    if (lightRef.current) {
      lightRef.current.color.copy(currentColor.current);
      lightRef.current.intensity = baseLightIntensity + pulse * 2 + audioLightMod;
    }
  });

  return (
    <group>
      {/* Core Neural Structure */}
      <group ref={coreGroupRef}>
        <pointLight ref={lightRef} distance={22} decay={2} intensity={2.5} color={STATE_COLORS.idle} />

        {/* Layer 1: Central Energy Nucleus — hot white emissive core */}
        <mesh ref={innerMeshRef}>
          <icosahedronGeometry args={[0.3, 2]} />
          <meshBasicMaterial
            ref={innerMaterialRef}
            color="#ffffff"
            transparent
            opacity={1.0}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>

        {/* Layer 2: Nucleus Glow Shell — wireframe energy */}
        <mesh ref={wireframeRef}>
          <icosahedronGeometry args={[0.5, 3]} />
          <meshBasicMaterial
            ref={materialRef}
            color={STATE_COLORS.idle}
            wireframe
            transparent
            opacity={0.45}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      </group>

      {/* Layer 3 & 4: Neural Node Network (Bilateral structure) */}
      <NeuralNetwork state={state} reducedMotion={reducedMotion} colorRef={currentColor} />

      {/* Layer 6: Radial Energy Lines */}
      <RadialEnergy state={state} reducedMotion={reducedMotion} colorRef={currentColor} />

      {/* Layer 7: Orbital & Technical Rings */}
      <OrbitalRings state={state} reducedMotion={reducedMotion} colorRef={currentColor} />

      {/* Layer 8: Sparse Cosmic Particles */}
      <PresenceParticles state={state} reducedMotion={reducedMotion} colorRef={currentColor} />
    </group>
  );
}
