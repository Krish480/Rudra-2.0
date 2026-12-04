"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import Sidebar from "@frontend/components/sidebar/Sidebar";
import ChatArea from "@frontend/components/chat/ChatArea";
import ChatInput from "@frontend/components/chat/ChatInput";
import Header from "@frontend/components/layout/Header";
import RudraPresence from "@frontend/components/presence/RudraPresence";
import { getAiSettings } from "@frontend/lib/aiSettings";
import { useTheme } from "@frontend/lib/theme";

export default function ChatView() {
  useTheme();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [message, setMessage] = useState("");
  const [conversations, setConversations] = useState([]);
  const [activeConversation, setActiveConversation] = useState(null);
  const [isAiResponding, setIsAiResponding] = useState(false);
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [isCreatingChat, setIsCreatingChat] = useState(false);
  const [error, setError] = useState(null);
  const [warningNotice, setWarningNotice] = useState(null);

  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isAuthChecked, setIsAuthChecked] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);

  // Presence Mode state
  const [presenceOpen, setPresenceOpen] = useState(false);
  const [presenceReply, setPresenceReply] = useState(null);

  const activeConversationRef = useRef(activeConversation);
  const skipFetchRef = useRef(null);

  useEffect(() => {
    activeConversationRef.current = activeConversation;
  }, [activeConversation]);

  const chatAbortControllerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (chatAbortControllerRef.current) {
        chatAbortControllerRef.current.abort();
      }
    };
  }, []);

  /* Open desktop sidebar automatically on >=768px viewports */
  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth >= 768) {
      setSidebarOpen(true);
    }
  }, []);

  /* Verify authentication via /api/auth/me (HttpOnly cookie sent automatically) */
  useEffect(() => {
    const checkAuth = async () => {
      try {
        const res = await fetch("/api/auth/me");
        if (res.ok) {
          const userData = await res.json();
          setCurrentUser(userData);
          setIsAuthenticated(true);
        } else {
          setCurrentUser(null);
          setIsAuthenticated(false);
          router.push("/login");
        }
      } catch (err) {
        console.error("Auth check failed:", err);
        setCurrentUser(null);
        setIsAuthenticated(false);
        router.push("/login");
      } finally {
        setIsAuthChecked(true);
      }
    };

    checkAuth();
    window.addEventListener("auth-change", checkAuth);
    return () => window.removeEventListener("auth-change", checkAuth);
  }, [router]);

  /* Load Conversations */
  useEffect(() => {
    if (!isAuthChecked || !isAuthenticated) return;

    const fetchConversations = async () => {
      try {
        const res = await fetch("/api/conversations");

        if (res.ok) {
          const data = await res.json();
          setConversations(data);
        } else if (res.status === 401 || res.status === 403) {
          router.push("/login");
        }
      } catch (err) {
        console.error("Failed to load conversations:", err);
      }
    };

    fetchConversations();
  }, [isAuthenticated, isAuthChecked, router]);

  const latestFetchIdRef = useRef(null);

  /* Fetch Messages for a given conversation ID */
  const fetchMessages = useCallback(async (id) => {
    if (!id || !isAuthenticated) return;
    latestFetchIdRef.current = id;
    try {
      setIsChatLoading(true);
      setMessages([]);
      const res = await fetch(`/api/messages/${id}`);
      if (res.ok) {
        const data = await res.json();
        // Prevent stale data overwrite: only update if the conversation is still active
        if (latestFetchIdRef.current === id) {
          setMessages(data);
        }
      } else if (res.status === 401 || res.status === 403) {
        router.push("/login");
      }
    } catch (err) {
      console.error("Failed to load messages:", err);
    } finally {
      if (latestFetchIdRef.current === id) {
        setIsChatLoading(false);
      }
    }
  }, [isAuthenticated, router]);

  /* Load Messages When Chat Changes */
  useEffect(() => {
    if (isAuthChecked && isAuthenticated && activeConversation) {
      if (skipFetchRef.current === activeConversation) {
        skipFetchRef.current = null;
      } else {
        fetchMessages(activeConversation);
      }
    }
  }, [activeConversation, isAuthenticated, isAuthChecked, fetchMessages]);

  /* Create New Chat manually */
  const createNewChat = async () => {
    if (!isAuthenticated || isCreatingChat) return;

    setError(null);

    if (chatAbortControllerRef.current) {
      chatAbortControllerRef.current.abort();
      chatAbortControllerRef.current = null;
    }
    setIsAiResponding(false);

    try {
      setIsCreatingChat(true);
      const res = await fetch("/api/conversations", {
        method: "POST",
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.message || "Failed to create conversation");
      }

      const data = await res.json();

      setConversations((prev) => [
        { id: data.conversationId, title: "New Chat" },
        ...prev,
      ]);

      skipFetchRef.current = data.conversationId;
      setActiveConversation(data.conversationId);
      setMessages([]);
    } catch (err) {
      console.error(err);
      setError(err.message || "Could not create a new chat. Please try again.");
    } finally {
      setIsCreatingChat(false);
    }
  };

  /* Load Selected Conversation */
  const loadConversation = (id) => {
    if (chatAbortControllerRef.current) {
      chatAbortControllerRef.current.abort();
      chatAbortControllerRef.current = null;
    }
    setIsAiResponding(false);
    setActiveConversation(id);
  };

  /* Rename Conversation */
  const renameConversation = useCallback(async (id, newTitle) => {
    const res = await fetch(`/api/conversations/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: newTitle }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || "Failed to rename conversation");
    }

    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, title: data.title } : c))
    );
  }, []);

  /* Delete Conversation */
  const deleteConversation = useCallback(async (id) => {
    const res = await fetch(`/api/conversations/${id}`, {
      method: "DELETE",
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || "Failed to delete conversation");
    }

    setConversations((prev) => prev.filter((c) => c.id !== id));

    if (activeConversationRef.current === id) {
      if (chatAbortControllerRef.current) {
        chatAbortControllerRef.current.abort();
        chatAbortControllerRef.current = null;
      }
      setIsAiResponding(false);
      setActiveConversation(null);
      setMessages([]);
    }
  }, []);

  const handleShowWarning = useCallback((notice) => {
    setError(null);
    setWarningNotice(notice);
  }, []);

  /* Core Send Logic (shared by normal chat + presence) */

  const sendMessageCore = useCallback(async (textToSend, { isPresence = false } = {}) => {
    if (!textToSend || !isAuthenticated || isAiResponding) {
      return;
    }
    setError(null);
    setWarningNotice(null);

    if (chatAbortControllerRef.current) {
      chatAbortControllerRef.current.abort();
    }
    const controller = new AbortController();
    chatAbortControllerRef.current = controller;

    let conversationId = activeConversation;
    let userMessage = null;

    try {
      setIsAiResponding(true);

      // If no active conversation → create one
      if (!conversationId) {
        const res = await fetch("/api/conversations", {
          method: "POST",
          signal: controller.signal,
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.message || "Failed to initialize conversation");
        }

        const data = await res.json();

        if (activeConversationRef.current !== null) {
          return;
        }

        conversationId = data.conversationId;
        skipFetchRef.current = conversationId;
        setActiveConversation(conversationId);

        // Instantly update sidebar state so the new conversation list item shows up
        setConversations((prev) => [
          { id: conversationId, title: "New Chat" },
          ...prev,
        ]);
      }

      // Add user message to UI immediately for responsive feel
      userMessage = {
        id: `temp-user-${Date.now()}-${Math.random()}`,
        role: "user",
        content: textToSend,
      };
      setMessages((prev) => [...prev, userMessage]);
      if (!isPresence) {
        setMessage("");
      }

      const { selectedModel } = getAiSettings();

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: textToSend,
          conversationId,
          isPresence,
          model: selectedModel,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.message || "Failed to get response from assistant");
      }

      const contentType = res.headers.get("content-type") || "";

      if (!isPresence && contentType.includes("text/event-stream") && res.body) {
        const assistantMsgId = `temp-assistant-${Date.now()}-${Math.random()}`;
        let streamedText = "";
        let hasInsertedBubble = false;

        const reader = res.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let buffer = "";

        const upsertStreamingBubble = (nextContent, streamingFlag) => {
          if (!hasInsertedBubble) {
            hasInsertedBubble = true;
            setMessages((prev) => [
              ...prev,
              {
                id: assistantMsgId,
                role: "assistant",
                content: nextContent,
                isStreaming: streamingFlag,
              },
            ]);
          } else {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId
                  ? { ...m, content: nextContent, isStreaming: streamingFlag }
                  : m
              )
            );
          }
        };

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;

          if (activeConversationRef.current !== conversationId) {
            await reader.cancel().catch(() => {});
            return;
          }

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() || "";

          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith("data:")) continue;
            const payloadStr = line.slice(5).trim();
            if (!payloadStr) continue;

            let eventData;
            try {
              eventData = JSON.parse(payloadStr);
            } catch {
              continue;
            }

            if (eventData.error) {
              if (hasInsertedBubble) {
                upsertStreamingBubble(streamedText, false);
              }
              throw new Error(eventData.error);
            }

            if (eventData.fallbackNotice) {
              setError(null);
              setWarningNotice(eventData.fallbackNotice);
            }

            if (typeof eventData.replace === "string") {
              streamedText = eventData.replace;
              upsertStreamingBubble(streamedText, true);
            } else if (typeof eventData.token === "string") {
              streamedText += eventData.token;
              upsertStreamingBubble(streamedText, true);
            }

            if (eventData.done) {
              if (hasInsertedBubble) {
                upsertStreamingBubble(streamedText, false);
              }
              if (eventData.fallbackNotice) {
                setError(null);
                setWarningNotice(eventData.fallbackNotice);
              }
              if (eventData.title) {
                setConversations((prev) =>
                  prev.map((c) => (c.id === conversationId ? { ...c, title: eventData.title } : c))
                );
              }
            }
          }
        }

        if (hasInsertedBubble) {
          upsertStreamingBubble(streamedText, false);
        }
        return;
      }

      const data = await res.json();

      if (activeConversationRef.current !== conversationId) {
        return;
      }

      // Add assistant response to UI (JSON mode / Presence)
      setMessages((prev) => [
        ...prev,
        {
          id: `temp-assistant-${Date.now()}-${Math.random()}`,
          role: "assistant",
          content: data.reply,
        },
      ]);

      // Instantly update sidebar title if a new title was generated
      if (data.title) {
        setConversations((prev) =>
          prev.map((c) => (c.id === conversationId ? { ...c, title: data.title } : c))
        );
      }

      if (data.fallbackNotice) {
        setError(null);
        setWarningNotice(data.fallbackNotice);
      }

      // If this is a Presence Mode message, surface the reply
      if (isPresence) {
        setPresenceReply(data.reply);
      }
    } catch (err) {
      if (err.name === "AbortError") {
        return;
      }
      console.error("Send Message Error:", err);
      const errMsg = err.message || "Connection error. Failed to send message.";
      setWarningNotice(null);
      setError(errMsg);

      if (!isPresence) {
        // Restore user's message to composer
        setMessage(textToSend);
      }
      // Remove the optimistically added user message from messages list
      if (userMessage) {
        setMessages((prev) => prev.filter((m) => m.id !== userMessage.id));
      }
    } finally {
      if (chatAbortControllerRef.current === controller) {
        setIsAiResponding(false);
      }
    }
  }, [isAuthenticated, isAiResponding, activeConversation]);

  /* Normal chat send — wraps core with trimmed message */
  const sendMessage = useCallback(async () => {
    const textToSend = message.trim();
    if (!textToSend) return;
    await sendMessageCore(textToSend, { isPresence: false });
  }, [message, sendMessageCore]);

  /* Presence mode send — takes text directly */
  const sendPresenceMessage = useCallback(async (text) => {
    await sendMessageCore(text, { isPresence: true });
  }, [sendMessageCore]);

  /* Presence mode handlers */
  const openPresence = useCallback(() => {
    setPresenceOpen(true);
  }, []);

  const closePresence = useCallback(() => {
    setPresenceOpen(false);
    setPresenceReply(null);
  }, []);

  const clearPresenceReply = useCallback(() => {
    setPresenceReply(null);
  }, []);

  const [scrollToBottomTick, setScrollToBottomTick] = useState(0);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const handleScrollToBottom = useCallback(() => {
    setScrollToBottomTick((t) => t + 1);
  }, []);

  const activeConversationObj = conversations.find((c) => c.id === activeConversation);
  const activeTitle = activeConversationObj?.title || null;

  if (!isAuthChecked || !isAuthenticated) {
    return (
      <div className="h-[100dvh] w-full relative flex items-center justify-center futuristic-bg bg-[var(--bg-main)]">
        <div className="flex flex-col items-center gap-4 select-none">
          <svg className="animate-spin h-8 w-8 text-[var(--accent-color)]" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
          </svg>
          <p className="text-xs font-semibold tracking-widest text-[var(--text-muted)] uppercase">
            Connecting to Rudra...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden relative futuristic-bg bg-[var(--bg-main)]">
      {/* Sidebar Drawer / Collapsible Desktop Panel */}
      <Sidebar
        sidebarOpen={sidebarOpen}
        setSidebarOpen={setSidebarOpen}
        user={currentUser}
        conversations={conversations}
        activeConversation={activeConversation}
        createNewChat={createNewChat}
        loadConversation={loadConversation}
        renameConversation={renameConversation}
        deleteConversation={deleteConversation}
        isCreatingChat={isCreatingChat}
      />

      {/* Main Column: Pinned Header + Scrollable ChatArea + Pinned ChatInput */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden relative z-10">
        <Header
          sidebarOpen={sidebarOpen}
          onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
          activeTitle={activeTitle}
          onNewChat={createNewChat}
          isCreatingChat={isCreatingChat}
        />

        <ChatArea
          scrollToBottomTick={scrollToBottomTick}
          onScrollBottomChange={setShowScrollBottom}
          messages={messages}
          loading={isAiResponding}
          isChatLoading={isChatLoading}
          onQuickAction={setMessage}
          onVoiceNotice={handleShowWarning}
          user={currentUser}
        />

        <ChatInput
          message={message}
          setMessage={setMessage}
          sendMessage={sendMessage}
          loading={isAiResponding}
          error={error}
          setError={setError}
          warningNotice={warningNotice}
          onDismissWarning={() => setWarningNotice(null)}
          onActivatePresence={openPresence}
          showScrollBottom={showScrollBottom}
          onScrollToBottom={handleScrollToBottom}
        />
      </div>

      {/* Rudra Presence Mode Overlay */}
      <RudraPresence
        isOpen={presenceOpen}
        onClose={closePresence}
        sendPresenceMessage={sendPresenceMessage}
        isAiResponding={isAiResponding}
        presenceReply={presenceReply}
        clearPresenceReply={clearPresenceReply}
      />
    </div>
  );
}
