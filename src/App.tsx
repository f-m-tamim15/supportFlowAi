
import { useState, useEffect, useRef } from "react";

import {
  Send,
  Bot,
  Plus,
  MessageSquare,
  Settings,
  User,
  LogOut,
  MoreVertical,
  Pencil,
  Trash2,
  Check,
  X,
  Lock,
  Mail,
  RefreshCw,
  AlertCircle,
  Loader2,
  CheckCircle,
} from "lucide-react";

import "./App.css";
import { supabase } from "./lib/supabase";
import Auth from "./Auth";

type Message = {
  id: number;
  role: "user" | "assistant";
  content: string;
};

type Conversation = {
  id: string;
  title: string | null;
  created_at: string;
};

type RetryPayload = {
  conversationId: string;
  content: string;
};

const MAX_MESSAGE_LENGTH = 10000;

function App() {
  const [session, setSession] = useState<any>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);

  const [conversationId, setConversationId] =
    useState<string | null>(null);

  const [conversations, setConversations] =
    useState<Conversation[]>([]);

  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingConversations, setIsLoadingConversations] =
    useState(false);
  const [isLoadingMessages, setIsLoadingMessages] =
    useState(false);

  const [retryPayload, setRetryPayload] =
    useState<RetryPayload | null>(null);

  const [notice, setNotice] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);

  // Conversation management
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [deleteTarget, setDeleteTarget] =
    useState<Conversation | null>(null);
  const [isManaging, setIsManaging] = useState(false);

  // Settings and password
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordLoading, setPasswordLoading] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );

  // Show readable notifications
  function showNotice(
    type: "error" | "success",
    text: string
  ) {
    if (noticeTimerRef.current) {
      clearTimeout(noticeTimerRef.current);
    }

    setNotice({ type, text });

    noticeTimerRef.current = setTimeout(() => {
      setNotice(null);
    }, 5000);
  }

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) {
        clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  // Authentication
  useEffect(() => {
    let mounted = true;

    async function initializeAuth() {
      try {
        const { data, error } = await supabase.auth.getSession();

        if (error) throw error;

        if (mounted) {
          setSession(data.session);
        }
      } catch (error) {
        console.error("Authentication error:", error);

        if (mounted) {
          showNotice("error", "Could not check your login session.");
        }
      } finally {
        if (mounted) {
          setAuthLoading(false);
        }
      }
    }

    initializeAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (mounted) {
        setSession(session);
        setAuthLoading(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // Auto scroll
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
    });
  }, [messages, isLoading]);

  // Load conversations
  async function loadConversations() {
    if (!session) return;

    setIsLoadingConversations(true);

    try {
      const { data, error } = await supabase
        .from("conversations")
        .select("id, title, created_at")
        .eq("user_id", session.user.id)
        .order("created_at", { ascending: false });

      if (error) throw error;

      setConversations(data ?? []);
    } catch (error) {
      console.error("Loading conversations:", error);

      showNotice(
        "error",
        "Could not load your conversations. Please try again."
      );
    } finally {
      setIsLoadingConversations(false);
    }
  }

  useEffect(() => {
    if (session) {
      loadConversations();
    }
  }, [session]);

  // Create conversation
  async function createConversation() {
    if (!session) {
      throw new Error("Please log in first.");
    }

    const { data, error } = await supabase
      .from("conversations")
      .insert({
        user_id: session.user.id,
        title: "New Conversation",
      })
      .select("id, title, created_at")
      .single();

    if (error) throw error;

    setConversationId(data.id);

    setConversations((previous) => [
      data,
      ...previous,
    ]);

    return data.id;
  }

  // Save user message
  async function saveMessage(
    activeConversationId: string,
    content: string
  ) {
    const { error } = await supabase
      .from("message")
      .insert({
        conversation_id: activeConversationId,
        role: "user",
        content,
      });

    if (error) throw error;
  }

  // Load conversation messages
  async function loadMessages(activeConversationId: string) {
    setIsLoadingMessages(true);

    try {
      const { data, error } = await supabase
        .from("message")
        .select("id, role, content")
        .eq("conversation_id", activeConversationId)
        .order("created_at", { ascending: true });

      if (error) throw error;

      const loadedMessages: Message[] = (data ?? []).map(
        (item, index) => ({
          id: index + 1,
          role: item.role as "user" | "assistant",
          content: item.content,
        })
      );

      setConversationId(activeConversationId);
      setMessages(loadedMessages);
      setRetryPayload(null);
    } catch (error) {
      console.error("Loading messages:", error);

      showNotice(
        "error",
        "Could not load this conversation. Please try again."
      );
    } finally {
      setIsLoadingMessages(false);
    }
  }

  // Select conversation
  async function handleSelectConversation(id: string) {
    if (
      isLoading ||
      isManaging ||
      isLoadingMessages ||
      editingId
    ) {
      return;
    }

    setMenuOpenId(null);
    await loadMessages(id);
  }

  // Rename conversation
  function startRename(conversation: Conversation) {
    setEditingId(conversation.id);
    setEditingTitle(conversation.title || "");
    setMenuOpenId(null);
  }

  async function saveRename(id: string) {
    const newTitle = editingTitle.trim();

    if (!newTitle) {
      showNotice("error", "Conversation title cannot be empty.");
      return;
    }

    if (!session || isManaging) return;

    setIsManaging(true);

    try {
      const { error } = await supabase
        .from("conversations")
        .update({ title: newTitle })
        .eq("id", id)
        .eq("user_id", session.user.id);

      if (error) throw error;

      setConversations((previous) =>
        previous.map((conversation) =>
          conversation.id === id
            ? { ...conversation, title: newTitle }
            : conversation
        )
      );

      setEditingId(null);
      setEditingTitle("");

      showNotice("success", "Conversation renamed successfully.");
    } catch (error) {
      console.error("Rename error:", error);

      showNotice(
        "error",
        error instanceof Error
          ? error.message
          : "Could not rename conversation."
      );
    } finally {
      setIsManaging(false);
    }
  }

  function cancelRename() {
    setEditingId(null);
    setEditingTitle("");
  }

  // Delete conversation
  async function confirmDelete() {
    if (!deleteTarget || !session || isManaging) return;

    const id = deleteTarget.id;

    setIsManaging(true);

    try {
      const { error } = await supabase
        .from("conversations")
        .delete()
        .eq("id", id)
        .eq("user_id", session.user.id);

      if (error) throw error;

      setConversations((previous) =>
        previous.filter((conversation) => conversation.id !== id)
      );

      if (conversationId === id) {
        setConversationId(null);
        setMessages([]);
        setRetryPayload(null);
      }

      setDeleteTarget(null);
      setMenuOpenId(null);
      setEditingId(null);

      showNotice("success", "Conversation deleted successfully.");
    } catch (error) {
      console.error("Delete error:", error);

      showNotice(
        "error",
        error instanceof Error
          ? error.message
          : "Could not delete conversation."
      );
    } finally {
      setIsManaging(false);
    }
  }

  // Call AI and process its response
  async function requestAI(
    activeConversationId: string,
    content: string
  ) {
    const { data, error } = await supabase.functions.invoke("chat", {
      body: {
        conversationId: activeConversationId,
        message: content,
      },
    });

    if (error) {
      let details = error.message;

      try {
        const response = await (error as any).context?.json();
        details = response?.error || details;
      } catch {
        // Keep the original error message.
      }

      throw new Error(details || "The AI request failed.");
    }

    if (data?.error) {
      throw new Error(data.error);
    }

    if (
      !data?.answer ||
      typeof data.answer !== "string" ||
      !data.answer.trim()
    ) {
      throw new Error("The AI returned an empty response.");
    }

    const aiMessage: Message = {
      id: Date.now() + 1,
      role: "assistant",
      content: data.answer,
    };

    setMessages((previous) => [
      ...previous,
      aiMessage,
    ]);

    setRetryPayload(null);
  }

  // Send message
  async function handleSendMessage(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    const content = message.trim();

    if (!content || isLoading) return;

    if (content.length > MAX_MESSAGE_LENGTH) {
      showNotice(
        "error",
        `Messages cannot exceed ${MAX_MESSAGE_LENGTH.toLocaleString()} characters.`
      );
      return;
    }

    const newMessage: Message = {
      id: Date.now(),
      role: "user",
      content,
    };

    const isFirstMessage = messages.length === 0;
    let userMessageSaved = false;

    setMessages((previous) => [
      ...previous,
      newMessage,
    ]);

    setMessage("");
    setIsLoading(true);
    setRetryPayload(null);

    try {
      let activeConversationId = conversationId;

      if (!activeConversationId) {
        activeConversationId = await createConversation();
      }

      if (!activeConversationId) {
        throw new Error("Could not create a conversation.");
      }

      await saveMessage(activeConversationId, content);
      userMessageSaved = true;

      // The user message is saved, so AI-only retry is now possible.
      setRetryPayload({
        conversationId: activeConversationId,
        content,
      });

      if (isFirstMessage) {
        const { error: titleError } = await supabase
          .from("conversations")
          .update({
            title: content.slice(0, 40),
          })
          .eq("id", activeConversationId)
          .eq("user_id", session.user.id);

        if (titleError) {
          console.error("Title update error:", titleError);
        } else {
          setConversations((previous) =>
            previous.map((conversation) =>
              conversation.id === activeConversationId
                ? {
                    ...conversation,
                    title: content.slice(0, 40),
                  }
                : conversation
            )
          );
        }
      }

      await requestAI(activeConversationId, content);
    } catch (error) {
      console.error("Chat error:", error);

      if (!userMessageSaved) {
        // The user message was not saved. Restore the input.
        setMessages((previous) =>
          previous.filter((item) => item.id !== newMessage.id)
        );
        setMessage(content);
        setRetryPayload(null);
      }

      showNotice(
        "error",
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setIsLoading(false);
    }
  }

  // Retry a failed AI request without saving the user message twice
  async function handleRetry() {
    if (!retryPayload || isLoading) return;

    setIsLoading(true);

    try {
      await requestAI(
        retryPayload.conversationId,
        retryPayload.content
      );

      showNotice("success", "AI response received successfully.");
    } catch (error) {
      console.error("Retry error:", error);

      showNotice(
        "error",
        error instanceof Error
          ? error.message
          : "Retry failed. Please try again."
      );
    } finally {
      setIsLoading(false);
    }
  }

  // New chat
  function handleNewChat() {
    if (
      isLoading ||
      isManaging ||
      isLoadingMessages ||
      editingId
    ) {
      return;
    }

    setMessages([]);
    setMessage("");
    setConversationId(null);
    setRetryPayload(null);
    setMenuOpenId(null);
  }

  // Change account password
  async function handlePasswordChange(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (passwordLoading) return;

    if (newPassword.length < 6) {
      showNotice(
        "error",
        "Your password must contain at least 6 characters."
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      showNotice("error", "The passwords do not match.");
      return;
    }

    setPasswordLoading(true);

    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) throw error;

      setNewPassword("");
      setConfirmPassword("");
      setSettingsOpen(false);

      showNotice(
        "success",
        "Your password has been changed successfully."
      );
    } catch (error) {
      console.error("Password update error:", error);

      showNotice(
        "error",
        error instanceof Error
          ? error.message
          : "Could not update your password."
      );
    } finally {
      setPasswordLoading(false);
    }
  }

  // Close settings
  function closeSettings() {
    if (passwordLoading) return;

    setSettingsOpen(false);
    setNewPassword("");
    setConfirmPassword("");
  }

  // Logout
  async function handleLogout() {
    if (isLoading || isManaging) return;

    try {
      const { error } = await supabase.auth.signOut();

      if (error) throw error;

      setMessages([]);
      setConversationId(null);
      setConversations([]);
      setRetryPayload(null);
      setSettingsOpen(false);
    } catch (error) {
      console.error("Logout error:", error);

      showNotice(
        "error",
        error instanceof Error
          ? error.message
          : "Could not log out. Please try again."
      );
    }
  }

  // Authentication loading
  if (authLoading) {
    return (
      <div className="app-loading">
        <Loader2 className="loading-spinner" size={32} />
        <p>Checking your session...</p>
      </div>
    );
  }

  if (!session) {
    return <Auth />;
  }

  const messageTooLong = message.length > MAX_MESSAGE_LENGTH;

  return (
    <div className="app">

      {/* Notifications */}
      {notice && (
        <div
          className={`app-notice ${notice.type}`}
          role="alert"
        >
          {notice.type === "error" ? (
            <AlertCircle size={19} />
          ) : (
            <CheckCircle size={19} />
          )}

          <span>{notice.text}</span>

          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Close notification"
          >
            <X size={17} />
          </button>
        </div>
      )}

      {/* Sidebar */}
      <aside className="sidebar">

        <h2>SupportFlow AI</h2>

        <button
          className="new-chat"
          onClick={handleNewChat}
          disabled={
            isLoading ||
            isManaging ||
            isLoadingMessages ||
            !!editingId
          }
        >
          <Plus size={18} />
          New conversation
        </button>

        <div className="sidebar-menu">

          <p>
            <MessageSquare size={17} />
            Conversations
          </p>

          <div className="conversation-list">

            {isLoadingConversations ? (
              <div className="conversation-loading">
                <Loader2 size={17} className="loading-spinner" />
                Loading conversations...
              </div>
            ) : conversations.length === 0 ? (
              <p className="empty-conversations">
                No conversations yet
              </p>
            ) : (
              conversations.map((conversation) => (
                <div
                  key={conversation.id}
                  className="conversation-row"
                >

                  {editingId === conversation.id ? (
                    <div className="rename-box">

                      <input
                        autoFocus
                        value={editingTitle}
                        maxLength={80}
                        onChange={(event) =>
                          setEditingTitle(event.target.value)
                        }
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            saveRename(conversation.id);
                          }

                          if (event.key === "Escape") {
                            cancelRename();
                          }
                        }}
                        disabled={isManaging}
                      />

                      <button
                        className="rename-action save"
                        title="Save title"
                        onClick={() => saveRename(conversation.id)}
                        disabled={isManaging}
                      >
                        <Check size={16} />
                      </button>

                      <button
                        className="rename-action cancel"
                        title="Cancel"
                        onClick={cancelRename}
                        disabled={isManaging}
                      >
                        <X size={16} />
                      </button>

                    </div>
                  ) : (
                    <>
                      <button
                        className={`conversation-item ${
                          conversationId === conversation.id
                            ? "active"
                            : ""
                        }`}
                        onClick={() =>
                          handleSelectConversation(conversation.id)
                        }
                        disabled={
                          isLoading ||
                          isManaging ||
                          isLoadingMessages
                        }
                      >
                        <MessageSquare size={15} />

                        <span>
                          {conversation.title || "New Conversation"}
                        </span>
                      </button>

                      <button
                        className="conversation-menu-button"
                        title="Conversation options"
                        onClick={() =>
                          setMenuOpenId(
                            menuOpenId === conversation.id
                              ? null
                              : conversation.id
                          )
                        }
                        disabled={isLoading || isManaging}
                      >
                        <MoreVertical size={17} />
                      </button>

                      {menuOpenId === conversation.id && (
                        <div className="conversation-dropdown">

                          <button
                            onClick={() => startRename(conversation)}
                          >
                            <Pencil size={15} />
                            Rename
                          </button>

                          <button
                            className="delete-option"
                            onClick={() => {
                              setDeleteTarget(conversation);
                              setMenuOpenId(null);
                            }}
                          >
                            <Trash2 size={15} />
                            Delete
                          </button>

                        </div>
                      )}
                    </>
                  )}

                </div>
              ))
            )}

          </div>

          <button
            className="sidebar-settings"
            onClick={() => setSettingsOpen(true)}
            disabled={isManaging}
          >
            <Settings size={17} />
            Settings
          </button>

        </div>

        <div className="profile">
          <User size={20} />
          <span>{session.user.email}</span>
        </div>

        <button
          className="sidebar-logout"
          onClick={handleLogout}
          disabled={isLoading || isManaging}
        >
          <LogOut size={18} />
          Logout
        </button>

      </aside>

      {/* Main chat */}
      <main className="main">

        <header className="topbar">
          <h3>AI Support Assistant</h3>
          <span className="status">● Online</span>
        </header>

        <section className="chat-area">

          {isLoadingMessages ? (
            <div className="chat-loading">
              <Loader2 size={30} className="loading-spinner" />
              <p>Loading conversation...</p>
            </div>
          ) : messages.length === 0 ? (

            <div className="welcome">

              <div className="bot-icon">
                <Bot size={35} />
              </div>

              <h1>How can I help you today?</h1>

              <p>
                Ask me anything. I'm your AI-powered
                customer support assistant.
              </p>

            </div>

          ) : (

            <div className="messages">

              {messages.map((item) => (

                <div
                  key={item.id}
                  className={`message ${item.role}`}
                >

                  <strong>
                    {item.role === "user"
                      ? "You"
                      : "AI Assistant"}
                  </strong>

                  <p>{item.content}</p>

                </div>

              ))}

              {isLoading && (
                <div className="message assistant">

                  <strong>AI Assistant</strong>

                  <div className="typing-indicator">
                    <span></span>
                    <span></span>
                    <span></span>
                  </div>

                  <small className="generating-label">
                    Generating response...
                  </small>

                </div>
              )}

              <div ref={messagesEndRef} />

            </div>

          )}

        </section>

        {/* Retry control */}
        {retryPayload && !isLoading && (
          <div className="retry-container">
            <span>
              <AlertCircle size={16} />
              The AI response wasn't received.
            </span>

            <button
              type="button"
              onClick={handleRetry}
              disabled={isLoading}
            >
              <RefreshCw size={16} />
              Retry
            </button>
          </div>
        )}

        {/* Message form */}
        <form
          className="message-form"
          onSubmit={handleSendMessage}
        >

          <div className="message-input-wrapper">
            <input
              type="text"
              placeholder="Ask your question..."
              value={message}
              maxLength={MAX_MESSAGE_LENGTH + 1}
              onChange={(event) =>
                setMessage(event.target.value)
              }
              disabled={isLoading || isLoadingMessages}
            />

            <div className="message-character-count">
              {message.length.toLocaleString()} / {MAX_MESSAGE_LENGTH.toLocaleString()}
            </div>
          </div>

          <button
            type="submit"
            disabled={
              !message.trim() ||
              messageTooLong ||
              isLoading ||
              isLoadingMessages
            }
            title="Send message"
          >
            {isLoading ? (
              <Loader2 size={18} className="loading-spinner" />
            ) : (
              <Send size={18} />
            )}
          </button>

        </form>

        {messageTooLong && (
          <p className="input-error">
            Your message exceeds the 10,000-character limit.
          </p>
        )}

      </main>

      {/* Settings modal */}
      {settingsOpen && (
        <div
          className="modal-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeSettings();
            }
          }}
        >

          <div className="settings-modal">

            <div className="settings-header">
              <div>
                <h2>Account Settings</h2>
                <p>Manage your account information.</p>
              </div>

              <button
                className="settings-close"
                onClick={closeSettings}
                disabled={passwordLoading}
                title="Close settings"
              >
                <X size={20} />
              </button>
            </div>

            <div className="account-info">

              <div className="settings-icon">
                <User size={22} />
              </div>

              <div>
                <span className="settings-label">Signed in as</span>

                <div className="account-email">
                  <Mail size={15} />
                  <span>{session.user.email}</span>
                </div>
              </div>

            </div>

            <div className="settings-divider" />

            <div className="password-heading">
              <Lock size={19} />
              <h3>Change Password</h3>
            </div>

            <p className="password-description">
              Choose a new password for your account.
            </p>

            <form
              className="password-form"
              onSubmit={handlePasswordChange}
            >

              <label htmlFor="new-password">
                New password
              </label>

              <input
                id="new-password"
                type="password"
                placeholder="Enter new password"
                value={newPassword}
                onChange={(event) =>
                  setNewPassword(event.target.value)
                }
                minLength={6}
                required
                autoComplete="new-password"
              />

              <label htmlFor="confirm-password">
                Confirm new password
              </label>

              <input
                id="confirm-password"
                type="password"
                placeholder="Enter password again"
                value={confirmPassword}
                onChange={(event) =>
                  setConfirmPassword(event.target.value)
                }
                minLength={6}
                required
                autoComplete="new-password"
              />

              <p className="password-hint">
                Password must contain at least 6 characters.
              </p>

              <button
                className="password-submit"
                type="submit"
                disabled={
                  passwordLoading ||
                  !newPassword ||
                  !confirmPassword
                }
              >
                {passwordLoading
                  ? "Updating password..."
                  : "Update Password"}
              </button>

            </form>

          </div>

        </div>
      )}

      {/* Delete confirmation */}
      {deleteTarget && (
        <div className="modal-overlay">

          <div className="delete-modal">

            <div className="delete-modal-icon">
              <Trash2 size={24} />
            </div>

            <h2>Delete conversation?</h2>

            <p>
              Are you sure you want to delete
              <strong>
                {" "}"{deleteTarget.title || "New Conversation"}"
              </strong>?
              Its messages will also be deleted. This cannot be undone.
            </p>

            <div className="modal-actions">

              <button
                className="cancel-delete"
                onClick={() => setDeleteTarget(null)}
                disabled={isManaging}
              >
                Cancel
              </button>

              <button
                className="confirm-delete"
                onClick={confirmDelete}
                disabled={isManaging}
              >
                {isManaging ? "Deleting..." : "Delete"}
              </button>

            </div>

          </div>

        </div>
      )}

    </div>
  );
}

export default App;
