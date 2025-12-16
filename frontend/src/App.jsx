import React, { useEffect, useRef, useState } from "react";
import "./App.css";

/* ================= HELPERS ================= */

const formatText = (text = "") =>
  text
    .replace(/---+/g, "")
    .replace(/###\s*/g, "")
    .replace(/\*\*/g, "")
    .replace(/[`"'’]/g, "")
    .replace(/^\s*\d+\.\s+/gm, "• ")
    .replace(/^\s*\*\s+/gm, "• ")
    .replace(/\s*•\s*/g, "\n• ")
    .replace(/\n{2,}/g, "\n")
    .trim();

const parseMessage = (text = "") => {
  const parts = [];
  const regex = /```([\s\S]*?)```/g;
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(text))) {
    if (match.index > lastIndex) {
      parts.push({ type: "text", content: text.slice(lastIndex, match.index) });
    }
    parts.push({ type: "code", content: match[1].trim() });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push({ type: "text", content: text.slice(lastIndex) });
  }

  return parts;
};

/* ================= CODE BLOCK ================= */
function CodeBlock({ code }) {
  const copy = () => navigator.clipboard.writeText(code);

  return (
    <div className="code-block">
      <button className="copy-btn" onClick={copy}>
        Copy
      </button>
      <pre>
        <code>{code}</code>
      </pre>
    </div>
  );
}

/* ================= MESSAGE ================= */
function Message({ role, text, time }) {
  const parts = parseMessage(text);

  return (
    <div className={`msg-row ${role}`}>
      <div className={`bubble ${role}`}>
        <div className="bubble-header">
          <span>{role === "user" ? "You" : "AI"}</span>
          <span>{time}</span>
        </div>

        <div className="msg-text">
          {parts.map((p, i) =>
            p.type === "code" ? (
              <CodeBlock key={i} code={p.content} />
            ) : (
              formatText(p.content)
                .split("\n")
                .map(
                  (line, idx) =>
                    line && (
                      <div key={`${i}-${idx}`} className="text-line">
                        {line}
                      </div>
                    )
                )
            )
          )}
        </div>
      </div>
    </div>
  );
}

/* ================= SIDEBAR ================= */
function Sidebar({
  conversations,
  activeId,
  onNew,
  onSelect,
  onDelete,
  onClear,
  onSearch,
  theme,
  toggleTheme,
}) {
  return (
    <aside className="sidebar">
      <div className="sidebar-top">
        <button className="new-chat-btn" onClick={onNew}>
          + New Chat
        </button>
        <button className="clear-btn" onClick={onClear}>
          Clear
        </button>
        <button className="theme-toggle-btn" onClick={toggleTheme}>
          {theme === "dark" ? "🌙" : "☀️"}
        </button>
      </div>

      <input
        className="search-input"
        placeholder="Search chats..."
        onChange={(e) => onSearch(e.target.value)}
      />

      <div className="convo-list">
        {conversations.map((c) => (
          <div
            key={c._id}
            className={`convo-item ${c._id === activeId ? "active" : ""}`}
            onClick={() => onSelect(c._id)}
          >
            <div className="convo-title">{c.title}</div>
            <button
              className="delete-btn"
              onClick={(e) => {
                e.stopPropagation();
                onDelete(c._id);
              }}
            >
              🗑
            </button>
          </div>
        ))}
      </div>
    </aside>
  );
}

/* ================= MAIN APP ================= */
export default function App() {
  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [theme, setTheme] = useState("dark");
  const [loading, setLoading] = useState(false);

  const inputRef = useRef(null);
  const bottomRef = useRef(null);

  const scrollBottom = () =>
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });

  useEffect(scrollBottom, [conversations, loading]);

  /* ===== Load chats & create ONE default chat ===== */
  useEffect(() => {
    (async () => {
      const res = await fetch("http://localhost:5000/api/conversations");
      const data = await res.json();

      if (data.length === 0) {
        const newRes = await fetch(
          "http://localhost:5000/api/conversations",
          { method: "POST" }
        );
        const newChat = await newRes.json();
        setConversations([newChat]);
        setActiveId(newChat._id);
      } else {
        setConversations(data);
        setActiveId(data[0]._id);
      }
    })();
  }, []);

  const generateTitle = (text) =>
    text
      .replace(/[`"'’]/g, "")
      .split(" ")
      .slice(0, 4)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");

  const send = async () => {
    const text = inputRef.current.value.trim();
    if (!text || !activeId) return;
    inputRef.current.value = "";

    let firstMessage = false;

    setConversations((prev) =>
      prev.map((c) => {
        if (c._id === activeId) {
          firstMessage = !(c.messages && c.messages.length);
          return {
            ...c,
            title: firstMessage ? generateTitle(text) : c.title,
            messages: [
              ...(c.messages || []),
              {
                role: "user",
                text,
                time: new Date().toLocaleTimeString(),
              },
            ],
          };
        }
        return c;
      })
    );

    setLoading(true);

    const res = await fetch(
      `http://localhost:5000/api/chat/${activeId}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text }),
      }
    );

    const data = await res.json();

    setConversations((prev) =>
      prev.map((c) =>
        c._id === activeId
          ? {
              ...c,
              messages: [
                ...(c.messages || []),
                {
                  role: "assistant",
                  text: data.reply,
                  time: new Date().toLocaleTimeString(),
                },
              ],
            }
          : c
      )
    );

    setLoading(false);
  };

  const activeChat = conversations.find((c) => c._id === activeId);

  return (
    <div className={`app-root theme-${theme}`}>
      <Sidebar
        conversations={conversations}
        activeId={activeId}
        onNew={async () => {
          const res = await fetch(
            "http://localhost:5000/api/conversations",
            { method: "POST" }
          );
          const data = await res.json();
          setConversations((p) => [data, ...p]);
          setActiveId(data._id);
        }}
        onSelect={setActiveId}
        onDelete={async (id) => {
          await fetch(
            `http://localhost:5000/api/conversations/${id}`,
            { method: "DELETE" }
          );
          window.location.reload();
        }}
        onClear={() => window.location.reload()}
        onSearch={() => {}}
        theme={theme}
        toggleTheme={() =>
          setTheme((t) => (t === "dark" ? "light" : "dark"))
        }
      />

      <main className="main-chat">
        <div className="messages-area">
          <div className="messages-inner">
            {activeChat?.messages?.map((m, i) => (
              <Message key={i} {...m} />
            ))}
            {loading && <div className="typing">AI is typing…</div>}
            <div ref={bottomRef} />
          </div>
        </div>

        <div className="input-area">
          <textarea
            ref={inputRef}
            className="message-input"
            placeholder="Type your message..."
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
          />
          <button className="send-btn" onClick={send}>
            Send
          </button>
        </div>
      </main>
    </div>
  );
}
