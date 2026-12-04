"use client";

import { useRef, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

import { presenceAudioAnalyzer } from "@frontend/lib/presenceAudio";

export default function OrbitalRings({ state, reducedMotion, colorRef }) {
    const ringsGroupRef = useRef(null);
    const ringRefs = useRef([]);
    const materials = useRef([]);

    // 8-12 layers. Mix of solid rings, segmented arcs, and technical flat rings.
    const ringData = useMemo(() => [
        // --- INNER: energy orbits ---
        { type: "torus", radius: 1.1, thickness: 0.015, arc: Math.PI * 2, speedX: 0.3, speedY: 0.6, tiltX: 0.5, tiltZ: 0.2, opacity: 0.4 },
        { type: "torus", radius: 1.3, thickness: 0.01, arc: Math.PI * 1.5, speedX: -0.4, speedY: -0.5, tiltX: -0.8, tiltZ: -0.3, opacity: 0.5 },
        
        // --- CORE SHELL ---
        { type: "torus", radius: 2.0, thickness: 0.003, arc: Math.PI * 2, speedX: 0.05, speedY: 0.05, tiltX: 0, tiltZ: 0, opacity: 0.15 },

        // --- MID: segmented and orbital ---
        { type: "torus", radius: 2.4, thickness: 0.02, arc: Math.PI * 0.7, speedX: 0.15, speedY: 0.3, tiltX: 0.2, tiltZ: 0.1, opacity: 0.6 },
        { type: "torus", radius: 2.4, thickness: 0.02, arc: Math.PI * 0.4, speedX: 0.15, speedY: 0.3, tiltX: 0.2, tiltZ: 0.1, opacity: 0.6, rotOffset: Math.PI },
        { type: "torus", radius: 2.7, thickness: 0.008, arc: Math.PI * 2, speedX: -0.2, speedY: -0.15, tiltX: 0.4, tiltZ: -0.2, opacity: 0.3 },
        { type: "ring", radius: 2.9, thickness: 0.02, arc: Math.PI * 1.2, speedX: -0.1, speedY: 0.2, tiltX: -0.5, tiltZ: 0.4, opacity: 0.35 },
        { type: "ring", radius: 3.0, thickness: 0.005, arc: Math.PI * 2, speedX: 0.08, speedY: -0.1, tiltX: -0.5, tiltZ: 0.4, opacity: 0.15 },

        // --- OUTER: HUD / technical layers ---
        { type: "ring", radius: 3.5, thickness: 0.002, arc: Math.PI * 2, speedX: 0.05, speedY: -0.02, tiltX: 1.2, tiltZ: -0.5, opacity: 0.2 },
        { type: "torus", radius: 3.55, thickness: 0.01, arc: Math.PI * 0.15, speedX: 0.5, speedY: -0.3, tiltX: 1.2, tiltZ: -0.5, opacity: 0.5 }, // moving marker
        { type: "ring", radius: 3.9, thickness: 0.003, arc: Math.PI * 1.7, speedX: -0.06, speedY: 0.08, tiltX: -1.0, tiltZ: 0.6, opacity: 0.15 },
        { type: "ring", radius: 4.2, thickness: 0.001, arc: Math.PI * 2, speedX: 0.02, speedY: 0.02, tiltX: 0, tiltZ: 0, opacity: 0.1 },
        { type: "ring", radius: 4.25, thickness: 0.015, arc: Math.PI * 0.08, speedX: 0.3, speedY: 0.05, tiltX: 0, tiltZ: 0, opacity: 0.3 }, // outer marker
    ], []);

    useFrame((_, delta) => {
        const speed = reducedMotion ? 0.05 : 1;
        
        let stateMultiplier = 1;
        if (state === "listening") stateMultiplier = 1.3;
        if (state === "thinking") stateMultiplier = 2.5; 
        if (state === "speaking") stateMultiplier = 1.6;
        if (state === "error") stateMultiplier = 0.2; 

        const effectiveSpeed = speed * stateMultiplier;
        
        const audioData = presenceAudioAnalyzer.getValues();

        ringRefs.current.forEach((ring, index) => {
            if (ring) {
                const data = ringData[index];
                
                let localSpeedMod = 0;
                let localScaleMod = 0;
                
                if (state === "speaking" && !reducedMotion) {
                    if (data.radius < 2.5) {
                        localSpeedMod = audioData.audioLevel * 1.5;
                        localScaleMod = audioData.bass * 0.02;
                    } else if (data.radius < 3.5) {
                        localSpeedMod = audioData.mid * 1.0;
                        localScaleMod = audioData.audioLevel * 0.015;
                    } else {
                        localSpeedMod = audioData.high * 0.8;
                        localScaleMod = audioData.high * 0.01;
                    }
                }

                const ringEffectiveSpeed = effectiveSpeed + localSpeedMod;

                ring.rotation.x += data.speedX * delta * 0.4 * ringEffectiveSpeed;
                ring.rotation.y += data.speedY * delta * 0.4 * ringEffectiveSpeed;
                ring.rotation.z += (data.speedX + data.speedY) * 0.1 * delta * ringEffectiveSpeed;
                
                const s = 1 + localScaleMod;
                ring.scale.set(s, s, s);
            }
        });

        materials.current.forEach((mat) => {
            if (mat && colorRef.current) {
                mat.color.copy(colorRef.current);
            }
        });
    });

    return (
        <group ref={ringsGroupRef}>
            {ringData.map((data, idx) => {
                const rotOffset = data.rotOffset || 0;
                return (
                    <mesh 
                        key={idx}
                        ref={(el) => (ringRefs.current[idx] = el)}
                        rotation={[data.tiltX, rotOffset, data.tiltZ]}
                    >
                        {data.type === "torus" ? (
                            <torusGeometry args={[data.radius, data.thickness, 12, 64, data.arc]} />
                        ) : (
                            <ringGeometry args={[data.radius - data.thickness, data.radius, 64, 1, 0, data.arc]} />
                        )}
                        <meshStandardMaterial 
                            ref={(el) => (materials.current[idx] = el)}
                            color="#fe7b2b"
                            transparent
                            opacity={data.opacity}
                            blending={THREE.AdditiveBlending}
                            depthWrite={false}
                            roughness={0.5}
                            metalness={0.5}
                            side={THREE.DoubleSide}
                        />
                    </mesh>
                );
            })}
        </group>
    );
}
