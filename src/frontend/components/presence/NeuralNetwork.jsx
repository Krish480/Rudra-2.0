/* eslint-disable react-hooks/purity */
"use client";

import { useRef, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

import { presenceAudioAnalyzer } from "@frontend/lib/presenceAudio";

export default function NeuralNetwork({ state, reducedMotion, colorRef }) {
    const groupRef = useRef(null);
    const pointsRef = useRef(null);
    const linesRef = useRef(null);

    const nodeCount = 200;
    const connectionDistance = 0.75; 

    // Generate a bilateral computational neural network
    const { positions, linePositions } = useMemo(() => {
        const nodes = [];
        
        for (let i = 0; i < nodeCount; i++) {
            const cluster = Math.random();
            let x, y, z;
            
            // Random point in sphere volume
            const r = Math.cbrt(Math.random()) * 1.5; 
            const theta = Math.random() * 2 * Math.PI;
            const phi = Math.acos(2 * Math.random() - 1);
            
            x = r * Math.sin(phi) * Math.cos(theta);
            y = r * Math.sin(phi) * Math.sin(theta);
            z = r * Math.cos(phi);

            // Reshape into bilateral fields (left/right hemisphere + central axis)
            if (cluster < 0.4) {
                // Left neural field
                x = -0.6 - Math.abs(x) * 0.8;
                y *= 1.3;
                z *= 1.1;
            } else if (cluster < 0.8) {
                // Right neural field
                x = 0.6 + Math.abs(x) * 0.8;
                y *= 1.3;
                z *= 1.1;
            } else {
                // Central axis
                x *= 0.25;
                y *= 1.5;
                z *= 0.8;
            }
            
            nodes.push(new THREE.Vector3(x, y, z));
        }

        const posArray = new Float32Array(nodes.length * 3);
        for (let i = 0; i < nodes.length; i++) {
            posArray[i * 3] = nodes[i].x;
            posArray[i * 3 + 1] = nodes[i].y;
            posArray[i * 3 + 2] = nodes[i].z;
        }

        // Generate connections between nearby nodes
        const linePos = [];
        for (let i = 0; i < nodes.length; i++) {
            for (let j = i + 1; j < nodes.length; j++) {
                if (nodes[i].distanceTo(nodes[j]) < connectionDistance) {
                    // Sparsify connections so it doesn't look like a solid web
                    if (Math.random() > 0.4) {
                        linePos.push(nodes[i].x, nodes[i].y, nodes[i].z);
                        linePos.push(nodes[j].x, nodes[j].y, nodes[j].z);
                    }
                }
            }
        }

        const linePosArray = new Float32Array(linePos);

        return { positions: posArray, linePositions: linePosArray };
    }, []);

    const pointsMatRef = useRef(null);
    const linesMatRef = useRef(null);

    useFrame((_, delta) => {
        const speed = reducedMotion ? 0.05 : 0.2;
        
        let stateMultiplier = 1;
        if (state === "listening") stateMultiplier = 1.2;
        if (state === "thinking") stateMultiplier = 2.0;
        if (state === "speaking") stateMultiplier = 1.5;
        if (state === "error") stateMultiplier = 0.1;
        
        const audioData = presenceAudioAnalyzer.getValues();
        let audioPointsOpacity = 0;
        let audioLinesOpacity = 0;
        let audioScaleMod = 0;
        
        if (state === "speaking" && !reducedMotion) {
            audioPointsOpacity = audioData.audioLevel * 0.4;
            audioLinesOpacity = audioData.mid * 0.25;
            audioScaleMod = audioData.bass * 0.02;
        }

        if (groupRef.current) {
            // Tiny, slow breathing/drifting motion
            const time = _.clock.elapsedTime * speed * stateMultiplier;
            groupRef.current.rotation.y = Math.sin(time * 0.4) * 0.08;
            groupRef.current.rotation.x = Math.cos(time * 0.3) * 0.04;
            
            const s = 1 + audioScaleMod;
            groupRef.current.scale.setScalar(s);
        }

        if (pointsMatRef.current && colorRef.current) {
            pointsMatRef.current.color.copy(colorRef.current);
            pointsMatRef.current.opacity = (state === "error" ? 0.2 : 0.7) + Math.sin(_.clock.elapsedTime * 2) * (reducedMotion ? 0 : 0.15) + audioPointsOpacity;
        }

        if (linesMatRef.current && colorRef.current) {
            linesMatRef.current.color.copy(colorRef.current);
            linesMatRef.current.opacity = (state === "error" ? 0.05 : 0.15) + Math.cos(_.clock.elapsedTime * 3) * (reducedMotion ? 0 : 0.08) + audioLinesOpacity;
        }
    });

    return (
        <group ref={groupRef}>
            <points ref={pointsRef}>
                <bufferGeometry>
                    <bufferAttribute attach="attributes-position" count={positions.length / 3} array={positions} itemSize={3} />
                </bufferGeometry>
                <pointsMaterial ref={pointsMatRef} size={0.04} color="#fe7b2b" transparent opacity={0.7} blending={THREE.AdditiveBlending} depthWrite={false} sizeAttenuation={true} />
            </points>
            <lineSegments ref={linesRef}>
                <bufferGeometry>
                    <bufferAttribute attach="attributes-position" count={linePositions.length / 3} array={linePositions} itemSize={3} />
                </bufferGeometry>
                <lineBasicMaterial ref={linesMatRef} color="#fe7b2b" transparent opacity={0.15} blending={THREE.AdditiveBlending} depthWrite={false} />
            </lineSegments>
        </group>
    );
}
