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
            {/* Backdrop Overlay with dynamic blurs */}
            <div
                onClick={() => setSidebarOpen(false)}
                className={`fixed inset-0 bg-black/65 backdrop-blur-md transition-all duration-300 z-40
        ${sidebarOpen ? "opacity-100 visible" : "opacity-0 invisible"}`}
            />

            {/* Sidebar main body */}
            <div
                className={`fixed top-0 left-0 h-full w-72 z-50 transform transition-all duration-300 cubic-bezier(0.16, 1, 0.3, 1)
        ${sidebarOpen ? "translate-x-0 shadow-[5px_0_30px_rgba(0,0,0,0.5)]" : "-translate-x-full"}`}
                style={{
                    background: "rgba(5, 8, 14, 0.85)",
                    backdropFilter: "blur(20px)",
                    WebkitBackdropFilter: "blur(20px)",
                    borderRight: "1px solid var(--glass-border)"
                }}
            >
                <div className="flex flex-col h-full">

                    {/* Header */}
                    <div className="p-6 border-b border-gray-900/50 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="relative w-9 h-9 drop-shadow-[0_0_8px_rgba(249,115,22,0.2)]">
                                <Image
                                    src="/Rudra logo.png"
                                    fill
                                    className="object-contain"
                                    alt="Rudra"
                                />
                            </div>
                            <h2 className="font-bold text-lg bg-gradient-to-r from-white via-gray-200 to-gray-400 bg-clip-text text-transparent tracking-wide">
                                Rudra AI
                            </h2>
                        </div>

                        <button
                            onClick={() => setSidebarOpen(false)}
                            className="w-7 h-7 rounded-full flex items-center justify-center bg-gray-900/50 border border-gray-800 text-xs opacity-65 hover:opacity-100 hover:scale-105 active:scale-95 transition-all cursor-pointer"
                        >
                            ✕
                        </button>
                    </div>

                    {/* New Chat Button */}
                    <div className="p-6">
                        <button
                            onClick={() => {
                                createNewChat();
                                setSidebarOpen(false);
                            }}
                            className="neo-btn w-full px-4 py-3 rounded-xl font-semibold text-sm transition-all duration-300 cursor-pointer"
                        >
                            + New Chat
                        </button>
                    </div>

                    {/* Conversation History List */}
                    <div className="flex-1 px-4 overflow-y-auto text-xs space-y-1.5 scrollbar-thin">
                        <div className="text-[10px] font-bold text-gray-500 uppercase tracking-widest px-3 mb-2">
                            Recent Chats
                        </div>
                        {conversations.length === 0 && (
                            <div className="opacity-45 text-center mt-12 py-4 select-none">
                                <div className="text-xl mb-1">💬</div>
                                No conversations yet
                            </div>
                        )}

                        {conversations.map((conv) => {
                            const isActive = activeConversation === conv.id;
                            return (
                                <div
                                    key={conv.id}
                                    onClick={() => {
                                        loadConversation(conv.id);
                                        setSidebarOpen(false);
                                    }}
                                    className={`relative p-3 rounded-xl cursor-pointer transition-all duration-300 flex items-center gap-2 group select-none hover:translate-x-1.5 ${
                                        isActive
                                            ? "bg-gradient-to-r from-orange-500/10 to-orange-500/0 border-l-2 border-orange-500 text-white pl-4 shadow-sm"
                                            : "hover:bg-white/[0.03] text-gray-400 hover:text-white border-l-2 border-transparent pl-3"
                                    }`}
                                >
                                    <span className={`text-xs transition-colors duration-300 ${isActive ? "text-orange-400" : "text-gray-500 group-hover:text-gray-300"}`}>
                                        💬
                                    </span>
                                    <span className="truncate font-medium flex-1">
                                        {conv.title || "Untitled Chat"}
                                    </span>
                                </div>
                            );
                        })}
                    </div>

                    {/* Theme Toggle Footer */}
                    <div className="p-6 border-t border-gray-900/50 bg-black/20">
                        <ThemeToggle />
                    </div>

                </div>
            </div>
        </>
    );
}