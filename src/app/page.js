"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import Sidebar from "@/components/sidebar/Sidebar";
import ChatArea from "@/components/chat/ChatArea";
import ChatInput from "@/components/chat/ChatInput";
import Header from "@/components/layout/Header";

export default function Home() {
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [message, setMessage] = useState("");
  const [conversations, setConversations] = useState([]);
  const [activeConversation, setActiveConversation] = useState(null);
  const [isAiResponding, setIsAiResponding] = useState(false);
  const [isChatLoading, setIsChatLoading] = useState(false);

  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isAuthChecked, setIsAuthChecked] = useState(false);

  const activeConversationRef = useRef(activeConversation);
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

  /* Verify authentication via /api/auth/me (HttpOnly cookie sent automatically) */
  useEffect(() => {
    const checkAuth = async () => {
      try {
        const res = await fetch("/api/auth/me");
        if (res.ok) {
          setIsAuthenticated(true);
        } else {
          setIsAuthenticated(false);
          router.push("/login");
        }
      } catch (error) {
        console.error("Auth check failed:", error);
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
      } catch (error) {
        console.error("Failed to load conversations:", error);
      }
    };

    fetchConversations();
  }, [isAuthenticated, isAuthChecked, router]);

  /* Fetch Messages for a given conversation ID */
  const fetchMessages = useCallback(async (id) => {
    if (!id || !isAuthenticated) return;
    try {
      setIsChatLoading(true);
      setMessages([]); // Clear previous messages immediately to avoid screen flashes
      const res = await fetch(`/api/messages/${id}`);
      if (res.ok) {
        const data = await res.json();
        setMessages(data);
      } else if (res.status === 401 || res.status === 403) {
        router.push("/login");
      }
    } catch (error) {
      console.error("Failed to load messages:", error);
    } finally {
      setIsChatLoading(false);
    }
  }, [isAuthenticated, router]);

  /* Load Messages When Chat Changes */
  useEffect(() => {
    if (isAuthChecked && isAuthenticated && activeConversation) {
      fetchMessages(activeConversation);
    }
  }, [activeConversation, isAuthenticated, isAuthChecked, fetchMessages]);

  /* Create New Chat manually */
  const createNewChat = async () => {
    if (!isAuthenticated) return;

    if (chatAbortControllerRef.current) {
      chatAbortControllerRef.current.abort();
      chatAbortControllerRef.current = null;
    }
    setIsAiResponding(false);

    try {
      const res = await fetch("/api/conversations", {
        method: "POST"
      });

      if (!res.ok) throw new Error("Failed to create conversation");

      const data = await res.json();

      setConversations((prev) => [
        { id: data.conversationId, title: "New Chat" },
        ...prev
      ]);

      setActiveConversation(data.conversationId);
      setMessages([]);
    } catch (error) {
      console.error(error);
      alert("Could not create a new chat. Please try again.");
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

  /* Send Message */
  const sendMessage = async () => {
    const textToSend = message.trim();
    if (!textToSend || !isAuthenticated || isAiResponding) return;

    if (chatAbortControllerRef.current) {
      chatAbortControllerRef.current.abort();
    }
    const controller = new AbortController();
    chatAbortControllerRef.current = controller;

    let conversationId = activeConversation;

    try {
      setIsAiResponding(true);

      // If no active conversation → create one
      if (!conversationId) {
        const res = await fetch("/api/conversations", {
          method: "POST",
          signal: controller.signal
        });

        if (!res.ok) throw new Error("Failed to initialize conversation");

        const data = await res.json();

        if (activeConversationRef.current !== null) {
          return;
        }

        conversationId = data.conversationId;
        setActiveConversation(conversationId);

        // Instantly update sidebar state so the new conversation list item shows up
        setConversations((prev) => [
          { id: conversationId, title: "New Chat" },
          ...prev
        ]);
      }

      // Add user message to UI immediately for responsive feel
      const userMessage = {
        id: `temp-user-${Date.now()}-${Math.random()}`,
        role: "user",
        content: textToSend
      };
      setMessages(prev => [...prev, userMessage]);
      setMessage("");

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          message: textToSend,
          conversationId
        }),
        signal: controller.signal
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || "Failed to get response from assistant");
      }

      const data = await res.json();

      if (activeConversationRef.current !== conversationId) {
        return;
      }

      // Add assistant response to UI
      setMessages(prev => [
        ...prev,
        {
          id: `temp-assistant-${Date.now()}-${Math.random()}`,
          role: "assistant",
          content: data.reply
        }
      ]);

      // Instantly update sidebar title if a new title was generated
      if (data.title) {
        setConversations(prev =>
          prev.map(c => (c.id === conversationId ? { ...c, title: data.title } : c))
        );
      }

    } catch (error) {
      if (error.name === "AbortError") {
        return;
      }
      console.error("Send Message Error:", error);
      alert(error.message || "Connection error. Failed to send message.");
    } finally {
      if (activeConversationRef.current === conversationId) {
        setIsAiResponding(false);
      }
    }
  };

  if (!isAuthChecked || !isAuthenticated) {
    return (
      <div className="h-screen w-screen relative flex items-center justify-center futuristic-bg bg-[var(--bg-main)]">
        <div className="flex flex-col items-center gap-4 select-none">
          <svg className="animate-spin h-10 w-10 text-[var(--accent-color)]" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
          </svg>
          <p className="text-sm font-semibold tracking-widest text-[var(--text-muted)] uppercase animate-pulse">
            Connecting to Rudra...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen w-screen relative futuristic-bg overflow-hidden bg-[var(--bg-main)]">

      {/* Fixed Header */}
      <Header setSidebarOpen={setSidebarOpen} />

      {/* Main Chat Frame */}
      <main className="absolute inset-0 z-10 flex flex-col overflow-hidden">
        {/* Scrollable messages container */}
        <ChatArea messages={messages} loading={isAiResponding} isChatLoading={isChatLoading} />
      </main>

      {/* Dedicated Fixed Bottom Input Dock */}
      <ChatInput
        message={message}
        setMessage={setMessage}
        sendMessage={sendMessage}
        loading={isAiResponding}
      />

      {/* Sidebar Drawer Panel */}
      <Sidebar
        sidebarOpen={sidebarOpen}
        setSidebarOpen={setSidebarOpen}
        conversations={conversations}
        activeConversation={activeConversation}
        createNewChat={createNewChat}
        loadConversation={loadConversation}
      />
    </div>
  );
}