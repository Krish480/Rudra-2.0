"use client";

import { useState, useEffect, useCallback } from "react";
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
    setActiveConversation(id);
    fetchMessages(id); // Immediately fetch messages using clicked ID directly (prevents React stale state lag)
  };

  /* Send Message */
  const sendMessage = async () => {
    const textToSend = message.trim();
    if (!textToSend || !isAuthenticated || isAiResponding) return;

    let conversationId = activeConversation;

    try {
      setIsAiResponding(true);

      // If no active conversation → create one
      if (!conversationId) {
        const res = await fetch("/api/conversations", {
          method: "POST"
        });

        if (!res.ok) throw new Error("Failed to initialize conversation");

        const data = await res.json();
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
        })
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || "Failed to get response from assistant");
      }

      const data = await res.json();

      // Add assistant response to UI
      setMessages(prev => [
        ...prev,
        { role: "assistant", content: data.reply }
      ]);

      // Instantly update sidebar title if a new title was generated
      if (data.title) {
        setConversations(prev =>
          prev.map(c => (c.id === conversationId ? { ...c, title: data.title } : c))
        );
      }

    } catch (error) {
      console.error("Send Message Error:", error);
      alert(error.message || "Connection error. Failed to send message.");
    } finally {
      setIsAiResponding(false);
    }
  };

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