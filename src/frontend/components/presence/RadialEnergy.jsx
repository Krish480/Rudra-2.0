/* eslint-disable react-hooks/purity */
"use client";

import { useRef, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

import { presenceAudioAnalyzer } from "@frontend/lib/presenceAudio";

export default function RadialEnergy({ state, reducedMotion, colorRef }) {
    const groupRef = useRef(null);
    const linesMatRef = useRef(null);

    const lineCount = 35; // Target: 20-40 thin lines

    const linePositions = useMemo(() => {
        const positions = [];
        for (let i = 0; i < lineCount; i++) {
            // Random direction outward
            const theta = Math.random() * 2 * Math.PI;
            const phi = Math.acos(2 * Math.random() - 1);
            
            const dirX = Math.sin(phi) * Math.cos(theta);
            const dirY = Math.sin(phi) * Math.sin(theta);
            const dirZ = Math.cos(phi);

            // Varying lengths and start distances (originating around the core, extending outwards)
            const innerRadius = 1.0 + Math.random() * 0.8;
            const outerRadius = innerRadius + 1.5 + Math.random() * 3.5;

            positions.push(dirX * innerRadius, dirY * innerRadius, dirZ * innerRadius);
            positions.push(dirX * outerRadius, dirY * outerRadius, dirZ * outerRadius);
        }
        return new Float32Array(positions);
    }, []);

    useFrame((_, delta) => {
        const speed = reducedMotion ? 0.02 : 0.1;
        let stateMultiplier = 1;
        if (state === "thinking") stateMultiplier = 2.5;
        if (state === "listening") stateMultiplier = 1.5;
        if (state === "error") stateMultiplier = 0.2;
        
        const audioData = presenceAudioAnalyzer.getValues();
        let audioOpacityMod = 0;
        let audioScaleMod = 0;

        if (state === "speaking" && !reducedMotion) {
            audioOpacityMod = audioData.audioLevel * 0.3 + audioData.high * 0.1;
            audioScaleMod = audioData.bass * 0.05;
        }

        if (groupRef.current) {
            // Extremely slow majestic drift
            groupRef.current.rotation.y -= delta * speed * 0.5 * stateMultiplier;
            groupRef.current.rotation.z += delta * speed * 0.2 * stateMultiplier;
            
            const s = 1 + audioScaleMod;
            groupRef.current.scale.set(s, s, s);
        }

        if (linesMatRef.current && colorRef.current) {
            linesMatRef.current.color.copy(colorRef.current);
            // Gentle pulsing effect
            const pulse = (Math.sin(_.clock.elapsedTime * 2.5) + 1) * 0.5; // 0 to 1
            linesMatRef.current.opacity = (state === "error" ? 0.05 : 0.1) + pulse * (reducedMotion ? 0 : 0.1) + audioOpacityMod;
        }
    });

    return (
        <group ref={groupRef}>
            <lineSegments>
                <bufferGeometry>
                    <bufferAttribute attach="attributes-position" count={linePositions.length / 3} array={linePositions} itemSize={3} />
                </bufferGeometry>
                <lineBasicMaterial ref={linesMatRef} color="#fe7b2b" transparent opacity={0.15} blending={THREE.AdditiveBlending} depthWrite={false} />
            </lineSegments>
        </group>
    );
}
