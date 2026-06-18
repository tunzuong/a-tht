"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ChatResponse, PublicRole, RoleId } from "../lib/api";
import { fetchRoles, fetchSessionMessages, sendChat } from "../lib/api";
import { EMERGENCY_CONTACTS } from "../lib/safetyContacts";

type UiMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
};

const QUICK_ACTION_GROUPS = [
  {
    id: "cam-xuc",
    label: "Cảm xúc",
    icon: "☁",
    actions: ["Em đang rất buồn.", "Em đang rất hoảng.", "Em cần một người lắng nghe."]
  },
  {
    id: "hoc-tap",
    label: "Học tập",
    icon: "✦",
    actions: ["Em áp lực điểm số.", "Em sợ mình không theo kịp các bạn."]
  },
  {
    id: "gia-dinh",
    label: "Gia đình",
    icon: "⌂",
    actions: ["Em bị la mắng.", "Em bị áp lực từ gia đình."]
  },
  {
    id: "an-toan",
    label: "Cần hỗ trợ ngay",
    icon: "!",
    actions: ["Em đang thấy không an toàn.", "Em không biết phải làm gì tiếp."]
  }
] as const;

const INITIAL_MESSAGE =
  "Chào em. Ở đây em có thể chia sẻ bằng tiếng Việt theo cách tự nhiên nhất. Hệ thống sẽ cố gắng phản hồi ngắn gọn, rõ ràng và ưu tiên an toàn cho em.";

const SESSION_STORAGE_KEY = "clinic-chat-session-id";

function uid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function createSessionId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return `session-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function formatMessageText(text: string) {
  const lines = text.split("\n");

  return lines.map((line, index) => (
    <span key={`line-${index}`}>
      {line}
      {index < lines.length - 1 ? <br /> : null}
    </span>
  ));
}

export default function ChatShell() {
  const [roles, setRoles] = useState<PublicRole[]>([]);
  const [selectedRole, setSelectedRole] = useState<RoleId>("co-van-hoc-duong");
  const [sessionId, setSessionId] = useState<string>(() => {
    if (typeof window === "undefined") return createSessionId();
    return window.localStorage.getItem(SESSION_STORAGE_KEY) || createSessionId();
  });

  const [input, setInput] = useState("");
  const [customPersonaEnabled, setCustomPersonaEnabled] = useState(false);
  const [customPersonaName, setCustomPersonaName] = useState("");
  const [customPersonaPrompt, setCustomPersonaPrompt] = useState("");

  const [messages, setMessages] = useState<UiMessage[]>([
    {
      id: uid(),
      role: "assistant",
      content: INITIAL_MESSAGE
    }
  ]);

  const [loadingRoles, setLoadingRoles] = useState(true);
  const [sending, setSending] = useState(false);
  const [topError, setTopError] = useState("");
  const [memoryNotice, setMemoryNotice] = useState("");

  const [lastMeta, setLastMeta] = useState<{
    mode: ChatResponse["mode"];
    riskLevel: ChatResponse["riskLevel"];
    usedFallback?: boolean;
    summaryUpdated?: boolean;
    hasSummary?: boolean;
    stableFactsCount?: number;
    customPersonaActive?: boolean;
    customPersonaName?: string;
  } | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const loadRoles = async () => {
      try {
        const data = await fetchRoles();
        setRoles(data.roles);
        setSelectedRole(data.defaultRoleId);
      } catch {
        setTopError(
          "Không tải được danh sách phong cách hỗ trợ. Ứng dụng đang dùng cấu hình mặc định."
        );
      } finally {
        setLoadingRoles(false);
      }
    };

    void loadRoles();
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(SESSION_STORAGE_KEY, sessionId);
  }, [sessionId]);

  useEffect(() => {
    let cancelled = false;

    const loadHistory = async () => {
      try {
        const data = await fetchSessionMessages(sessionId);

        if (cancelled) return;

        if (data.messages.length > 0) {
          setMessages(
            data.messages.map((message) => ({
              id: uid(),
              role: message.role,
              content: message.content
            }))
          );
        }
      } catch {
        // Không làm gì nếu chưa có session trong DB hoặc tải thất bại
      }
    };

    void loadHistory();

    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    });

    return () => window.cancelAnimationFrame(raf);
  }, [messages, sending, lastMeta, memoryNotice]);

  const selectedRoleInfo = useMemo(
    () => roles.find((role) => role.id === selectedRole),
    [roles, selectedRole]
  );

  const resolvedSupportStyleName = customPersonaEnabled
    ? customPersonaName.trim() || "Phong cách tự tạo"
    : loadingRoles
      ? "Đang tải..."
      : selectedRoleInfo?.name || "Cố vấn học đường";

  const resolvedSupportStyleDescription = customPersonaEnabled
    ? "Phong cách này chỉ áp dụng cho phiên chat hiện tại và vẫn luôn bị ràng buộc bởi quy tắc an toàn."
    : selectedRoleInfo?.description || "Hỗ trợ thực tế, phù hợp với bối cảnh học sinh.";

  const trimmedInput = input.trim();
  const trimmedCustomPersonaPrompt = customPersonaPrompt.trim();

  const canSend =
    trimmedInput.length > 0 &&
    !sending &&
    (!customPersonaEnabled || trimmedCustomPersonaPrompt.length >= 10);

  function resetConversationState() {
    const nextSessionId = createSessionId();
    setSessionId(nextSessionId);

    setMessages([
      {
        id: uid(),
        role: "assistant",
        content: "Mình đã xoá đoạn chat hiện tại. Em có thể bắt đầu lại bất cứ lúc nào."
      }
    ]);
    setInput("");
    setTopError("");
    setMemoryNotice("");
    setLastMeta(null);
  }

  function clearConversation() {
    resetConversationState();
    textareaRef.current?.focus();
  }

  async function handleSend(prefilledText?: string) {
    const finalText = (prefilledText ?? input).trim();
    if (!finalText || sending) return;

    if (customPersonaEnabled && trimmedCustomPersonaPrompt.length < 10) {
      setTopError(
        "Khi bật phong cách tự tạo, em cần nhập mô tả phong cách ít nhất 10 ký tự."
      );
      return;
    }

    setTopError("");
    setMemoryNotice("");
    setSending(true);

    const userMessage: UiMessage = {
      id: uid(),
      role: "user",
      content: finalText
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput("");

    try {
      const data = await sendChat({
        sessionId,
        message: finalText,
        roleId: selectedRole,
        customPersonaEnabled,
        customPersonaName: customPersonaName.trim(),
        customPersonaPrompt: trimmedCustomPersonaPrompt
      });

      const assistantMessage: UiMessage = {
        id: uid(),
        role: "assistant",
        content: data.reply
      };

      setMessages((prev) => [...prev, assistantMessage]);

      setLastMeta({
        mode: data.mode,
        riskLevel: data.riskLevel,
        usedFallback: data.usedFallback,
        summaryUpdated: data.memory?.summaryUpdated,
        hasSummary: data.memory?.hasSummary,
        stableFactsCount: data.memory?.stableFactsCount,
        customPersonaActive: data.customPersona?.active,
        customPersonaName: data.customPersona?.name
      });

      if (data.sessionId && data.sessionId !== sessionId) {
        setSessionId(data.sessionId);
      }

      if (data.memory?.summaryUpdated) {
        setMemoryNotice(
          data.memory.usedFallbackSummary
            ? "Hệ thống vừa nén bớt lịch sử hội thoại bằng chế độ dự phòng để giữ ngữ cảnh gọn hơn."
            : "Hệ thống vừa nén bớt lịch sử hội thoại để giữ ngữ cảnh dài hạn ổn định hơn."
        );
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Có lỗi xảy ra khi gửi tin nhắn.";

      setTopError(message);
      setMessages((prev) => [
        ...prev,
        {
          id: uid(),
          role: "assistant",
          content:
            "Xin lỗi, hiện tại hệ thống đang gặp trục trặc nhỏ. Em có thể thử gửi lại sau vài giây."
        }
      ]);
    } finally {
      setSending(false);
      textareaRef.current?.focus();
    }
  }

  function handleTextareaKeyDown(
    event: React.KeyboardEvent<HTMLTextAreaElement>
  ) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void handleSend();
    }
  }

  return (
    <main className="page-shell">
      <section className="top-note" aria-label="Thông báo hệ thống">
        <div className="top-note-icon" aria-hidden="true">!</div>
        <div className="top-note-copy">
          <div className="top-note-badge">Lưu ý an toàn</div>
          <p>
            Đây là công cụ hỗ trợ ban đầu, không thay thế bác sĩ, nhà trị liệu hoặc dịch vụ
            cấp cứu. Nếu em hoặc một người khác có ý định tự tử/tự sát, vừa tự làm hại,
            bị đe dọa hoặc đang không an toàn, hãy gọi số phù hợp ngay.
          </p>
        </div>
      </section>

      <section className="emergency-strip" aria-label="Các số hỗ trợ khẩn cấp tại Việt Nam">
        <div className="emergency-strip-heading">
          <span className="emergency-pulse" aria-hidden="true" />
          <div>
            <strong>Cần hỗ trợ ngay?</strong>
            <span>Chạm vào số để gọi</span>
          </div>
        </div>
        <div className="emergency-strip-grid">
          {EMERGENCY_CONTACTS.map((contact) => (
            <a
              key={contact.number}
              className={`emergency-contact ${contact.priority}`}
              href={`tel:${contact.number}`}
              aria-label={`Gọi ${contact.number} - ${contact.label}`}
            >
              <span className="emergency-number">{contact.number}</span>
              <span className="emergency-label">{contact.shortLabel}</span>
            </a>
          ))}
        </div>
      </section>

      <section className="hero-card">
        <div className="hero-copy">
          <div className="brand-pill"><span aria-hidden="true">✦</span> Bạn đồng hành học đường</div>
          <h1>Không cần phải ổn ngay lúc này.</h1>
          <p>
            Em có thể chia sẻ ngắn hoặc dài, theo cách tự nhiên nhất. Bạn đồng hành học đường sẽ lắng nghe,
            phản hồi nhẹ nhàng và ưu tiên những bước em có thể thực hiện ngay.
          </p>
        </div>

        <div className="hero-companion" aria-label="Bạn đồng hành học đường đang sẵn sàng">
          <div className="mascot-orbit" aria-hidden="true">
            <span className="orbit-dot dot-one" />
            <span className="orbit-dot dot-two" />
            <div className="mascot-face">
              <span className="mascot-eye left" />
              <span className="mascot-eye right" />
              <span className="mascot-smile" />
              <span className="mascot-leaf leaf-left" />
              <span className="mascot-leaf leaf-right" />
            </div>
          </div>
          <div className="companion-copy">
            <div className="companion-name"><span className="online-dot" /> Bạn đồng hành học đường đang ở đây</div>
            <div
              className="companion-style"
              aria-label={`Phong cách hiện tại: ${resolvedSupportStyleName}`}
              title={resolvedSupportStyleName}
            >
              <span className="companion-style-label">Phong cách hiện tại</span>
              <strong>{resolvedSupportStyleName}</strong>
            </div>
          </div>
        </div>
      </section>

      <section className="chat-layout">
        <aside className="side-panel">
          <div className="panel-card style-card">
            <div className="panel-kicker">Tuỳ chỉnh</div>
            <div className="panel-title">Phong cách hỗ trợ</div>
            <div className="panel-desc">
              Em có thể dùng phong cách có sẵn hoặc tự điều chỉnh cách chatbot phản hồi
              trong phiên hiện tại.
            </div>

            <label className="field-label" htmlFor="support-role">
              Chọn phong cách có sẵn
            </label>
            <select
              id="support-role"
              className="role-select"
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value as RoleId)}
              disabled={loadingRoles || sending || customPersonaEnabled}
              aria-label="Chọn phong cách hỗ trợ"
            >
              {roles.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.name}
                </option>
              ))}
            </select>

            <label className="toggle-row">
              <input
                type="checkbox"
                checked={customPersonaEnabled}
                onChange={(e) => setCustomPersonaEnabled(e.target.checked)}
                disabled={sending}
              />
              <span>Tự chỉnh phong cách phản hồi</span>
            </label>

            <div className="role-info">
              <div className="role-name">{resolvedSupportStyleName}</div>
              <div className="role-description">{resolvedSupportStyleDescription}</div>
            </div>

            {customPersonaEnabled ? (
              <div className="custom-persona-box">
                <label className="field-label" htmlFor="custom-style-name">
                  Tên phong cách
                </label>
                <input
                  id="custom-style-name"
                  className="custom-input"
                  type="text"
                  placeholder="Ví dụ: Người chị ấm áp"
                  value={customPersonaName}
                  onChange={(e) => setCustomPersonaName(e.target.value)}
                  disabled={sending}
                  maxLength={60}
                  autoComplete="off"
                />

                <label className="field-label" htmlFor="custom-style-prompt">
                  Mô tả phong cách phản hồi
                </label>
                <textarea
                  id="custom-style-prompt"
                  className="custom-textarea"
                  rows={5}
                  placeholder="Ví dụ: nói nhẹ nhàng, ngắn gọn, ưu tiên trấn an trước rồi mới gợi ý từng bước..."
                  value={customPersonaPrompt}
                  onChange={(e) => setCustomPersonaPrompt(e.target.value)}
                  disabled={sending}
                  maxLength={600}
                />

                <div className="helper-inline">
                  Ít nhất 10 ký tự. Nên mô tả ngắn gọn và rõ ràng.
                </div>
              </div>
            ) : null}
          </div>

          <div className="panel-card suggestion-card">
            <div className="panel-kicker">Bắt đầu nhanh</div>
            <div className="panel-title">Em muốn chia sẻ về...</div>
            <div className="quick-groups">
              {QUICK_ACTION_GROUPS.map((group) => (
                <div className={`quick-group ${group.id}`} key={group.id}>
                  <div className="quick-group-title">
                    <span className="quick-group-icon" aria-hidden="true">{group.icon}</span>
                    {group.label}
                  </div>
                  <div className="quick-actions">
                    {group.actions.map((item) => (
                      <button
                        key={item}
                        type="button"
                        className="quick-action"
                        onClick={() => {
                          setInput(item);
                          textareaRef.current?.focus();
                        }}
                        disabled={sending}
                      >
                        <span>{item}</span>
                        <span className="quick-arrow" aria-hidden="true">→</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="panel-card safety-card">
            <div className="panel-kicker">An toàn</div>
            <div className="panel-title">Khi có nguy cơ tự tử hoặc tự sát</div>
            <ul className="note-list">
              <li>Đừng ở một mình; hãy đến chỗ có người lớn hoặc người đáng tin.</li>
              <li>Đặt xa thuốc, dao, dây hoặc bất kỳ vật nào có thể gây hại.</li>
              <li>Nếu đã bị thương, uống quá liều hoặc nguy hiểm đang xảy ra, hãy gọi ngay.</li>
            </ul>
            <div className="sidebar-emergency-grid" aria-label="Gọi hỗ trợ khẩn cấp">
              {EMERGENCY_CONTACTS.map((contact) => (
                <a
                  key={contact.number}
                  className={`sidebar-emergency-link ${contact.priority}`}
                  href={`tel:${contact.number}`}
                  title={contact.description}
                >
                  <strong>{contact.number}</strong>
                  <span>{contact.shortLabel}</span>
                </a>
              ))}
            </div>
          </div>
        </aside>

        <section className="chat-card" aria-busy={sending}>
          <div className="chat-header">
            <div className="chat-identity">
              <div className="chat-avatar" aria-hidden="true">
                <span className="avatar-eye left" />
                <span className="avatar-eye right" />
                <span className="avatar-smile" />
                <span className="avatar-leaf" />
              </div>
              <div>
                <div className="chat-title">Trò chuyện cùng Bạn đồng hành học đường</div>
                <div className="chat-subtitle">
                  <span className="online-dot" /> Đang sẵn sàng lắng nghe · Phiên trò chuyện đang hoạt động
                </div>
              </div>
            </div>

            <button type="button" className="ghost-button" onClick={clearConversation}>
              <span aria-hidden="true">↻</span> Bắt đầu lại
            </button>
          </div>

          {topError || memoryNotice || lastMeta?.customPersonaActive || lastMeta?.mode === "help_now" ? (
            <div className="status-stack">
              {topError ? (
                <div className="top-error" role="alert">
                  {topError}
                </div>
              ) : null}

              {memoryNotice ? (
                <div className="memory-banner" role="status">
                  {memoryNotice}
                </div>
              ) : null}

              {lastMeta?.customPersonaActive ? (
                <div className="memory-banner" role="status">
                  Đang dùng phong cách tự tạo:{" "}
                  <strong>{lastMeta.customPersonaName || "Phong cách tự tạo"}</strong>
                </div>
              ) : null}

              {lastMeta?.mode === "help_now" ? (
                <div className="help-banner" role="alert">
                  <div className="help-banner-title">Ưu tiên an toàn ngay lúc này</div>
                  <div className="help-banner-text">
                    Tin nhắn có dấu hiệu liên quan đến tự tử, tự sát, tự hại hoặc nguy hiểm
                    trực tiếp. Đừng ở một mình và hãy liên hệ một người đáng tin ngay.
                  </div>
                  <div className="help-contact-grid" aria-label="Các số cần gọi ngay">
                    {EMERGENCY_CONTACTS.map((contact) => (
                      <a
                        key={contact.number}
                        className={`help-contact ${contact.priority}`}
                        href={`tel:${contact.number}`}
                      >
                        <strong>Gọi {contact.number}</strong>
                        <span>{contact.shortLabel}</span>
                      </a>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          <div
            className="messages"
            role="log"
            aria-live="polite"
            aria-relevant="additions text"
          >
            {messages.map((message) => (
              <div
                key={message.id}
                className={`message-row ${message.role === "user" ? "user" : "assistant"}`}
              >
                {message.role === "assistant" ? (
                  <div className="message-avatar assistant" aria-hidden="true">🌱</div>
                ) : null}
                <div className={`bubble ${message.role === "user" ? "user" : "assistant"}`}>
                  <div className="bubble-label">
                    {message.role === "user" ? "Bạn" : "Bạn đồng hành học đường"}
                  </div>
                  <div className="bubble-text">{formatMessageText(message.content)}</div>
                </div>
                {message.role === "user" ? (
                  <div className="message-avatar user" aria-hidden="true">Bạn</div>
                ) : null}
              </div>
            ))}

            {sending ? (
              <div className="message-row assistant">
                <div className="message-avatar assistant" aria-hidden="true">🌱</div>
                <div className="bubble assistant">
                  <div className="bubble-label">Bạn đồng hành học đường đang soạn</div>
                  <div className="typing" aria-label="Đang soạn phản hồi">
                    <span />
                    <span />
                    <span />
                  </div>
                </div>
              </div>
            ) : null}

            <div ref={bottomRef} />
          </div>

          <div className="composer">
            <label className="field-label composer-label" htmlFor="chat-input">
              Em đang nghĩ gì lúc này?
            </label>

            <div className="composer-box">
              <textarea
                id="chat-input"
                ref={textareaRef}
                className="composer-input"
                rows={3}
                placeholder="Em có thể bắt đầu bằng một câu ngắn..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleTextareaKeyDown}
                disabled={sending}
                aria-label="Nhập nội dung tin nhắn"
              />

              <button
                type="button"
                className="send-button"
                onClick={() => void handleSend()}
                disabled={!canSend}
                aria-label={sending ? "Đang gửi tin nhắn" : "Gửi tin nhắn"}
              >
                <span>{sending ? "Đang gửi" : "Gửi"}</span>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M4 4.8 20 12 4 19.2l1.8-5.9L14 12l-8.2-1.3L4 4.8Z" />
                </svg>
              </button>
            </div>

            <div className="composer-footer">
              <div className="helper-text">
                Enter để gửi · Shift + Enter để xuống dòng
              </div>
              <div className="privacy-note"><span aria-hidden="true">◉</span> Hãy tránh chia sẻ thông tin nhận dạng cá nhân</div>
            </div>
          </div>
        </section>
      </section>

      <style jsx>{`
        .page-shell {
          min-height: 100vh;
          padding: 20px 22px 36px;
        }

        .top-note,
        .emergency-strip,
        .hero-card,
        .chat-layout {
          width: min(100%, 1360px);
          margin-left: auto;
          margin-right: auto;
        }

        .top-note {
          margin-bottom: 18px;
          padding: 12px 16px;
          border-radius: 16px;
          background: rgba(255, 250, 235, 0.92);
          border: 1px solid rgba(222, 169, 56, 0.32);
          color: #704d0e;
          display: flex;
          align-items: flex-start;
          gap: 12px;
          box-shadow: 0 8px 22px rgba(39, 49, 74, 0.04);
          animation: fade-down 0.45s ease both;
        }

        .top-note-icon {
          flex: 0 0 auto;
          width: 30px;
          height: 30px;
          border-radius: 10px;
          display: grid;
          place-items: center;
          background: #f5b833;
          color: #583900;
          font-weight: 900;
          box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.45);
        }

        .top-note p {
          max-width: 900px;
          margin: 3px 0 0;
          font-size: 13px;
          line-height: 1.58;
          color: #74551d;
        }

        .top-note-badge {
          font-size: 11px;
          font-weight: 900;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: #875d0d;
        }


        .top-note-copy {
          min-width: 0;
        }

        .emergency-strip {
          margin-bottom: 18px;
          padding: 12px 14px;
          display: grid;
          grid-template-columns: auto minmax(0, 1fr);
          align-items: center;
          gap: 14px;
          border-radius: 18px;
          color: #5f211b;
          background: linear-gradient(135deg, rgba(255, 244, 241, 0.98), rgba(255, 250, 247, 0.96));
          border: 1px solid rgba(205, 73, 55, 0.24);
          box-shadow: 0 10px 28px rgba(90, 38, 29, 0.06);
          animation: fade-down 0.48s 0.04s ease both;
        }

        .emergency-strip-heading {
          min-width: 170px;
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .emergency-strip-heading strong,
        .emergency-strip-heading span {
          display: block;
        }

        .emergency-strip-heading strong {
          margin-bottom: 2px;
          font-size: 13px;
          font-weight: 900;
        }

        .emergency-strip-heading span {
          color: #8f554c;
          font-size: 11px;
        }

        .emergency-pulse {
          flex: 0 0 auto;
          width: 11px;
          height: 11px;
          border-radius: 50%;
          background: #d94734;
          box-shadow: 0 0 0 5px rgba(217, 71, 52, 0.12);
          animation: emergency-pulse 1.9s ease-in-out infinite;
        }

        .emergency-strip-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 8px;
        }

        .emergency-contact {
          min-height: 48px;
          padding: 7px 10px;
          display: flex;
          align-items: center;
          gap: 9px;
          color: #562c27;
          text-decoration: none;
          background: rgba(255, 255, 255, 0.88);
          border: 1px solid rgba(182, 89, 73, 0.20);
          border-radius: 13px;
          transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease;
        }

        .emergency-contact:hover {
          transform: translateY(-2px);
          border-color: rgba(199, 66, 48, 0.48);
          box-shadow: 0 9px 20px rgba(108, 42, 33, 0.10);
        }

        .emergency-number {
          flex: 0 0 auto;
          color: #c63827;
          font-size: 20px;
          font-weight: 950;
          letter-spacing: -0.035em;
        }

        .emergency-label {
          color: #71423b;
          font-size: 11px;
          font-weight: 800;
          line-height: 1.25;
        }

        .emergency-contact.child .emergency-number,
        .sidebar-emergency-link.child strong,
        .help-contact.child strong { color: #7751c5; }

        .emergency-contact.security .emergency-number,
        .sidebar-emergency-link.security strong,
        .help-contact.security strong { color: #c63827; }

        .emergency-contact.rescue .emergency-number,
        .sidebar-emergency-link.rescue strong,
        .help-contact.rescue strong { color: #d36f18; }

        .emergency-contact.medical .emergency-number,
        .sidebar-emergency-link.medical strong,
        .help-contact.medical strong { color: #137d65; }

        .hero-card {
          margin-bottom: 22px;
          min-height: 160px;
          padding: 24px 28px;
          display: grid;
          grid-template-columns: minmax(0, 1fr) auto;
          gap: 32px;
          align-items: center;
          overflow: hidden;
          position: relative;
          background:
            radial-gradient(circle at 88% 20%, rgba(80, 192, 152, 0.18), transparent 26%),
            linear-gradient(135deg, rgba(255,255,255,0.94), rgba(246,251,255,0.92));
          border: 1px solid rgba(34, 77, 112, 0.09);
          box-shadow: 0 14px 38px rgba(25, 50, 72, 0.07);
          border-radius: 24px;
          animation: fade-up 0.52s 0.05s ease both;
        }

        .hero-card::after {
          content: "";
          position: absolute;
          width: 180px;
          height: 180px;
          right: -75px;
          bottom: -100px;
          border-radius: 50%;
          background: rgba(38, 157, 113, 0.08);
          pointer-events: none;
        }

        .hero-copy {
          min-width: 0;
        }

        .brand-pill {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          min-height: 32px;
          padding: 0 12px;
          border-radius: 999px;
          color: #126044;
          background: rgba(38, 157, 113, 0.10);
          border: 1px solid rgba(38, 157, 113, 0.14);
          font-size: 12px;
          font-weight: 800;
          letter-spacing: 0.02em;
        }

        .hero-copy h1 {
          max-width: 720px;
          margin: 12px 0 8px;
          color: #132d40;
          font-size: clamp(28px, 3.2vw, 42px);
          line-height: 1.08;
          letter-spacing: -0.035em;
        }

        .hero-copy p {
          max-width: 790px;
          margin: 0;
          color: #4f6678;
          font-size: 15px;
          line-height: 1.65;
        }

        .hero-companion {
          min-width: 255px;
          display: flex;
          align-items: center;
          justify-content: flex-end;
          gap: 15px;
          position: relative;
          z-index: 1;
        }

        .mascot-orbit {
          width: 82px;
          height: 82px;
          position: relative;
          display: grid;
          place-items: center;
          animation: gentle-float 4.2s ease-in-out infinite;
        }

        .mascot-orbit::before {
          content: "";
          position: absolute;
          inset: 2px;
          border-radius: 50%;
          border: 1px dashed rgba(38, 157, 113, 0.28);
          animation: rotate 16s linear infinite;
        }

        .mascot-face {
          width: 58px;
          height: 58px;
          position: relative;
          border-radius: 22px 22px 25px 25px;
          background: linear-gradient(145deg, #69d6ad, #26a879);
          box-shadow: 0 12px 28px rgba(38, 157, 113, 0.22);
        }

        .mascot-eye,
        .avatar-eye {
          position: absolute;
          width: 5px;
          height: 7px;
          border-radius: 50%;
          background: #113f34;
          top: 23px;
          animation: blink-eye 4.6s infinite;
        }

        .mascot-eye.left { left: 17px; }
        .mascot-eye.right { right: 17px; }

        .mascot-smile,
        .avatar-smile {
          position: absolute;
          width: 16px;
          height: 8px;
          left: 50%;
          top: 34px;
          transform: translateX(-50%);
          border-bottom: 2px solid #124d3d;
          border-radius: 0 0 12px 12px;
        }

        .mascot-leaf {
          position: absolute;
          width: 19px;
          height: 10px;
          top: -7px;
          background: #16845c;
          border-radius: 100% 0 100% 0;
        }

        .mascot-leaf.leaf-left {
          left: 14px;
          transform: rotate(24deg);
        }

        .mascot-leaf.leaf-right {
          right: 14px;
          transform: scaleX(-1) rotate(24deg);
        }

        .orbit-dot {
          position: absolute;
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: #56c79e;
          box-shadow: 0 0 0 5px rgba(86, 199, 158, 0.12);
        }

        .dot-one { top: 8px; right: 7px; }
        .dot-two { bottom: 11px; left: 5px; transform: scale(0.72); }

        .companion-copy {
          min-width: 220px;
        }

        .companion-name {
          display: flex;
          align-items: center;
          gap: 7px;
          margin-bottom: 8px;
          color: #143c31;
          font-size: 15px;
          font-weight: 850;
        }

        .companion-style {
          width: fit-content;
          min-width: 190px;
          max-width: 290px;
          padding: 10px 13px;
          display: grid;
          gap: 3px;
          color: #174c3b;
          background: linear-gradient(135deg, rgba(255, 255, 255, 0.96), rgba(235, 249, 244, 0.96));
          border: 1px solid rgba(38, 157, 113, 0.28);
          border-radius: 14px;
          box-shadow:
            0 8px 20px rgba(28, 101, 76, 0.08),
            inset 0 1px 0 rgba(255, 255, 255, 0.82);
          line-height: 1.35;
          overflow-wrap: anywhere;
        }

        .companion-style-label {
          color: #6b817a;
          font-size: 10px;
          font-weight: 900;
          letter-spacing: 0.08em;
          text-transform: uppercase;
        }

        .companion-style strong {
          color: #174c3b;
          font-size: clamp(15px, 1.35vw, 17px);
          font-weight: 900;
          letter-spacing: -0.01em;
        }

        .online-dot {
          display: inline-block;
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #22b777;
          box-shadow: 0 0 0 4px rgba(34, 183, 119, 0.12);
          animation: pulse-dot 2.4s ease-in-out infinite;
        }

        .chat-layout {
          display: grid;
          grid-template-columns: 286px minmax(0, 1fr);
          gap: 22px;
          align-items: start;
        }

        .side-panel {
          display: grid;
          gap: 22px;
          align-self: start;
          position: sticky;
          top: 18px;
        }

        .panel-card,
        .chat-card {
          background: rgba(255, 255, 255, 0.90);
          backdrop-filter: blur(14px);
          border: 1px solid rgba(20, 57, 80, 0.09);
          box-shadow: 0 14px 34px rgba(24, 49, 69, 0.07);
          border-radius: 22px;
        }

        .panel-card {
          padding: 18px;
          transition: transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease;
          animation: fade-up 0.5s ease both;
        }

        .panel-card:nth-child(2) { animation-delay: 0.08s; }
        .panel-card:nth-child(3) { animation-delay: 0.14s; }

        .panel-card:hover {
          transform: translateY(-2px);
          border-color: rgba(38, 157, 113, 0.17);
          box-shadow: 0 18px 42px rgba(24, 49, 69, 0.09);
        }

        .style-card {
          border-top: 3px solid #4c8df6;
        }

        .suggestion-card {
          border-top: 3px solid #29a977;
        }

        .safety-card {
          background: rgba(255, 252, 244, 0.94);
          border-color: rgba(219, 161, 48, 0.18);
          border-top: 3px solid #e2ad42;
        }

        .panel-kicker {
          margin-bottom: 5px;
          color: #6d817f;
          font-size: 10px;
          font-weight: 900;
          letter-spacing: 0.12em;
          text-transform: uppercase;
        }

        .panel-title {
          margin-bottom: 8px;
          color: #18364a;
          font-size: 16px;
          font-weight: 850;
          letter-spacing: -0.01em;
        }

        .panel-desc {
          max-width: 52ch;
          margin-bottom: 15px;
          color: #536c7d;
          font-size: 13px;
          line-height: 1.62;
        }

        .field-label {
          display: inline-block;
          margin-bottom: 8px;
          color: #38556a;
          font-size: 12px;
          font-weight: 800;
        }

        .role-select,
        .custom-input,
        .custom-textarea,
        .composer-input {
          width: 100%;
          color: #173247;
          background: rgba(255, 255, 255, 0.98);
          border: 1px solid #cddbe3;
          border-radius: 14px;
          outline: none;
          transition: border-color 0.18s ease, box-shadow 0.18s ease, background-color 0.18s ease;
        }

        .role-select,
        .custom-input,
        .custom-textarea {
          padding: 11px 12px;
        }

        .role-select:hover,
        .custom-input:hover,
        .custom-textarea:hover {
          border-color: #9eb8c7;
        }

        .role-select:focus,
        .custom-input:focus,
        .custom-textarea:focus {
          border-color: #318b68;
          box-shadow: 0 0 0 4px rgba(49, 139, 104, 0.12);
        }

        .toggle-row {
          display: flex;
          align-items: center;
          gap: 9px;
          margin-top: 13px;
          color: #29485c;
          font-size: 13px;
          font-weight: 750;
        }

        .toggle-row input {
          width: 16px;
          height: 16px;
          accent-color: #269d71;
        }

        .role-info {
          margin-top: 13px;
          padding: 13px;
          border: 1px solid #dce9ed;
          border-radius: 14px;
          background: #f4faf8;
        }

        .role-name {
          margin-bottom: 5px;
          color: #194b3c;
          font-size: 13px;
          font-weight: 850;
        }

        .role-description {
          color: #506d67;
          font-size: 12px;
          line-height: 1.55;
        }

        .custom-persona-box {
          margin-top: 14px;
          display: grid;
          gap: 9px;
        }

        .custom-textarea {
          min-height: 110px;
          resize: vertical;
        }

        .helper-inline {
          color: #667b87;
          font-size: 11px;
          line-height: 1.5;
        }

        .quick-groups {
          display: grid;
          gap: 16px;
        }

        .quick-group {
          display: grid;
          gap: 8px;
        }

        .quick-group-title {
          display: flex;
          align-items: center;
          gap: 8px;
          color: #354f5f;
          font-size: 12px;
          font-weight: 850;
        }

        .quick-group-icon {
          width: 23px;
          height: 23px;
          display: grid;
          place-items: center;
          border-radius: 8px;
          color: #17684e;
          background: #e9f7f1;
          font-size: 12px;
          font-weight: 900;
        }

        .quick-group.an-toan .quick-group-icon {
          color: #8b3b2d;
          background: #fff0ec;
        }

        .quick-actions {
          display: grid;
          gap: 7px;
        }

        .quick-action {
          width: 100%;
          min-height: 41px;
          padding: 9px 10px 9px 12px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          text-align: left;
          color: #365262;
          background: #f7fafb;
          border: 1px solid #e2eaee;
          border-radius: 12px;
          cursor: pointer;
          font-size: 12px;
          line-height: 1.35;
          transition: transform 0.16s ease, color 0.16s ease, background 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
        }

        .quick-action:hover:not(:disabled) {
          transform: translateX(3px);
          color: #175e48;
          background: #ffffff;
          border-color: rgba(38, 157, 113, 0.30);
          box-shadow: 0 9px 22px rgba(28, 72, 55, 0.08);
        }

        .quick-action:active:not(:disabled) {
          transform: translateX(2px) scale(0.985);
        }

        .quick-action:disabled {
          opacity: 0.55;
          cursor: not-allowed;
        }

        .quick-arrow {
          flex: 0 0 auto;
          color: #278c69;
          font-size: 15px;
          transition: transform 0.16s ease;
        }

        .quick-action:hover .quick-arrow {
          transform: translateX(2px);
        }

        .note-list {
          margin: 0;
          padding-left: 18px;
          color: #6b5b35;
          font-size: 12px;
          line-height: 1.68;
        }

        .note-list li + li {
          margin-top: 7px;
        }


        .sidebar-emergency-grid {
          margin-top: 14px;
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 8px;
        }

        .sidebar-emergency-link {
          min-width: 0;
          padding: 9px 8px;
          display: grid;
          gap: 2px;
          color: #65463f;
          text-decoration: none;
          background: rgba(255, 255, 255, 0.82);
          border: 1px solid rgba(187, 123, 76, 0.20);
          border-radius: 12px;
          transition: transform 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
        }

        .sidebar-emergency-link:hover {
          transform: translateY(-2px);
          border-color: rgba(193, 74, 53, 0.36);
          box-shadow: 0 8px 18px rgba(88, 52, 37, 0.08);
        }

        .sidebar-emergency-link strong {
          font-size: 18px;
          font-weight: 950;
          letter-spacing: -0.025em;
        }

        .sidebar-emergency-link span {
          overflow: hidden;
          color: #735b53;
          font-size: 10px;
          font-weight: 750;
          line-height: 1.25;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .chat-card {
          min-height: 810px;
          display: grid;
          grid-template-rows: auto auto minmax(360px, 1fr) auto;
          overflow: hidden;
          border: 1px solid rgba(38, 157, 113, 0.16);
          box-shadow: 0 22px 55px rgba(21, 58, 70, 0.11);
          animation: fade-up 0.55s 0.08s ease both;
        }

        .chat-header {
          min-height: 84px;
          padding: 17px 20px;
          display: flex;
          justify-content: space-between;
          gap: 18px;
          align-items: center;
          background: rgba(255, 255, 255, 0.88);
          border-bottom: 1px solid rgba(30, 78, 90, 0.09);
          backdrop-filter: blur(12px);
        }

        .chat-identity {
          min-width: 0;
          display: flex;
          align-items: center;
          gap: 13px;
        }

        .chat-avatar {
          flex: 0 0 auto;
          width: 48px;
          height: 48px;
          position: relative;
          border-radius: 17px;
          background: linear-gradient(145deg, #62d3aa, #229b70);
          box-shadow: 0 10px 22px rgba(38, 157, 113, 0.20);
          animation: soft-breathe 3.8s ease-in-out infinite;
        }

        .avatar-eye {
          top: 19px;
          width: 4px;
          height: 6px;
        }

        .avatar-eye.left { left: 14px; }
        .avatar-eye.right { right: 14px; }

        .avatar-smile {
          top: 28px;
          width: 13px;
          height: 7px;
        }

        .avatar-leaf {
          position: absolute;
          width: 16px;
          height: 9px;
          left: 17px;
          top: -6px;
          border-radius: 100% 0 100% 0;
          background: #147d57;
          transform: rotate(30deg);
        }

        .chat-title {
          margin-bottom: 5px;
          color: #16384a;
          font-size: 20px;
          font-weight: 900;
          letter-spacing: -0.025em;
        }

        .chat-subtitle {
          max-width: 720px;
          display: flex;
          align-items: center;
          gap: 8px;
          color: #557080;
          font-size: 12px;
          line-height: 1.5;
        }

        .ghost-button {
          flex: 0 0 auto;
          min-height: 40px;
          padding: 9px 13px;
          display: inline-flex;
          align-items: center;
          gap: 7px;
          color: #3b5666;
          background: #f8fbfc;
          border: 1px solid #dbe5e9;
          border-radius: 13px;
          cursor: pointer;
          font-size: 12px;
          font-weight: 800;
          transition: transform 0.16s ease, background 0.16s ease, border-color 0.16s ease;
        }

        .ghost-button:hover {
          transform: translateY(-1px);
          background: #ffffff;
          border-color: #aec8d1;
        }

        .status-stack {
          display: grid;
          gap: 9px;
          padding: 13px 20px 0;
          animation: fade-down 0.3s ease both;
        }

        .top-error,
        .memory-banner,
        .help-banner {
          margin: 0;
          padding: 13px 15px;
          border-radius: 14px;
          font-size: 13px;
          line-height: 1.55;
        }

        .top-error {
          color: #8f2f27;
          background: #fff0ee;
          border: 1px solid #ffcfc9;
        }

        .memory-banner {
          color: #245786;
          background: #edf7ff;
          border: 1px solid #cae7fb;
        }

        .help-banner {
          color: #873326;
          background: linear-gradient(180deg, #fff1eb, #ffe9e3);
          border: 1px solid #ffc9bd;
        }

        .help-banner-title {
          margin-bottom: 5px;
          font-weight: 900;
        }


        .help-banner-text {
          max-width: 90ch;
        }

        .help-contact-grid {
          margin-top: 11px;
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 8px;
        }

        .help-contact {
          min-width: 0;
          padding: 9px 10px;
          display: grid;
          gap: 2px;
          color: #6d3a32;
          text-decoration: none;
          background: rgba(255, 255, 255, 0.78);
          border: 1px solid rgba(192, 76, 57, 0.20);
          border-radius: 11px;
          transition: transform 0.16s ease, background 0.16s ease, border-color 0.16s ease;
        }

        .help-contact:hover {
          transform: translateY(-2px);
          background: #ffffff;
          border-color: rgba(192, 76, 57, 0.45);
        }

        .help-contact strong {
          overflow: hidden;
          font-size: 13px;
          font-weight: 950;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .help-contact span {
          overflow: hidden;
          color: #7d5a53;
          font-size: 10px;
          font-weight: 750;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .messages {
          padding: 24px 22px 26px;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 18px;
          scroll-behavior: smooth;
          background:
            radial-gradient(circle at 8% 4%, rgba(60, 179, 135, 0.06), transparent 22%),
            linear-gradient(180deg, #f8fcfb 0%, #f5f9fb 100%);
          scrollbar-width: thin;
          scrollbar-color: #bfd4d1 transparent;
        }

        .message-row {
          display: flex;
          align-items: flex-end;
          gap: 9px;
          animation: message-enter 0.34s cubic-bezier(.2,.75,.28,1) both;
        }

        .message-row.user {
          justify-content: flex-end;
        }

        .message-row.assistant {
          justify-content: flex-start;
        }

        .message-avatar {
          flex: 0 0 auto;
          width: 31px;
          height: 31px;
          display: grid;
          place-items: center;
          border-radius: 10px;
          font-size: 15px;
          box-shadow: 0 7px 16px rgba(25, 58, 67, 0.10);
        }

        .message-avatar.assistant {
          background: #dff5ec;
          border: 1px solid #bde7d8;
        }

        .message-avatar.user {
          color: #ffffff;
          background: #397ee9;
          border: 1px solid #2d70d8;
          font-size: 9px;
          font-weight: 900;
          text-transform: uppercase;
        }

        .bubble {
          max-width: min(72%, 720px);
          padding: 14px 16px;
          border-radius: 20px;
          box-shadow: 0 8px 22px rgba(22, 51, 70, 0.06);
        }

        .bubble.user {
          color: #ffffff;
          background: linear-gradient(145deg, #4387ee, #2469d8);
          border-bottom-right-radius: 6px;
          box-shadow: 0 12px 25px rgba(38, 105, 216, 0.18);
        }

        .bubble.assistant {
          color: #223b4b;
          background: #ffffff;
          border: 1px solid #dce8e8;
          border-bottom-left-radius: 6px;
        }

        .bubble-label {
          margin-bottom: 7px;
          font-size: 10px;
          font-weight: 900;
          letter-spacing: 0.09em;
          text-transform: uppercase;
          opacity: 0.74;
        }

        .bubble-text {
          max-width: 68ch;
          color: inherit;
          font-size: 14px;
          line-height: 1.7;
          white-space: pre-wrap;
          word-break: break-word;
        }

        .typing {
          min-height: 20px;
          display: inline-flex;
          align-items: center;
          gap: 5px;
        }

        .typing span {
          width: 7px;
          height: 7px;
          border-radius: 999px;
          background: #78ad9b;
          animation: typing-bounce 1.15s infinite ease-in-out;
        }

        .typing span:nth-child(2) { animation-delay: 0.14s; }
        .typing span:nth-child(3) { animation-delay: 0.28s; }

        .composer {
          padding: 15px 20px 16px;
          background: rgba(255, 255, 255, 0.94);
          border-top: 1px solid rgba(30, 78, 90, 0.10);
          backdrop-filter: blur(12px);
        }

        .composer-label {
          margin-bottom: 8px;
          color: #294e50;
          font-size: 13px;
        }

        .composer-box {
          display: grid;
          grid-template-columns: minmax(0, 1fr) auto;
          gap: 10px;
          align-items: end;
          padding: 8px;
          background: #ffffff;
          border: 1.5px solid #bdcfD4;
          border-radius: 20px;
          box-shadow: 0 8px 24px rgba(25, 56, 70, 0.07);
          transition: border-color 0.18s ease, box-shadow 0.18s ease, transform 0.18s ease;
        }

        .composer-box:focus-within {
          transform: translateY(-1px);
          border-color: #269d71;
          box-shadow: 0 0 0 4px rgba(38, 157, 113, 0.10), 0 14px 30px rgba(25, 56, 70, 0.10);
        }

        .composer-input {
          min-height: 78px;
          max-height: 190px;
          padding: 11px 12px;
          resize: vertical;
          border: none;
          border-radius: 14px;
          color: #1a3547;
          background: transparent;
          font-size: 14px;
          line-height: 1.6;
        }

        .composer-input:focus {
          box-shadow: none;
        }

        .composer-input::placeholder {
          color: #748995;
        }

        .send-button {
          min-width: 94px;
          min-height: 48px;
          padding: 0 15px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          color: #ffffff;
          background: linear-gradient(145deg, #31aa7e, #188a62);
          border: none;
          border-radius: 15px;
          cursor: pointer;
          font-size: 13px;
          font-weight: 900;
          box-shadow: 0 11px 23px rgba(24, 138, 98, 0.23);
          transition: transform 0.16s ease, box-shadow 0.16s ease, opacity 0.16s ease;
        }

        .send-button svg {
          width: 18px;
          height: 18px;
          fill: currentColor;
          transition: transform 0.16s ease;
        }

        .send-button:hover:not(:disabled) {
          transform: translateY(-2px);
          box-shadow: 0 15px 29px rgba(24, 138, 98, 0.28);
        }

        .send-button:hover:not(:disabled) svg {
          transform: translate(2px, -1px) rotate(-4deg);
        }

        .send-button:active:not(:disabled) {
          transform: translateY(0) scale(0.98);
        }

        .send-button:disabled {
          opacity: 0.50;
          cursor: not-allowed;
          box-shadow: none;
        }

        .composer-footer {
          margin-top: 9px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }

        .helper-text,
        .privacy-note {
          color: #607681;
          font-size: 11px;
          line-height: 1.45;
        }

        .privacy-note {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          color: #557069;
        }

        @keyframes emergency-pulse {
          0%, 100% { transform: scale(1); box-shadow: 0 0 0 5px rgba(217, 71, 52, 0.12); }
          50% { transform: scale(0.88); box-shadow: 0 0 0 9px rgba(217, 71, 52, 0.04); }
        }

        @keyframes fade-up {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }

        @keyframes fade-down {
          from { opacity: 0; transform: translateY(-8px); }
          to { opacity: 1; transform: translateY(0); }
        }

        @keyframes message-enter {
          from { opacity: 0; transform: translateY(9px) scale(0.985); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }

        @keyframes typing-bounce {
          0%, 70%, 100% { transform: translateY(0) scale(0.78); opacity: 0.55; }
          35% { transform: translateY(-4px) scale(1); opacity: 1; }
        }

        @keyframes gentle-float {
          0%, 100% { transform: translateY(0) rotate(-1deg); }
          50% { transform: translateY(-7px) rotate(1.5deg); }
        }

        @keyframes rotate {
          to { transform: rotate(360deg); }
        }

        @keyframes pulse-dot {
          0%, 100% { transform: scale(1); box-shadow: 0 0 0 4px rgba(34, 183, 119, 0.12); }
          50% { transform: scale(0.90); box-shadow: 0 0 0 7px rgba(34, 183, 119, 0.05); }
        }

        @keyframes blink-eye {
          0%, 45%, 49%, 100% { transform: scaleY(1); }
          47% { transform: scaleY(0.12); }
        }

        @keyframes soft-breathe {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.025); }
        }

        @media (prefers-reduced-motion: reduce) {
          *, *::before, *::after {
            scroll-behavior: auto !important;
            animation-duration: 0.01ms !important;
            animation-iteration-count: 1 !important;
            transition-duration: 0.01ms !important;
          }
        }

        @media (max-width: 1120px) {
          .emergency-strip {
            grid-template-columns: 1fr;
          }

          .emergency-strip-heading {
            min-width: 0;
          }

          .chat-layout {
            grid-template-columns: 1fr;
          }

          .chat-card {
            order: 1;
            min-height: 760px;
          }

          .side-panel {
            position: static;
            order: 2;
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }

          .safety-card {
            grid-column: 1 / -1;
          }
        }

        @media (max-width: 760px) {
          .page-shell {
            padding: 14px 11px 22px;
          }

          .top-note {
            margin-bottom: 10px;
          }

          .emergency-strip {
            margin-bottom: 13px;
            padding: 12px;
          }

          .emergency-strip-grid,
          .help-contact-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }

          .emergency-contact {
            min-height: 54px;
          }

          .hero-card {
            min-height: 0;
            margin-bottom: 15px;
            padding: 20px 18px;
            grid-template-columns: 1fr;
            gap: 16px;
          }

          .hero-copy h1 {
            font-size: 30px;
          }

          .hero-companion {
            min-width: 0;
            justify-content: flex-start;
            align-items: flex-start;
          }

          .companion-copy {
            min-width: 0;
            flex: 1;
          }

          .companion-style {
            width: min(100%, 320px);
            min-width: 0;
          }

          .mascot-orbit {
            width: 68px;
            height: 68px;
          }

          .mascot-face {
            width: 50px;
            height: 50px;
          }

          .mascot-eye { top: 20px; }
          .mascot-eye.left { left: 15px; }
          .mascot-eye.right { right: 15px; }
          .mascot-smile { top: 30px; }

          .side-panel {
            grid-template-columns: 1fr;
            gap: 15px;
          }

          .safety-card {
            grid-column: auto;
          }

          .chat-card {
            min-height: 690px;
            border-radius: 19px;
          }

          .chat-header {
            padding: 14px;
            align-items: flex-start;
          }

          .chat-avatar {
            width: 43px;
            height: 43px;
          }

          .chat-title {
            font-size: 18px;
          }

          .chat-subtitle {
            display: block;
          }

          .chat-subtitle .online-dot {
            margin-right: 6px;
          }

          .ghost-button {
            padding: 8px 10px;
          }

          .ghost-button span + * {
            display: none;
          }

          .messages {
            padding: 18px 13px;
          }

          .bubble {
            max-width: 83%;
            padding: 12px 13px;
          }

          .message-avatar {
            width: 28px;
            height: 28px;
          }

          .composer {
            padding: 13px;
          }

          .composer-box {
            grid-template-columns: 1fr;
          }

          .send-button {
            width: 100%;
          }

          .composer-footer {
            align-items: flex-start;
            flex-direction: column;
            gap: 4px;
          }
        }
      `}</style>
    </main>
  );
}
