"use client";

export default function ChatInput({ message, setMessage, sendMessage, loading }) {
    const handleSend = async () => {
        if (!message.trim() || loading) return;
        await sendMessage();
    };

    return (
        <div className="fixed bottom-0 left-0 right-0 z-20 px-6 pt-4 pb-3 bg-gradient-to-t from-[var(--bg-main)] via-[var(--bg-main)]/95 to-transparent select-none">
            <div className="max-w-4xl mx-auto">
                <div
                    className="flex items-end gap-3 p-3.5 rounded-2xl shadow-xl transition-all duration-300 focus-within:border-[var(--accent-color)]/70 focus-within:shadow-[0_0_20px_var(--accent-glow)] bg-[var(--bg-input)] backdrop-blur-md border border-[var(--border-color)]"
                >
                    {/* Textarea */}
                    <textarea
                        rows={1}
                        className="flex-1 resize-none outline-none bg-transparent px-3 py-2 text-sm text-[var(--text-primary)] placeholder-gray-500 font-medium scrollbar-none"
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
                                ? "opacity-25 cursor-not-allowed scale-100 bg-white/[0.03]"
                                : "bg-[var(--accent-color)] hover:shadow-[0_0_15px_var(--accent-glow)] hover:scale-[1.05] active:scale-[0.97]"
                        }`}
                        style={{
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
                <div className="text-[10px] sm:text-xs text-[var(--text-muted)] tracking-wider mt-2 text-center uppercase select-none opacity-50 font-semibold">
                  ⚡ Powered by Rudra 2.0 • Dynamic persistent memory active
                </div>
            </div>
        </div>
    );
}
