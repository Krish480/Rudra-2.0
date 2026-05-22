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
    <div className="h-screen flex flex-col">

      {/* Top Bar */}
      <div className="h-14 flex items-center px-6 border-b border-[var(--border-color)]">
        <button
          onClick={() => setSidebarOpen(true)}
          className="text-2xl"
        >
          ☰
        </button>

        <div className="ml-6 font-semibold text-lg">
          Rudra AI
        </div>
      </div>

      {/* Main Chat */}
      <div className="flex-1 flex flex-col">
        <ChatArea messages={messages} loading={isAiResponding} />
        <ChatInput
          message={message}
          setMessage={setMessage}
          sendMessage={sendMessage}
          loading={isAiResponding}
        />
      </div>

      {/* Sidebar Drawer */}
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