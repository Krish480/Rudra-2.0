"use client";

import Image from "next/image";
import ThemeToggle from "./ThemeToggle";

export default function Sidebar({
    sidebarOpen,
    setSidebarOpen,
    conversations = [],
    activeConversation,
    createNewChat,
    loadConversation
}) {
    return (
        <>
            {/* Overlay */}
            <div
                onClick={() => setSidebarOpen(false)}
                className={`fixed inset-0 bg-black/50 backdrop-blur-sm transition-opacity duration-300 z-40
        ${sidebarOpen ? "opacity-100 visible" : "opacity-0 invisible"}`}
            />

            {/* Sidebar */}
            <div
                className={`fixed top-0 left-0 h-full w-72 z-50 transform transition-transform duration-300 ease-in-out
        ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}`}
                style={{
                    background: "var(--bg-sidebar)",
                    borderRight: "1px solid var(--border-color)"
                }}
            >
                <div className="flex flex-col h-full">

                    {/* Header */}
                    <div className="p-6 border-b border-[var(--border-color)] flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <Image
                                src="/Rudra logo.png"
                                width={40}
                                height={40}
                                alt="Rudra"
                            />
                            <h2 className="font-semibold text-lg">Rudra AI</h2>
                        </div>

                        <button
                            onClick={() => setSidebarOpen(false)}
                            className="opacity-60 hover:opacity-100 transition"
                        >
                            ✕
                        </button>
                    </div>

                    {/* New Chat */}
                    <div className="p-6">
                        <button
                            onClick={() => {
                                createNewChat();
                                setSidebarOpen(false);
                            }}
                            className="w-full px-4 py-3 rounded-xl font-medium shadow-md transition hover:opacity-90"
                            style={{
                                background: "var(--accent-color)",
                                color: "#fff"
                            }}
                        >
                            + New Chat
                        </button>
                    </div>

                    {/* Conversation History */}
                    <div className="flex-1 px-6 overflow-y-auto text-sm space-y-2">
                        {conversations.length === 0 && (
                            <div className="opacity-50 text-center mt-10">
                                No conversations yet
                            </div>
                        )}

                        {conversations.map((conv) => (
                            <div
                                key={conv.id}
                                onClick={() => {
                                    loadConversation(conv.id);
                                    setSidebarOpen(false);
                                }}
                                className={`p-3 rounded-lg cursor-pointer transition
                  ${activeConversation === conv.id
                                        ? "bg-[var(--bg-card)]"
                                        : "hover:bg-[var(--bg-card)]"
                                    }`}
                            >
                                {conv.title || "Untitled Chat"}
                            </div>
                        ))}
                    </div>

                    {/* Theme Toggle */}
                    <div className="p-6 border-t border-[var(--border-color)]">
                        <ThemeToggle />
                    </div>

                </div>
            </div>
        </>
    );
}