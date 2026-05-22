import React from 'react'

const MessageBubble = ({ role, content }) => {
    return (
        <div className={`flex ${role === "user" ? "justify-end" : "justify-start"}`}>
            <div
                className={`max-w-2xl px-6 py-4 rounded-2xl text-sm leading-relaxed ${role === "user"
                        ? "bg-[var(--rudra-accent)] text-white"
                        : "bg-[var(--rudra-card)]"
                    }`}
            >
                {content}
            </div>
        </div>
    )
}

export default MessageBubble