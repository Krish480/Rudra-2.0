import React, { useState, useEffect } from "react";
import MarkdownRenderer from "./MarkdownRenderer.jsx";

const MessageBubble = ({ role, content, isLatestAssistantMessage }) => {
    const [displayedContent, setDisplayedContent] = useState("");
    const [isStreaming, setIsStreaming] = useState(false);

    useEffect(() => {
        // Stream only the latest assistant message for premium ChatGPT-like feel
        if (role === "assistant" && isLatestAssistantMessage && content) {
            setIsStreaming(true);
            let currentText = "";
            const words = content.split(" ");
            let i = 0;
            setDisplayedContent("");

            const timer = setInterval(() => {
                if (i < words.length) {
                    currentText += (i === 0 ? "" : " ") + words[i];
                    setDisplayedContent(currentText);
                    i++;
                } else {
                    clearInterval(timer);
                    setIsStreaming(false);
                }
            }, 35); // 35ms per word is the sweet spot for smooth streaming

            return () => clearInterval(timer);
        } else {
            setDisplayedContent(content);
            setIsStreaming(false);
        }
    }, [content, role, isLatestAssistantMessage]);

    return (
        <div className={`flex items-start ${role === "user" ? "justify-end" : "justify-start"} animate-fade-in gap-3`}>
            {/* Assistant Avatar */}
            {role === "assistant" && (
                <div className="w-8 h-8 rounded-full border border-orange-500/20 bg-[#0e131f] flex items-center justify-center shadow-md shrink-0">
                    <span className="text-orange-400 font-extrabold text-xs tracking-wider">R</span>
                </div>
            )}

            <div
                className={`max-w-2xl px-5 py-3.5 rounded-2xl text-sm leading-relaxed ${role === "user"
                        ? "bg-[var(--accent-color)] text-white shadow-md rounded-tr-xs"
                        : "bg-[var(--bg-card)] border border-[var(--border-color)] text-gray-200 shadow-sm rounded-tl-xs"
                    }`}
            >
                {role === "user" ? (
                    <div className="whitespace-pre-wrap">{displayedContent}</div>
                ) : (
                    <MarkdownRenderer content={displayedContent} />
                )}

                {/* Blinking streaming cursor */}
                {isStreaming && (
                    <span className="inline-block w-1.5 h-3.5 bg-orange-400 ml-1 rounded-sm animate-pulse"></span>
                )}
            </div>

            {/* User Avatar (Optional - represented by simple profile icon placeholder or just margin) */}
            {role === "user" && (
                <div className="w-8 h-8 rounded-full border border-gray-800 bg-gray-900 flex items-center justify-center shadow-md shrink-0">
                    <span className="text-gray-400 font-semibold text-xs">U</span>
                </div>
            )}
        </div>
    );
};

export default MessageBubble;