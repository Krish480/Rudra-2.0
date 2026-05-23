"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Sidebar from "./components/Sidebar";
import ChatArea from "./components/ChatArea";
import ChatInput from "./components/ChatInput";

export default function Home() {
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [message, setMessage] = useState("");
  const [conversations, setConversations] = useState([]);
  const [activeConversation, setActiveConversation] = useState(null);
  const [isAiResponding, setIsAiResponding] = useState(false);
  const [isChatLoading, setIsChatLoading] = useState(false);

  const token =
    typeof window !== "undefined"
      ? localStorage.getItem("token")
      : null;

  /* Redirect if not logged in */
  useEffect(() => {
    if (!token) {
      router.push("/login");
    }
  }, [token, router]);

  /* Load Conversations */
  useEffect(() => {
    if (!token) return;

    const fetchConversations = async () => {
      try {
        const res = await fetch("/api/conversations", {
          headers: {
            Authorization: `Bearer ${token}`
          }
        });

        if (res.ok) {
          const data = await res.json();
          setConversations(data);
        } else if (res.status === 401 || res.status === 403) {
          localStorage.removeItem("token");
          router.push("/login");
        }
      } catch (error) {
        console.error("Failed to load conversations:", error);
      }
    };

    fetchConversations();
  }, [token, router]);

  /* Load Messages When Chat Changes */
  useEffect(() => {
    if (!activeConversation || !token) return;

    const fetchMessages = async () => {
      try {
        setIsChatLoading(true);
        const res = await fetch(`/api/messages/${activeConversation}`, {
          headers: {
            Authorization: `Bearer ${token}`
          }
        });
        if (res.ok) {
          const data = await res.json();
          setMessages(data);
        } else if (res.status === 401 || res.status === 403) {
          localStorage.removeItem("token");
          router.push("/login");
        }
      } catch (error) {
        console.error("Failed to load messages:", error);
      } finally {
        setIsChatLoading(false);
      }
    };

    fetchMessages();
  }, [activeConversation, token, router]);

  /* Create New Chat manually */
  const createNewChat = async () => {
    if (!token) return;

    try {
      const res = await fetch("/api/conversations", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`
        }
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
  };

  /* Send Message */
  const sendMessage = async () => {
    const textToSend = message.trim();
    if (!textToSend || !token || isAiResponding) return;

    let conversationId = activeConversation;

    try {
      setIsAiResponding(true);

      // If no active conversation → create one
      if (!conversationId) {
        const res = await fetch("/api/conversations", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`
          }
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
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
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

    } catch (error) {
      console.error("Send Message Error:", error);
      alert(error.message || "Connection error. Failed to send message.");
    } finally {
      setIsAiResponding(false);
    }
  };

  return (
    <div className="h-screen flex flex-col futuristic-bg overflow-hidden">

      {/* Glassmorphic Header */}
      <header className="h-16 flex items-center justify-between px-6 border-b border-gray-900/50 backdrop-blur-md bg-black/20 sticky top-0 z-30 select-none">
        <div className="flex items-center gap-4">
          <button
            onClick={() => setSidebarOpen(true)}
            className="w-10 h-10 rounded-xl flex items-center justify-center bg-gray-900/50 border border-gray-800/80 hover:border-orange-500/40 text-lg hover:text-orange-400 hover:scale-105 active:scale-95 transition-all duration-300 shadow-md cursor-pointer"
            title="Open Sidebar"
          >
            ☰
          </button>

          <div className="flex items-center gap-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-[0_0_8px_#10b981] animate-pulse"></span>
            <h1 className="font-extrabold text-sm sm:text-base tracking-wider bg-gradient-to-r from-white via-gray-100 to-gray-400 bg-clip-text text-transparent uppercase">
              Rudra AI 2.0
            </h1>
          </div>
        </div>

        {/* User Status Badge */}
        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-gray-950/60 border border-gray-800/50 text-[10px] font-bold text-orange-400 uppercase tracking-widest shadow-inner">
            ⚡ PREMIUM ACCESS
          </div>
        </div>
      </header>

      {/* Main Chat Frame */}
      <main className="flex-1 flex flex-col relative z-10 overflow-hidden">
        <ChatArea messages={messages} loading={isAiResponding} isChatLoading={isChatLoading} />
        <ChatInput
          message={message}
          setMessage={setMessage}
          sendMessage={sendMessage}
          loading={isAiResponding}
        />
      </main>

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