// API route for handling chat messages

import { NextResponse } from "next/server";
import axios from "axios";
import pool from "@/lib/db";
import { authenticateRequest } from "@/lib/auth";
import config from "@/lib/config";
import { parseJsonBody, validateString, validatePositiveInt, validateSameOrigin } from "@/lib/validation";
import { createRateLimiter, rateLimitResponse } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";

// Rate limiter: 20 chat messages per authenticated user per 15 minutes.
// Each chat request can trigger up to 3 OpenRouter API calls + multiple DB writes,
// making it the most resource-intensive endpoint.
const chatLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, maxAttempts: 20 });

// Asynchronous Background Memory Extraction
async function extractAndSaveMemory(userId, userMessage, requestId) {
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
            const ALLOWED_TYPES = ['name', 'goal', 'interest', 'topic', 'preference'];

            for (const item of extracted) {
                if (!ALLOWED_TYPES.includes(item.type) || !item.content) {
                    continue;
                }

                // Atomic upsert: if (user_id, memory_type) already exists, update content only.
                // user_id is always the authenticated user's id — never taken from the LLM payload.
                await pool.query(
                    `INSERT INTO memories (user_id, memory_type, content)
                     VALUES (?, ?, ?)
                     ON DUPLICATE KEY UPDATE
                         content = VALUES(content)`,
                    [userId, item.type, item.content]
                );
            }
        }
    } catch (e) {
        logger.error("Memory extraction failed", { requestId, route: "/api/chat", error: e.message, provider: "openrouter" });
    }
}

export async function POST(req) {
    const requestId = logger.generateRequestId();

    try {
        if (!validateSameOrigin(req)) {
            return NextResponse.json({ message: "Cross-origin request forbidden" }, { status: 403 });
        }
        const auth = authenticateRequest(req);
        if (auth.error) {
            return NextResponse.json({ message: auth.error }, { status: auth.status });
        }
        const decoded = auth.decoded;

        const userId = validatePositiveInt(decoded.id);
        if (!userId) {
            return NextResponse.json({ message: "Invalid user token identity" }, { status: 401 });
        }

        const { data, errorResponse } = await parseJsonBody(req);
        if (errorResponse) return errorResponse;

        const message = validateString(data.message, { minLength: 1, maxLength: 4000 });
        const conversationId = validatePositiveInt(data.conversationId);
        const isPresence = data.isPresence === true;

        if (!message || !conversationId) {
            return NextResponse.json({ message: "Valid message (max 4000 characters) and Conversation ID are required" }, { status: 400 });
        }

        // Rate-limit check (after auth + validation, before any DB queries or API calls)
        const limit = chatLimiter.check(`chat:${userId}`);
        if (!limit.allowed) {
            return rateLimitResponse(limit.retryAfterMs);
        }

        // Verify conversation ownership
        const [conversations] = await pool.query(
            "SELECT id FROM conversations WHERE id = ? AND user_id = ?",
            [conversationId, userId]
        );

        if (conversations.length === 0) {
            return NextResponse.json({ message: "Conversation not found" }, { status: 404 });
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

                // Update title in DB (enforcing user_id scoping for defense-in-depth)
                await pool.query(
                    "UPDATE conversations SET title = ? WHERE id = ? AND user_id = ?",
                    [generatedTitle, conversationId, userId]
                );
            } catch (titleError) {
                logger.warn("Title generation failed, using fallback", { requestId, route: "/api/chat", error: titleError.message });
                generatedTitle = message.trim().substring(0, 30);
                if (message.length > 30) generatedTitle += "...";
                try {
                    await pool.query(
                        "UPDATE conversations SET title = ? WHERE id = ? AND user_id = ?",
                        [generatedTitle, conversationId, userId]
                    );
                } catch (dbErr) {
                    logger.error("Fallback title update failed", { requestId, route: "/api/chat", error: dbErr.message || dbErr.code });
                }
            }
        }

        // Save user message
        await pool.query(
            "INSERT INTO messages (user_id, role, content, conversation_id) VALUES (?, ?, ?, ?)",
            [userId, "user", message, conversationId]
        );


        // Run memory extraction asynchronously in the background so it doesn't delay chat latency
        extractAndSaveMemory(userId, message, requestId);

        // Fetch User's memories to inject into system prompt
        const [memories] = await pool.query(
            "SELECT memory_type, content FROM memories WHERE user_id = ?",
            [userId]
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

        // Select the appropriate system prompt based on interaction mode.
        // Presence (voice) mode requires short, natural spoken responses.
        // Normal chat mode allows detailed, markdown-formatted answers.
        const systemPrompt = isPresence
            ? `You are Rudra, a friendly and intelligent voice assistant having a real-time spoken conversation.
${memoriesContext}

CRITICAL VOICE RESPONSE RULES:
- Respond in 1 to 3 short sentences maximum.
- Speak naturally, as if talking to a friend — warm, clear, and concise.
- NEVER use markdown formatting: no headings, no bullet points, no bold, no code blocks, no lists.
- NEVER include code snippets or examples unless the user explicitly asks you to write code.
- If the topic is complex, give a brief summary and offer to explain more.
- Use plain conversational English. Avoid technical jargon unless the user used it first.
- Do not start with "Sure!" or "Great question!" — just answer directly.
- Remember user preferences and context naturally without mentioning your memory system.`
            : `You are Rudra 2.0, a premium, highly helpful and intelligent virtual assistant. Speak clearly, politely, and professionally. Support standard markdown formatting in your answers.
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
            logger.error("OpenRouter API Error", { requestId, route: "/api/chat", error: apiError.message, provider: "openrouter" });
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
            [userId, "assistant", aiReply, conversationId]
        );

        return NextResponse.json({ reply: aiReply, title: generatedTitle });

    } catch (error) {
        logger.error("Chat Server Error", { requestId, route: "/api/chat", error: error.message || error.code });
        return NextResponse.json({ message: "An unexpected server error occurred." }, { status: 500 });
    }
}