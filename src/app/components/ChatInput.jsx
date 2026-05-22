"use client";

export default function ChatInput({ message, setMessage, sendMessage, loading }) {
    const handleSend = async () => {
        if (!message.trim() || loading) return;
        await sendMessage();
    };

    return (
        <div
            className="border-t px-6 py-5 transition-colors duration-300"
            style={{
                background: "var(--bg-sidebar)",
                borderColor: "var(--border-color)"
            }}
        >
            <div className="max-w-4xl mx-auto">
                <div
                    className="flex items-end gap-3 p-3 rounded-2xl shadow-lg transition-all duration-300 focus-within:border-orange-500/50 focus-within:shadow-[0_0_15px_rgba(249,115,22,0.08)] bg-[var(--bg-input)] border border-[var(--border-color)]"
                >
                    {/* Textarea */}
                    <textarea
                        rows={1}
                        className="flex-1 resize-none outline-none bg-transparent px-3 py-2 text-sm text-[var(--text-primary)] placeholder-gray-500 font-medium"
                        placeholder="Ask Rudra anything..."
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault();
                                handleSend();
                            }
                        }}
                        disabled={loading}
                    />

                    {/* Send Button */}
                    <button
                        onClick={handleSend}
                        disabled={loading || !message.trim()}
                        className={`p-3 rounded-xl font-semibold transition-all duration-300 flex items-center justify-center shrink-0 cursor-pointer ${
                            loading || !message.trim()
                                ? "opacity-35 cursor-not-allowed scale-100"
                                : "bg-[var(--accent-color)] hover:shadow-[0_0_15px_rgba(249,115,22,0.4)] hover:scale-105 active:scale-95"
                        }`}
                        style={{
                            background: !message.trim() && !loading ? "rgba(255,255,255,0.05)" : "var(--accent-color)",
                            color: "#fff"
                        }}
                    >
                        {loading ? (
                          <svg className="animate-spin h-5 w-5 text-white" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                          </svg>
                        ) : (
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M14 5l7 7m0 0l-7 7m7-7H3" />
                          </svg>
                        )}
                    </button>
                </div>

                {/* Small helper text */}
                <div className="text-[10px] sm:text-xs text-[var(--text-muted)] tracking-wider mt-2.5 text-center uppercase select-none opacity-60">
                  ⚡ Powered by Rudra 2.0 • Assistant can generate inaccurate responses.
                </div>
            </div>
        </div>
    );
}