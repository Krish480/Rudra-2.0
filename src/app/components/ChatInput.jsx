"use client";

import { useState } from "react";

export default function ChatInput({ message, setMessage, sendMessage }) {
    const [loading, setLoading] = useState(false);

    const handleSend = async () => {
        if (!message.trim() || loading) return;

        try {
            setLoading(true);
            await sendMessage();
        } finally {
            setLoading(false);
        }
    };

    return (
        <div
            className="border-t px-6 py-5"
            style={{
                background: "var(--bg-sidebar)",
                borderColor: "var(--border-color)"
            }}
        >
            <div className="max-w-4xl mx-auto">

                <div
                    className="flex items-end gap-4 p-3 rounded-2xl shadow-md transition"
                    style={{
                        background: "var(--bg-input)",
                        border: "1px solid var(--border-color)"
                    }}
                >
                    {/* Textarea */}
                    <textarea
                        rows={1}
                        className="flex-1 resize-none outline-none bg-transparent px-3 py-2"
                        style={{
                            color: "var(--text-primary)"
                        }}
                        placeholder="Ask Rudra anything..."
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault();
                                handleSend();
                            }
                        }}
                    />

                    {/* Send Button */}
                    <button
                        onClick={handleSend}
                        disabled={loading || !message.trim()}
                        className={`px-5 py-3 rounded-xl font-medium transition ${loading || !message.trim()
                                ? "opacity-50 cursor-not-allowed"
                                : "hover:opacity-90"
                            }`}
                        style={{
                            background: "var(--accent-color)",
                            color: "#fff"
                        }}
                    >
                        {loading ? "..." : "Send"}
                    </button>
                </div>

                {/* Small helper text */}
                <div className="text-xs opacity-50 mt-3 text-center">
                    Rudra can make mistakes. Verify important information.
                </div>

            </div>
        </div>
    );
}