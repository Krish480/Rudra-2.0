/* eslint-disable react-hooks/set-state-in-effect */
"use client";

import { Canvas } from "@react-three/fiber";
import { useEffect, useState } from "react";
import RudraCore from "./RudraCore";

/**
 * PresenceScene — React Three Fiber Canvas boundary.
 * Renders the 3D visual engine behind the DOM UI HUD.
 */
export default function PresenceScene({ state }) {
    const [reducedMotion, setReducedMotion] = useState(false);

    useEffect(() => {
        const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
        setReducedMotion(mediaQuery.matches);
        
        const onChange = (e) => setReducedMotion(e.matches);
        mediaQuery.addEventListener("change", onChange);
        return () => mediaQuery.removeEventListener("change", onChange);
    }, []);

    return (
        <div className="absolute inset-0 z-0 pointer-events-none">
            {/* 
                Canvas natively scales and handles window resize.
                Setting position Z further back to accommodate orbital rings.
            */}
            <Canvas
                camera={{ position: [0, 0, 9], fov: 45 }}
                gl={{ alpha: true, antialias: true }}
                // Avoid reacting to DOM events to keep it strictly visual
                eventSource={typeof window !== "undefined" ? window.document.body : undefined}
                eventPrefix="client"
            >
                {/* 
                  Minimal ambient light. 
                  The primary illumination comes from the PointLight inside RudraCore.
                */}
                <ambientLight intensity={0.15} />
                
                <RudraCore state={state} reducedMotion={reducedMotion} />
            </Canvas>
        </div>
    );
}
