"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import MessageBubble from "./MessageBubble.jsx";

export default function ChatArea({ messages }) {
    const chatEndRef = useRef(null);

    useEffect(() => {
        chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages]);

    /* EMPTY STATE (Landing) */

    if (messages.length === 0) {
        return (
            <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">

                <Image
                    src="/Rudra logo.png"
                    width={80}
                    height={80}
                    alt="Rudra"
                    className="opacity-90"
                />

                <h1 className="text-4xl font-semibold mt-6 tracking-wide">
                    What are we building today?
                </h1>

                <p className="mt-3 text-[var(--text-muted)] max-w-xl">
                    Rudra AI helps you code, study, build projects and think clearly.
                    Choose a direction or start typing below.
                </p>

                {/* Quick Action Buttons */}
                <div className="grid grid-cols-2 gap-4 mt-8 max-w-xl w-full">

                    <button className="quick-card">
                        🚀 Build a Project
                    </button>

                    <button className="quick-card">
                        💻 Coding Help
                    </button>

                    <button className="quick-card">
                        📚 Study Assistant
                    </button>

                    <button className="quick-card">
                        🎯 Career Guidance
                    </button>

                </div>

            </div>
        );
    }


    return (
        <div className="flex-1 overflow-y-auto px-12 py-10 space-y-8">
            {messages.map((msg, index) => (
                <MessageBubble
                    key={index}
                    role={msg.role}
                    content={msg.content}
                />
            ))}
            <div ref={chatEndRef}></div>
        </div>
    );
}