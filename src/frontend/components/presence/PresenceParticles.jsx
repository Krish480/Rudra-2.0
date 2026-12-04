/* eslint-disable react-hooks/purity */
"use client";

import { useRef, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

import { presenceAudioAnalyzer } from "@frontend/lib/presenceAudio";

export default function PresenceParticles({ state, reducedMotion, colorRef }) {
    const pointsRef = useRef(null);
    const materialRef = useRef(null);

    const particleCount = 150; // Deep space computational volume
    
    // Generate static positions for the dots
    const positions = useMemo(() => {
        const pos = new Float32Array(particleCount * 3);
        for (let i = 0; i < particleCount; i++) {
            // Spherical distribution in a wider orbit (radius 2.5 to 12.5)
            const radius = 2.5 + Math.random() * 10.0;
            const theta = Math.random() * 2 * Math.PI;
            const phi = Math.acos((Math.random() * 2) - 1);
            
            pos[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
            pos[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
            pos[i * 3 + 2] = radius * Math.cos(phi);
        }
        return pos;
    }, [particleCount]);

    useFrame((_, delta) => {
        const speed = reducedMotion ? 0.01 : 0.04;
        
        let stateMultiplier = 1;
        if (state === "listening") stateMultiplier = 1.5;
        if (state === "thinking") stateMultiplier = 3.0;
        if (state === "speaking") stateMultiplier = 2.0;
        if (state === "error") stateMultiplier = 0.1;
        
        const audioData = presenceAudioAnalyzer.getValues();
        let audioOpacityMod = 0;
        let audioScaleMod = 0;

        if (state === "speaking" && !reducedMotion) {
            audioOpacityMod = audioData.audioLevel * 0.2;
            audioScaleMod = audioData.audioLevel * 0.02;
        }

        if (pointsRef.current) {
            // Very slow cosmic drift
            pointsRef.current.rotation.y += delta * speed * stateMultiplier;
            pointsRef.current.rotation.x += delta * speed * 0.4 * stateMultiplier;
            pointsRef.current.rotation.z -= delta * speed * 0.2 * stateMultiplier;
            
            const s = 1 + audioScaleMod;
            pointsRef.current.scale.set(s, s, s);
        }

        if (materialRef.current && colorRef.current) {
            materialRef.current.color.copy(colorRef.current);
            materialRef.current.opacity = (state === "error" ? 0.1 : 0.35) + audioOpacityMod;
        }
    });

    return (
        <points ref={pointsRef}>
            <bufferGeometry>
                <bufferAttribute 
                    attach="attributes-position"
                    count={particleCount}
                    array={positions}
                    itemSize={3}
                />
            </bufferGeometry>
            <pointsMaterial 
                ref={materialRef}
                size={0.04}
                color="#fe7b2b"
                transparent
                opacity={0.35}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
                sizeAttenuation={true}
            />
        </points>
    );
}
