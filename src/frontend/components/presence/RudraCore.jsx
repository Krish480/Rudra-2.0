"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import OrbitalRings from "./OrbitalRings";
import PresenceParticles from "./PresenceParticles";
import NeuralNetwork from "./NeuralNetwork";
import RadialEnergy from "./RadialEnergy";

import { presenceAudioAnalyzer } from "@frontend/lib/presenceAudio";

/**
 * Returns the target color based on the explicit presence state.
 * Using standard Rudra accents and cinematic variations.
 */
const getTargetColor = (state) => {
    switch (state) {
        case "error": return new THREE.Color("#ef4444"); // Red warning
        case "listening": return new THREE.Color("#ffa570"); // Bright Orange (Active)
        case "thinking": return new THREE.Color("#ffddc2"); // Warm White/Pale Orange (Processing)
        case "speaking": return new THREE.Color("#ffffff"); // Pure White (Output)
        case "idle":
        default: return new THREE.Color("#fe7b2b"); // Rudra Orange (Base)
    }
};

export default function RudraCore({ state, reducedMotion }) {
    const coreGroupRef = useRef(null);
    const innerMeshRef = useRef(null);
    const wireframeRef = useRef(null);
    const materialRef = useRef(null);
    const innerMaterialRef = useRef(null);
    const lightRef = useRef(null);
    
    // State interpolation variables
    const currentColor = useRef(new THREE.Color("#fe7b2b"));
    const targetScale = useRef(1);
    
    // For smooth breathing animation that doesn't reset per state
    const timeRef = useRef(0);

    useFrame((_, delta) => {
        const speed = reducedMotion ? 0.1 : 1;
        timeRef.current += delta * speed;
        const time = timeRef.current;
        
        // Update audio analysis once per frame
        const audioData = presenceAudioAnalyzer.update();
        const isSpeaking = state === "speaking";

        // ── 1. Base Core Rotation ──────────────────────────────────
        if (coreGroupRef.current) {
            coreGroupRef.current.rotation.y += delta * 0.15 * speed;
            coreGroupRef.current.rotation.x = Math.sin(time * 0.5) * 0.05;
        }

        if (wireframeRef.current) {
            wireframeRef.current.rotation.y -= delta * 0.2 * speed;
            wireframeRef.current.rotation.z += delta * 0.1 * speed;
        }

        // ── 2. State-Reactive Animation Parameters ────────────────
        let targetS = 1;
        let pulseSpeed = 1;
        let baseLightIntensity = 2.5;
        
        // Audio multipliers
        let audioScaleMod = 0;
        let audioLightMod = 0;

        if (state === "listening") {
            targetS = 1.05;
            pulseSpeed = 2;
            baseLightIntensity = 3.0;
        } else if (state === "thinking") {
            targetS = 1.1;
            pulseSpeed = 4;
            baseLightIntensity = 4.0;
        } else if (isSpeaking) {
            targetS = 1.02; // Base scale smaller, driven by audio
            pulseSpeed = 3;
            baseLightIntensity = 3.0;
            
            // Apply restrained audio reactivity
            if (!reducedMotion) {
                audioScaleMod = audioData.audioLevel * 0.15 + audioData.bass * 0.1;
                audioLightMod = audioData.audioLevel * 2.0;
            }
        } else if (state === "error") {
            targetS = 0.95;
            pulseSpeed = 0;
            baseLightIntensity = 1.0;
        }

        // ── 3. Interpolate Scale & Color ─────────────────────────
        targetScale.current = THREE.MathUtils.lerp(targetScale.current, targetS + audioScaleMod, delta * 3);
        if (coreGroupRef.current) {
            coreGroupRef.current.scale.setScalar(targetScale.current);
        }

        const targetColor = getTargetColor(state);
        currentColor.current.lerp(targetColor, delta * 2.5);
        
        // Calculate procedural pulse (disable if reduced motion)
        const pulse = reducedMotion || state === "error" ? 0 : Math.sin(time * pulseSpeed) * 0.2;
        
        // ── 4. Apply to Materials and Lights ─────────────────────
        if (materialRef.current) {
            materialRef.current.color.copy(currentColor.current);
            materialRef.current.opacity = (state === "error" ? 0.15 : 0.4) + pulse * 0.5;
        }

        // The innermost nucleus stays mostly white for intense emissive look
        // but shifts slightly towards the target color.
        if (innerMaterialRef.current) {
            innerMaterialRef.current.color.lerpColors(new THREE.Color("#ffffff"), currentColor.current, 0.3);
            innerMaterialRef.current.opacity = (state === "error" ? 0.8 : 1.0);
        }
        
        if (lightRef.current) {
            lightRef.current.color.copy(currentColor.current);
            lightRef.current.intensity = baseLightIntensity + (pulse * 2) + audioLightMod;
        }
    });

    return (
        <group>
            {/* Core Neural Structure */}
            <group ref={coreGroupRef}>
                {/* Central Point Light for realistic volumetric glow on rings/particles */}
                <pointLight ref={lightRef} distance={20} decay={2} intensity={2.5} />

                {/* Layer 1: Central Energy Nucleus - Bright, purely emissive */}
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

                {/* Layer 2: Nucleus Glow Shell - wireframe energy */}
                <mesh ref={wireframeRef}>
                    <icosahedronGeometry args={[0.5, 3]} />
                    <meshBasicMaterial 
                        ref={materialRef}
                        color="#fe7b2b"
                        wireframe
                        transparent
                        opacity={0.4}
                        depthWrite={false}
                        blending={THREE.AdditiveBlending}
                    />
                </mesh>
            </group>

            {/* Layer 3 & 4: Neural Node Network (Bilateral structure) */}
            <NeuralNetwork state={state} reducedMotion={reducedMotion} colorRef={currentColor} />

            {/* Layer 6: Radial Energy Lines */}
            <RadialEnergy state={state} reducedMotion={reducedMotion} colorRef={currentColor} />

            {/* Layer 7: Orbital & Technical Rings (8-12 cinematic layers) */}
            <OrbitalRings state={state} reducedMotion={reducedMotion} colorRef={currentColor} />

            {/* Layer 8: Sparse Cosmic Particles (Deep space) */}
            <PresenceParticles state={state} reducedMotion={reducedMotion} colorRef={currentColor} />
        </group>
    );
}
