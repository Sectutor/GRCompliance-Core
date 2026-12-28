import React, { useState, useCallback, useRef, useEffect } from 'react';
import { SendHorizontal, Trash2, Bot, ExternalLink } from 'lucide-react';
import { useLocation } from 'wouter';
import { ChatBubble } from './ChatBubble';
import { ChatMessage } from './ChatMessage';
import type { ChatMessage as ChatMsgType } from '../../hooks/useAgentChat';
import { useClientContext } from '@/contexts/ClientContext';
import { trpc } from '@/lib/trpc';
import './chat-widget.css';

import { ui } from "@/i18n/ui";

type GlobalChatMsg = ChatMsgType & {
  tool?: string;
  link?: string;
  linkLabel?: string;
};

/**
 * Quick-action chips shown above the input.
 */
const QUICK_ACTIONS = [
  { label: 'Check compliance status', prompt: 'Check compliance status' },
  { label: 'List top risks', prompt: 'List risks' },
  { label: 'List vendors', prompt: 'List vendors' },
] as const;

function resolveActiveClientId(location: string, selectedClientId?: number | null): number | null {
  const match = location.match(/\/clients\/(\d+)/);
  if (match && Number(match[1]) > 0) return Number(match[1]);
  if (selectedClientId && selectedClientId > 0) return selectedClientId;
  return null;
}

/**
 * ChatWidget — Global floating chat interface for the GRCompliance Compliance Agent.
 * Works on every page to answer compliance questions via the configured LLM AND
 * execute live workspace commands (add risks, vendors, tasks, policies, assets,
 * incidents, BC processes, or query compliance status) via trpc.mcp.executeAgentCommand.
 */
function chatStorageKey(clientId: number | null) {
  return `grc_global_agent_chat_${clientId ?? 'global'}`;
}

function loadSessionMessages(clientId: number | null): GlobalChatMsg[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.sessionStorage.getItem(chatStorageKey(clientId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function ChatWidget() {
  const [location, setLocation] = useLocation();
  const clientCtx = useClientContext();
  const activeClientId = resolveActiveClientId(location, clientCtx?.selectedClientId);
  const utils = trpc.useUtils();

  const [messages, setMessages] = useState<GlobalChatMsg[]>(() => loadSessionMessages(activeClientId));
  const [error, setError] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const [badgeCount, setBadgeCount] = useState(0);
  const [hasNewMessage, setHasNewMessage] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const prevMessagesLenRef = useRef(messages.length);
  const loadedClientRef = useRef<number | null>(activeClientId);

  // Reload session chat when switching between client workspaces
  useEffect(() => {
    if (loadedClientRef.current !== activeClientId) {
      loadedClientRef.current = activeClientId;
      const restored = loadSessionMessages(activeClientId);
      setMessages(restored);
      prevMessagesLenRef.current = restored.length;
    }
  }, [activeClientId]);

  // Persist messages in sessionStorage so they survive page refreshes until the browser session ends
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.sessionStorage.setItem(chatStorageKey(activeClientId), JSON.stringify(messages.slice(-50)));
    } catch {
      // Ignore storage quota errors
    }
  }, [messages, activeClientId]);

  const execMutation = (trpc as any).mcp.executeAgentCommand.useMutation({
    onSuccess: (res: any) => {
      setError(null);
      if (res?.tool && res.tool !== 'chat') {
        void utils.invalidate();
      }
      const replyText = res?.summary || 'Done.';
      setMessages((prev) => [
        ...prev,
        {
          id: `agent_${Date.now()}`,
          role: 'agent',
          content: replyText,
          timestamp: Date.now(),
          tool: res?.tool,
          link: res?.link,
          linkLabel: res?.linkLabel,
        },
      ]);
    },
    onError: (err: any) => {
      const msg = err?.message || 'Could not process your request.';
      setError(msg);
      setMessages((prev) => [
        ...prev,
        {
          id: `agent_err_${Date.now()}`,
          role: 'agent',
          content: `⚠ ${msg}`,
          timestamp: Date.now(),
        },
      ]);
    },
  });

  const isLoading = execMutation.isPending;

  const clearChat = useCallback(() => {
    setMessages([]);
    setError(null);
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.removeItem(chatStorageKey(activeClientId));
      } catch {
        // Ignore
      }
    }
  }, [activeClientId]);

  const sendMessage = useCallback(
    (rawText: string) => {
      const text = rawText.trim();
      if (!text || isLoading) return;

      setError(null);
      setMessages((prev) => [
        ...prev,
        {
          id: `user_${Date.now()}`,
          role: 'user',
          content: text,
          timestamp: Date.now(),
        },
      ]);

      if (!activeClientId) {
        setMessages((prev) => [
          ...prev,
          {
            id: `agent_no_client_${Date.now()}`,
            role: 'agent',
            content: 'Please open a client workspace first so I know which organization to run this command or question against.',
            timestamp: Date.now(),
          },
        ]);
        return;
      }

      const recentHistory = messages.slice(-8).map((m) => ({
        role: m.role,
        content: m.content,
      }));
      execMutation.mutate({
        clientId: activeClientId,
        command: text,
        currentPath: location,
        history: recentHistory,
      });
    },
    [activeClientId, execMutation, isLoading, location, messages],
  );

  // Raise the launcher while a Radix sheet or dialog is open so it does not
  // sit on the sheet footer (Save).
  useEffect(() => {
    const sync = () => {
      const open = !!document.querySelector('[role="dialog"][data-state="open"]');
      setSheetOpen((current) => (current === open ? current : open));
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['data-state'],
    });
    return () => observer.disconnect();
  }, []);

  // ── Auto-scroll to bottom when new messages arrive ───────────────────────
  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isLoading]);

  // ── Badge tracking: count new agent messages while panel is closed ───────
  useEffect(() => {
    if (!isOpen && messages.length > prevMessagesLenRef.current) {
      const newMsgs = messages.slice(prevMessagesLenRef.current);
      const agentNewCount = newMsgs.filter((m) => m.role === 'agent' && m.content).length;
      if (agentNewCount > 0) {
        setBadgeCount((c) => c + agentNewCount);
        setHasNewMessage(true);
      }
    }
    prevMessagesLenRef.current = messages.length;
  }, [messages, isOpen]);

  // ── Reset badge when panel opens ─────────────────────────────────────────
  const handleToggle = useCallback(() => {
    setIsOpen((o) => {
      if (!o) {
        setBadgeCount(0);
        setHasNewMessage(false);
      }
      return !o;
    });
  }, []);

  // ── Send message ─────────────────────────────────────────────────────────
  const handleSend = useCallback(() => {
    const text = inputValue.trim();
    if (!text || isLoading) return;

    setInputValue('');
    if (inputRef.current) inputRef.current.style.height = 'auto';
    sendMessage(text);
  }, [inputValue, isLoading, sendMessage]);

  // ── Handle Enter to send (Shift+Enter for newline) ──────────────────────
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    },
    [handleSend],
  );

  // ── Handle quick action chip click ──────────────────────────────────────
  const handleQuickAction = useCallback(
    (prompt: string) => {
      sendMessage(prompt);
    },
    [sendMessage],
  );

  // ── Auto-resize textarea ─────────────────────────────────────────────────
  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      setInputValue(e.target.value);
      const el = e.target;
      el.style.height = 'auto';
      el.style.height = `${Math.min(el.scrollHeight, 96)}px`;
    },
    [],
  );

  // ── Focus input when panel opens ─────────────────────────────────────────
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [isOpen]);

  return (
    <div className={`chat-widget-container${sheetOpen ? ' chat-widget-offset-sheet' : ''}`}>
      {/* ── Chat Panel ──────────────────────────────────────────────────── */}
      {isOpen && (
        <div className="chat-panel">
          {/* Header */}
          <div className="chat-header">
            <span className="chat-header-title">
              <Bot size={16} />
              {ui("complianceAgent")}
            </span>
            <div className="chat-header-actions">
              <button
                className="chat-header-btn"
                onClick={clearChat}
                title={ui("clearConversation")}
                aria-label={ui("clearConversation")}
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>

          {/* Error banner */}
          {error && (
            <div className="chat-error-banner">
              <span>⚠ {error}</span>
              <button onClick={() => setError(null)}>{ui("dismiss")}</button>
            </div>
          )}

          {/* Messages */}
          <div className="chat-messages">
            {messages.length === 0 ? (
              <div className="chat-messages-empty">
                <div className="chat-messages-empty-icon">
                  <Bot size={40} />
                </div>
                <div className="chat-messages-empty-text">
                  Ask compliance questions or give orders like &ldquo;Add a critical risk: Ransomware on payroll&rdquo; or &ldquo;Add vendor Stripe as High criticality&rdquo;.
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div key={msg.id} className="space-y-1">
                  <ChatMessage message={msg} isLoading={false} />
                  {msg.role === 'agent' && msg.link && (
                    <div className="pl-2 pb-1">
                      <button
                        type="button"
                        onClick={() => setLocation(msg.link!)}
                        className="inline-flex items-center gap-1 rounded-md border border-[#1C4D8D]/30 bg-[#1C4D8D]/5 px-2.5 py-1 text-xs font-medium text-[#1C4D8D] hover:bg-[#1C4D8D]/10"
                      >
                        {msg.linkLabel || 'Open'}
                        <ExternalLink size={12} />
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
            {isLoading && (
              <div className="px-3 py-2 text-xs text-muted-foreground">
                Thinking &amp; executing...
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Quick action chips */}
          <div className="chat-quick-chips">
            {QUICK_ACTIONS.map((action) => (
              <button
                key={action.label}
                className="chat-quick-chip"
                onClick={() => handleQuickAction(action.prompt)}
                disabled={isLoading}
              >
                {action.label}
              </button>
            ))}
          </div>

          {/* Input area */}
          <div className="chat-input-area">
            <textarea
              ref={inputRef}
              className="chat-input"
              placeholder='Ask a question or give a command (e.g. "Add vendor Stripe")'
              value={inputValue}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              rows={1}
              disabled={isLoading}
              aria-label={ui("chatInput")}
            />
            <button
              className="chat-send-btn"
              onClick={handleSend}
              disabled={!inputValue.trim() || isLoading}
              aria-label={ui("sendMessage")}
            >
              <SendHorizontal size={16} />
            </button>
          </div>
        </div>
      )}

      {/* ── Bubble Button ────────────────────────────────────────────────── */}
      <ChatBubble
        isOpen={isOpen}
        badgeCount={badgeCount}
        hasNewMessage={hasNewMessage}
        onClick={handleToggle}
      />
    </div>
  );
}
