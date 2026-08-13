// API route for handling chat messages

import { NextResponse } from "next/server";
import axios from "axios";
import pool from "@/lib/db";
import { verifyToken } from "@/lib/auth";
import config from "@/lib/config";

// Asynchronous Background Memory Extraction
async function extractAndSaveMemory(userId, userMessage) {
    try {
        const response = await axios.post(
            "https://openrouter.ai/api/v1/chat/completions",
            {
                model: "openrouter/free",
                messages: [
                    {
                        role: "system",
                        content: `You are a memory extraction utility. Analyze the user's message and identify any personal facts, preferences, names, interests, or long-term goals.
                        If any are found, respond ONLY with a JSON array of objects representing the memories to save.
                        Each object must have "type" (one of: 'name', 'goal', 'interest', 'topic', 'preference') and "content" (the detailed fact to remember).
                        If no personal information is being shared or declared, respond with exactly: []
                        Do not explain, do not add markdown code blocks, do not output any other text than raw JSON.`
                    },
                    { role: "user", content: userMessage }
                ]
            },
            {
                headers: {
                    Authorization: `Bearer ${config.openRouter.apiKey}`,
                    "Content-Type": "application/json",
                    "HTTP-Referer": "http://localhost:3000",
                    "X-Title": "Rudra 2.0"
                },
                timeout: 6000
            }
        );

        let content = response.data.choices[0].message.content.trim();

        // Extract JSON block in case LLM wraps it inside markdown fences
        if (content.includes("```")) {
            const matches = content.match(/\[[\s\S]*\]/);
            if (matches) content = matches[0];
        }

        const extracted = JSON.parse(content);

        if (Array.isArray(extracted) && extracted.length > 0) {
            for (const item of extracted) {
                if (['name', 'goal', 'interest', 'topic', 'preference'].includes(item.type) && item.content) {
                    // Check if memory type already exists for the user
                    const [existing] = await pool.query(
                        "SELECT * FROM memories WHERE user_id = ? AND memory_type = ?",
                        [userId, item.type]
                    );

                    if (existing.length > 0) {
                        // Update existing memory
                        await pool.query(
                            "UPDATE memories SET content = ? WHERE user_id = ? AND memory_type = ?",
                            [item.content, userId, item.type]
                        );
                    } else {
                        // Insert new memory
                        await pool.query(
                            "INSERT INTO memories (user_id, memory_type, content) VALUES (?, ?, ?)",
                            [userId, item.type, item.content]
                        );
                    }
                }
            }
        }
    } catch (e) {
        console.error("Memory extraction failed:", e.message);
    }
}

export async function POST(req) {
    try {
        const authHeader = req.headers.get("authorization");

        if (!authHeader) {
            return NextResponse.json({ message: "No token provided" }, { status: 401 });
        }

        const token = authHeader.split(" ")[1];
        const decoded = verifyToken(token);

        if (!decoded) {
            return NextResponse.json({ message: "Invalid token" }, { status: 401 });
        }

        const { message, conversationId } = await req.json();

        if (!message || !conversationId) {
            return NextResponse.json({ message: "Message and Conversation ID are required" }, { status: 400 });
        }

        // Initialize memories table if it does not exist (robust automated startup helper)
        await pool.query(`
            CREATE TABLE IF NOT EXISTS memories (
                id INT AUTO_INCREMENT PRIMARY KEY,
                user_id INT NOT NULL,
                memory_type VARCHAR(100) NOT NULL,
                content TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);

        // Verify conversation ownership
        const [conversations] = await pool.query(
            "SELECT * FROM conversations WHERE id = ? AND user_id = ?",
            [conversationId, decoded.id]
        );

        if (conversations.length === 0) {
            return NextResponse.json({ message: "Conversation not found or unauthorized access" }, { status: 403 });
        }

        // Check if this is the first message in this conversation
        const [existingMsgs] = await pool.query(
            "SELECT id FROM messages WHERE conversation_id = ? LIMIT 1",
            [conversationId]
        );
        const isFirstMessage = existingMsgs.length === 0;

        let generatedTitle = null;
        if (isFirstMessage) {
            try {
                const response = await axios.post(
                    "https://openrouter.ai/api/v1/chat/completions",
                    {
                        model: "openrouter/free",
                        messages: [
                            {
                                role: "system",
                                content: `You are a conversation title generator. Analyze the user's message and generate a highly clean, short, professional title.
                                Follow these rules:
                                1. Maximum 4 to 5 words (30-40 characters).
                                2. Do NOT use quotes, emojis, or punctuation.
                                3. Use standard Title Case.
                                4. Output ONLY the raw title text. Do not explain.`
                            },
                            { role: "user", content: message }
                        ]
                    },
                    {
                        headers: {
                            Authorization: `Bearer ${config.openRouter.apiKey}`,
                            "Content-Type": "application/json",
                            "HTTP-Referer": "http://localhost:3000",
                            "X-Title": "Rudra 2.0"
                        },
                        timeout: 5000
                    }
                );

                generatedTitle = response.data.choices[0].message.content.trim();
                generatedTitle = generatedTitle.replace(/^["']|["']$/g, "").replace(/`/g, "").trim();
                if (generatedTitle.length > 50) generatedTitle = generatedTitle.substring(0, 47) + "...";
                
                // Update title in DB
                await pool.query(
                    "UPDATE conversations SET title = ? WHERE id = ?",
                    [generatedTitle, conversationId]
                );
            } catch (titleError) {
                console.error("Title generation failed, using fallback:", titleError.message);
                generatedTitle = message.trim().substring(0, 30);
                if (message.length > 30) generatedTitle += "...";
                try {
                    await pool.query(
                        "UPDATE conversations SET title = ? WHERE id = ?",
                        [generatedTitle, conversationId]
                    );
                } catch (dbErr) {
                    console.error("Fallback title update failed:", dbErr);
                }
            }
        }

        // Save user message
        await pool.query(
            "INSERT INTO messages (user_id, role, content, conversation_id) VALUES (?, ?, ?, ?)",
            [decoded.id, "user", message, conversationId]
        );


        // Run memory extraction asynchronously in the background so it doesn't delay chat latency
        extractAndSaveMemory(decoded.id, message);

        // Fetch User's memories to inject into system prompt
        const [memories] = await pool.query(
            "SELECT memory_type, content FROM memories WHERE user_id = ?",
            [decoded.id]
        );

        let memoriesContext = "";
        if (memories.length > 0) {
            memoriesContext = "\n[USER PROFILE MEMORY]: Here is what you remember about this user from previous chats:\n" +
                memories.map(m => `- ${m.memory_type.toUpperCase()}: ${m.content}`).join("\n");
        }

        // Fetch last 10 messages of the conversation for full contextual memory
        const [historyRows] = await pool.query(
            "SELECT role, content FROM messages WHERE conversation_id = ? ORDER BY id DESC LIMIT 10",
            [conversationId]
        );

        // Reverse to ensure chronological order (ASC)
        const messageHistory = historyRows.reverse().map(row => ({
            role: row.role,
            content: row.content
        }));

        const systemPrompt = `You are Rudra 2.0, a premium, highly helpful and intelligent virtual assistant. Speak clearly, politely, and professionally. Support standard markdown formatting in your answers.
${memoriesContext}
Ensure you remember these user preferences, goals, and interests, referencing them naturally if appropriate. Do not explicitly say 'According to my database' or 'As you told me before' unless it fits the context naturally.`;

        // OpenRouter API Call with full memory context
        let response;
        try {
            response = await axios.post(
                "https://openrouter.ai/api/v1/chat/completions",
                {
                    model: "openrouter/free",
                    messages: [
                        { role: "system", content: systemPrompt },
                        ...messageHistory
                    ]
                },
                {
                    headers: {
                        Authorization: `Bearer ${config.openRouter.apiKey}`,
                        "Content-Type": "application/json",
                        "HTTP-Referer": "http://localhost:3000",
                        "X-Title": "Rudra 2.0"
                    },
                    timeout: 15000 // 15 seconds timeout
                }
            );
        } catch (apiError) {
            console.error("OpenRouter API Error:", apiError.message);
            return NextResponse.json(
                { message: "Failed to connect to Rudra AI service. Please try again later." },
                { status: 502 }
            );
        }

        if (!response.data || !response.data.choices || response.data.choices.length === 0) {
            return NextResponse.json(
                { message: "No response received from Rudra AI service." },
                { status: 502 }
            );
        }

        const aiReply = response.data.choices[0].message.content;

        // Save AI reply linked with the conversation_id
        await pool.query(
            "INSERT INTO messages (user_id, role, content, conversation_id) VALUES (?, ?, ?, ?)",
            [decoded.id, "assistant", aiReply, conversationId]
        );

        return NextResponse.json({ reply: aiReply, title: generatedTitle });

    } catch (error) {
        console.error("Chat Server Error:", error);
        return NextResponse.json({ message: "An unexpected server error occurred." }, { status: 500 });
    }
}