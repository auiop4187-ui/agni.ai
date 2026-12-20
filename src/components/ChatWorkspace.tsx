import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type KeyboardEvent } from 'react';
import {
  ArrowUp,
  Bookmark,
  ChevronDown,
  ChevronRight,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Globe,
  GraduationCap,
  Image as ImageIcon,
  Lock,
  LogOut,
  Menu,
  Mic,
  MicOff,
  Paperclip,
  Pencil,
  Pin,
  Plus,
  RotateCcw,
  Search,
  Shield,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import { PLAN_MAP, QUICK_PROMPTS } from '../lib/plans.ts';
import type {
  BookmarkItem,
  ChatAttachment,
  ChatMessage,
  ChatThread,
  CitationSource,
  FreeTierFlags,
  ResponseTone,
  ThemeMode,
  TierId,
  UserProfile,
} from '../types.ts';
import { AgniLogo } from './AgniLogo.tsx';
import { BookmarksDrawer } from './BookmarksDrawer.tsx';
import { MarkdownRenderer } from './MarkdownRenderer.tsx';
import { StudyModal } from './StudyModal.tsx';
import { ThemeToggle } from './ThemeToggle.tsx';

interface ChatWorkspaceProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  motionEnabled: boolean;
  onToggleMotion: () => void;
  user: UserProfile | null;
  freeTiers: FreeTierFlags;
  authToken: string | null;
  adminToken: string | null;
  threads: ChatThread[];
  activeThreadId: string;
  selectedTier: TierId;
  onSelectTier: (tier: TierId) => void;
  onSelectThread: (id: string) => void;
  onNewThread: () => void;
  onDeleteThread: (id: string) => void;
  onUpdateThread: (threadId: string, updater: (t: ChatThread) => ChatThread) => void;
  onOpenPlans: () => void;
  onOpenAdmin: () => void;
  onLogout: () => void;
  onRefreshProfile: () => void;
}

const TIER_RANK: Record<TierId, number> = { balance: 0, plus: 1, pro: 2 };

const FOCUS_CHIPS = [
  { label: 'Summarize', prefix: 'Give me a clear summary of: ' },
  { label: 'Step by Step', prefix: 'Explain step by step: ' },
  { label: 'Compare', prefix: 'Compare and contrast in a table: ' },
  { label: 'Deep Dive', prefix: 'Give me a thorough deep dive on: ' },
];

const IMAGE_STYLES = [
  'Digital Vector',
  'Minimal Poster',
  'Technical Diagram',
  'Editorial Illustration',
  'Emblem & Crest',
];

const ASPECT_RATIOS = ['1:1', '16:9', '4:3', '3:4'];

const TONE_OPTIONS: Array<{ id: ResponseTone; label: string }> = [
  { id: 'balanced', label: 'Balanced' },
  { id: 'simple', label: 'Simple' },
  { id: 'concise', label: 'Concise' },
  { id: 'academic', label: 'Academic' },
];

const BOOKMARKS_KEY = 'agni-bookmarks-v1';

const IMAGINE_PROMPTS = [
  'Futuristic floating glass observatory above clouds at sunrise',
  'Minimal geometric poster of ocean waves meeting warm golden light',
  'Clean isometric workstation desk with warm lamp and indoor plants',
  'Sleek flame-inspired crest emblem in amber, crimson, and midnight blue',
];

function loadBookmarks(): BookmarkItem[] {
  try {
    const raw = localStorage.getItem(BOOKMARKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
};

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function safeHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'Source';
  }
}

export function ChatWorkspace({
  theme,
  onToggleTheme,
  motionEnabled,
  onToggleMotion,
  user,
  freeTiers,
  authToken,
  adminToken,
  threads,
  activeThreadId,
  selectedTier,
  onSelectTier,
  onSelectThread,
  onNewThread,
  onDeleteThread,
  onUpdateThread,
  onOpenPlans,
  onOpenAdmin,
  onLogout,
  onRefreshProfile,
}: ChatWorkspaceProps) {
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState('');
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [chatSearch, setChatSearch] = useState('');
  const [webSearchEnabled, setWebSearchEnabled] = useState(false);
  const [expandedReasoning, setExpandedReasoning] = useState<Record<string, boolean>>({});
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [imagineMode, setImagineMode] = useState(false);
  const [imageStyle, setImageStyle] = useState(IMAGE_STYLES[0]);
  const [aspectRatio, setAspectRatio] = useState('16:9');
  const [generatingImage, setGeneratingImage] = useState(false);
  const [tone, setTone] = useState<ResponseTone>('balanced');
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [enhancing, setEnhancing] = useState(false);
  const [studyOpen, setStudyOpen] = useState(false);
  const [bookmarksOpen, setBookmarksOpen] = useState(false);
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(() => loadBookmarks());
  const [renamingThreadId, setRenamingThreadId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const speechSupported = Boolean(getSpeechRecognitionCtor());
  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const activeThread = threads.find((t) => t.id === activeThreadId) ?? threads[0];
  const displayName = user?.displayName || (adminToken ? 'Admin' : 'Historian');
  const firstName = displayName.trim().split(/\s+/)[0] || displayName;

  const canUseTier = (tier: TierId): boolean => {
    if (adminToken) return true;
    if (freeTiers[tier]) return true;
    if (!user) return false;
    return TIER_RANK[tier] <= TIER_RANK[user.tier];
  };

  const canUseImage = Boolean(adminToken || freeTiers.image || user?.tier === 'pro');

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeThread?.messages.length, streaming]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      recognitionRef.current?.stop();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const stopStreaming = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
  };

  useEffect(() => {
    try {
      localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(bookmarks.slice(0, 50)));
    } catch {
      // ignore storage quota errors
    }
  }, [bookmarks]);

  const toggleBookmark = (msg: ChatMessage) => {
    if (!activeThread || !msg.content) return;
    setBookmarks((prev) => {
      if (prev.some((b) => b.id === msg.id)) {
        return prev.filter((b) => b.id !== msg.id);
      }
      return [
        {
          id: msg.id,
          threadTitle: activeThread.title,
          content: msg.content,
          tier: msg.tier ?? 'balance',
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ];
    });
  };

  const ingestFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const allowed = new Set([
      'image/png',
      'image/jpeg',
      'image/webp',
      'image/gif',
      'application/pdf',
      'text/plain',
      'text/markdown',
      'text/csv',
    ]);
    const next: ChatAttachment[] = [];
    for (const file of Array.from(fileList).slice(0, 3 - attachments.length)) {
      const mime = file.type || (file.name.endsWith('.md') ? 'text/markdown' : file.name.endsWith('.txt') ? 'text/plain' : '');
      if (!allowed.has(mime)) {
        setError('Supported files: PNG, JPG, WEBP, GIF, PDF, TXT, MD, and CSV.');
        continue;
      }
      if (file.size > 4 * 1024 * 1024) {
        setError(`${file.name} exceeds the 4 MB attachment limit.`);
        continue;
      }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.onerror = () => reject(new Error('read failed'));
        reader.readAsDataURL(file);
      });
      const base64Data = dataUrl.includes(',') ? dataUrl.split(',')[1] : '';
      next.push({
        id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        mimeType: mime,
        sizeBytes: file.size,
        dataUrl: mime.startsWith('image/') ? dataUrl : undefined,
        base64Data,
      });
    }
    if (next.length > 0) {
      setError('');
      setAttachments((prev) => [...prev, ...next].slice(0, 3));
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    void ingestFiles(e.target.files);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    if (!imagineMode) {
      void ingestFiles(e.dataTransfer.files);
    }
  };

  const handleEnhancePrompt = async () => {
    const trimmed = input.trim();
    if (!trimmed || enhancing) return;
    setEnhancing(true);
    setError('');
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      if (adminToken) headers['X-Admin-Token'] = adminToken;

      const res = await fetch('/api/prompt/enhance', {
        method: 'POST',
        headers,
        body: JSON.stringify({ prompt: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Could not enhance prompt.');
        return;
      }
      if (typeof data.enhanced === 'string' && data.enhanced.trim()) {
        setInput(data.enhanced.trim());
      }
    } catch {
      setError('Connection error while enhancing prompt.');
    } finally {
      setEnhancing(false);
    }
  };

  const runAssistantStream = async (
    threadId: string,
    historyForApi: Array<{ role: 'user' | 'assistant'; content: string }>,
    assistantMsgId: string,
    useSearch: boolean,
    pendingAttachments: ChatAttachment[] = []
  ) => {
    const controller = new AbortController();
    abortRef.current = controller;
    setStreaming(true);

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      if (adminToken) headers['X-Admin-Token'] = adminToken;

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          tier: selectedTier,
          useWebSearch: useSearch,
          tone,
          messages: historyForApi,
          attachments: pendingAttachments.map((a) => ({
            name: a.name,
            mimeType: a.mimeType,
            base64Data: a.base64Data,
          })),
        }),
      });

      if (!res.ok || !res.body) {
        let errText = 'Could not reach Agni right now.';
        try {
          const data = await res.json();
          if (data?.error) errText = data.error;
        } catch {
          // ignore
        }
        setError(errText);
        onUpdateThread(threadId, (prev) => ({
          ...prev,
          messages: prev.messages.filter((m) => m.id !== assistantMsgId),
        }));
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let accumulated = '';
      let accumulatedThought = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const parts = buffer.split('\n\n');
        buffer = parts.pop() ?? '';

        for (const chunk of parts) {
          const line = chunk.trim();
          if (!line.startsWith('data:')) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;
          try {
            const event = JSON.parse(jsonStr);
            if (event.type === 'meta') {
              onUpdateThread(threadId, (prev) => ({
                ...prev,
                messages: prev.messages.map((m) =>
                  m.id === assistantMsgId
                    ? {
                        ...m,
                        thinkingDepthLabel: event.thinkingDepthLabel,
                        accuracyLabel: event.accuracyLabel,
                        usedWebSearch: Boolean(event.autoGrounded) || m.usedWebSearch,
                        usedUrlContext: Boolean(event.usedUrlContext) || m.usedUrlContext,
                      }
                    : m
                ),
              }));
            } else if (event.type === 'status' && typeof event.text === 'string') {
              onUpdateThread(threadId, (prev) => ({
                ...prev,
                messages: prev.messages.map((m) =>
                  m.id === assistantMsgId ? { ...m, statusText: event.text } : m
                ),
              }));
            } else if (event.type === 'delta' && typeof event.text === 'string') {
              accumulated += event.text;
              const snapshot = accumulated;
              onUpdateThread(threadId, (prev) => ({
                ...prev,
                updatedAt: new Date().toISOString(),
                messages: prev.messages.map((m) =>
                  m.id === assistantMsgId
                    ? { ...m, content: snapshot, statusText: undefined }
                    : m
                ),
              }));
            } else if (event.type === 'thought' && typeof event.text === 'string') {
              accumulatedThought += event.text;
              const tSnap = accumulatedThought;
              onUpdateThread(threadId, (prev) => ({
                ...prev,
                messages: prev.messages.map((m) =>
                  m.id === assistantMsgId ? { ...m, reasoning: tSnap } : m
                ),
              }));
            } else if (event.type === 'sources' && Array.isArray(event.sources)) {
              const sources = event.sources as CitationSource[];
              onUpdateThread(threadId, (prev) => ({
                ...prev,
                messages: prev.messages.map((m) =>
                  m.id === assistantMsgId ? { ...m, sources } : m
                ),
              }));
            } else if (event.type === 'done') {
              onUpdateThread(threadId, (prev) => ({
                ...prev,
                messages: prev.messages.map((m) =>
                  m.id === assistantMsgId
                    ? {
                        ...m,
                        statusText: undefined,
                        thinkingMs: typeof event.thinkingMs === 'number' ? event.thinkingMs : undefined,
                        verifiedPass: Boolean(event.verifiedPass),
                      }
                    : m
                ),
              }));
            } else if (event.type === 'error' && event.error) {
              setError(event.error);
              if (!accumulated) {
                onUpdateThread(threadId, (prev) => ({
                  ...prev,
                  messages: prev.messages.filter((m) => m.id !== assistantMsgId),
                }));
              }
            }
          } catch {
            // Skip malformed SSE frame
          }
        }
      }

      if (authToken) {
        onRefreshProfile();
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        return;
      }
      setError('Connection lost while streaming the reply. Please try again.');
      onUpdateThread(threadId, (prev) => ({
        ...prev,
        messages: prev.messages.filter((m) => m.id !== assistantMsgId || m.content.length > 0),
      }));
    } finally {
      abortRef.current = null;
      setStreaming(false);
    }
  };

  const handleGenerateImage = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || generatingImage || streaming || !activeThread) return;

    setError('');
    if (!canUseImage) {
      setError('Image generation is available on Agni Pro, Admin access, or when enabled free by the Admin.');
      return;
    }

    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}-u`,
      role: 'user',
      content: `Generate image (${imageStyle}, ${aspectRatio}): ${trimmed}`,
      tier: selectedTier,
      createdAt: new Date().toISOString(),
    };
    const assistantMsgId = `msg-${Date.now()}-img`;
    const placeholderMsg: ChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      tier: selectedTier,
      createdAt: new Date().toISOString(),
    };

    const nextTitle =
      activeThread.messages.length === 0
        ? trimmed.length > 40
          ? `Art: ${trimmed.slice(0, 36)}...`
          : `Art: ${trimmed}`
        : activeThread.title;

    onUpdateThread(activeThread.id, (prev) => ({
      ...prev,
      title: nextTitle,
      updatedAt: new Date().toISOString(),
      messages: [...prev.messages, userMsg, placeholderMsg],
    }));

    setInput('');
    setGeneratingImage(true);

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      if (adminToken) headers['X-Admin-Token'] = adminToken;

      const res = await fetch('/api/imagine', {
        method: 'POST',
        headers,
        body: JSON.stringify({ prompt: trimmed, style: imageStyle, aspectRatio }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Could not generate artwork.');
        onUpdateThread(activeThread.id, (prev) => ({
          ...prev,
          messages: prev.messages.filter((m) => m.id !== assistantMsgId),
        }));
        return;
      }

      onUpdateThread(activeThread.id, (prev) => ({
        ...prev,
        updatedAt: new Date().toISOString(),
        messages: prev.messages.map((m) =>
          m.id === assistantMsgId
            ? {
                ...m,
                content: data.caption || `${imageStyle} artwork`,
                artwork: {
                  svgDataUrl: data.svgDataUrl,
                  prompt: trimmed,
                  style: data.style || imageStyle,
                  aspectRatio: data.aspectRatio || aspectRatio,
                },
              }
            : m
        ),
      }));

      if (authToken) onRefreshProfile();
    } catch {
      setError('Connection error while generating artwork. Please try again.');
      onUpdateThread(activeThread.id, (prev) => ({
        ...prev,
        messages: prev.messages.filter((m) => m.id !== assistantMsgId),
      }));
    } finally {
      setGeneratingImage(false);
    }
  };

  const handleDownloadSvg = (svgDataUrl: string, name: string) => {
    const a = document.createElement('a');
    a.href = svgDataUrl;
    a.download = `agni-art-${name.slice(0, 24).replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.svg`;
    a.click();
  };

  const handleDownloadPng = (svgDataUrl: string, ratio: string, name: string) => {
    const dims: Record<string, [number, number]> = {
      '1:1': [1024, 1024],
      '16:9': [1280, 720],
      '4:3': [1024, 768],
      '3:4': [768, 1024],
    };
    const [w, h] = dims[ratio] ?? [1024, 1024];
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, w, h);
      const pngUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = pngUrl;
      a.download = `agni-art-${name.slice(0, 24).replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`;
      a.click();
    };
    img.src = svgDataUrl;
  };

  const sendMessage = async (textToSend: string) => {
    if (imagineMode) {
      await handleGenerateImage(textToSend);
      return;
    }
    const currentAttachments = [...attachments];
    const trimmed = textToSend.trim() || (currentAttachments.length > 0 ? 'Analyze the attached file.' : '');
    if (!trimmed || streaming || generatingImage || !activeThread) return;

    setError('');
    if (!canUseTier(selectedTier)) {
      setError(
        `Agni ${selectedTier === 'pro' ? 'Pro' : selectedTier === 'plus' ? 'Plus' : 'Balance'} is locked. Upgrade on Plans or ask the admin to enable free access.`
      );
      return;
    }

    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}-u`,
      role: 'user',
      content: trimmed,
      tier: selectedTier,
      attachments: currentAttachments.map((a) => ({
        name: a.name,
        mimeType: a.mimeType,
        previewUrl: a.dataUrl,
      })),
      createdAt: new Date().toISOString(),
    };
    const assistantMsgId = `msg-${Date.now()}-a`;
    const placeholderMsg: ChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      tier: selectedTier,
      usedWebSearch: webSearchEnabled,
      statusText: 'Where all knowledge meets...',
      createdAt: new Date().toISOString(),
    };

    const nextTitle =
      activeThread.messages.length === 0
        ? trimmed.length > 42
          ? `${trimmed.slice(0, 42)}...`
          : trimmed
        : activeThread.title;

    const historyForApi = [...activeThread.messages, userMsg]
      .filter((m) => m.content && m.content.trim().length > 0)
      .map((m) => ({
        role: m.role,
        content: m.content.trim(),
      }));

    onUpdateThread(activeThread.id, (prev) => ({
      ...prev,
      title: nextTitle,
      tier: selectedTier,
      updatedAt: new Date().toISOString(),
      messages: [...prev.messages, userMsg, placeholderMsg],
    }));

    setInput('');
    setAttachments([]);
    await runAssistantStream(
      activeThread.id,
      historyForApi,
      assistantMsgId,
      webSearchEnabled,
      currentAttachments
    );
  };

  const handleRegenerate = async () => {
    if (!activeThread || streaming || activeThread.messages.length === 0) return;
    setError('');
    const msgs = [...activeThread.messages];
    if (msgs[msgs.length - 1]?.role === 'assistant') {
      msgs.pop();
    }
    if (msgs.length === 0 || msgs[msgs.length - 1]?.role !== 'user') return;

    const assistantMsgId = `msg-${Date.now()}-a`;
    const placeholderMsg: ChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      tier: selectedTier,
      usedWebSearch: webSearchEnabled,
      statusText: 'Almost there — final touches...',
      createdAt: new Date().toISOString(),
    };

    onUpdateThread(activeThread.id, (prev) => ({
      ...prev,
      tier: selectedTier,
      updatedAt: new Date().toISOString(),
      messages: [...msgs, placeholderMsg],
    }));

    await runAssistantStream(
      activeThread.id,
      msgs
        .filter((m) => m.content && m.content.trim().length > 0)
        .map((m) => ({ role: m.role, content: m.content.trim() })),
      assistantMsgId,
      webSearchEnabled
    );
  };

  const handleSaveEdit = async (msgId: string) => {
    if (!activeThread || streaming) return;
    const trimmed = editingText.trim();
    if (!trimmed) return;
    const idx = activeThread.messages.findIndex((m) => m.id === msgId);
    if (idx === -1) return;

    const prior = activeThread.messages.slice(0, idx);
    const updatedUser: ChatMessage = {
      ...activeThread.messages[idx],
      content: trimmed,
      createdAt: new Date().toISOString(),
    };
    const assistantMsgId = `msg-${Date.now()}-a`;
    const placeholderMsg: ChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      tier: selectedTier,
      usedWebSearch: webSearchEnabled,
      statusText: 'Where all knowledge meets...',
      createdAt: new Date().toISOString(),
    };

    setEditingMsgId(null);
    setEditingText('');
    onUpdateThread(activeThread.id, (prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      messages: [...prior, updatedUser, placeholderMsg],
    }));

    await runAssistantStream(
      activeThread.id,
      [...prior, updatedUser]
        .filter((m) => m.content && m.content.trim().length > 0)
        .map((m) => ({ role: m.role, content: m.content.trim() })),
      assistantMsgId,
      webSearchEnabled
    );
  };

  const handleToggleVoice = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const rec = new Ctor();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.continuous = false;
    rec.onresult = (event) => {
      const last = event.results[event.results.length - 1];
      const transcript = last?.[0]?.transcript?.trim();
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const handleSpeakToggle = (msgId: string, text: string) => {
    if (!ttsSupported) return;
    if (speakingMsgId === msgId) {
      window.speechSynthesis.cancel();
      setSpeakingMsgId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const plain = text.replace(/[#*`>_~[\]()]/g, ' ').replace(/\s+/g, ' ').trim();
    const utter = new SpeechSynthesisUtterance(plain.slice(0, 3500));
    utter.rate = 1.02;
    utter.onend = () => setSpeakingMsgId(null);
    utter.onerror = () => setSpeakingMsgId(null);
    setSpeakingMsgId(msgId);
    window.speechSynthesis.speak(utter);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(input);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsgId(id);
      setTimeout(() => setCopiedMsgId(null), 1800);
    } catch {
      setCopiedMsgId(null);
    }
  };

  const handleExportMarkdown = () => {
    if (!activeThread || activeThread.messages.length === 0) return;
    const md = activeThread.messages
      .map((m) => {
        const heading = m.role === 'user' ? `### ${firstName}` : `### Agni (${PLAN_MAP[m.tier ?? 'balance'].name})`;
        return `${heading}\n\n${m.content}`;
      })
      .join('\n\n---\n\n');
    const blob = new Blob([`# ${activeThread.title}\n\n${md}\n`], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `agni-chat-${activeThread.id.slice(-6)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const tierList: TierId[] = ['balance', 'plus', 'pro'];
  const filteredThreads = threads
    .filter((t) => !chatSearch.trim() || t.title.toLowerCase().includes(chatSearch.trim().toLowerCase()))
    .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="px-4 py-3.5 border-b border-stone-200/80 dark:border-slate-800/80 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <AgniLogo size={26} />
          <span className="font-serif text-2xl font-semibold tracking-tight text-stone-900 dark:text-slate-50">
            Agni
          </span>
        </div>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close sidebar"
          className="lg:hidden w-8 h-8 inline-flex items-center justify-center rounded-lg text-stone-500 dark:text-slate-400 hover:bg-stone-200/70 dark:hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-3 space-y-2">
        <button
          type="button"
          onClick={() => {
            onNewThread();
            setSidebarOpen(false);
          }}
          className="w-full inline-flex items-center justify-center gap-2 h-9 px-3 rounded-lg bg-gradient-to-r from-orange-600 to-red-600 hover:from-orange-500 hover:to-red-500 text-white text-xs font-semibold transition-all cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>New chat</span>
        </button>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={chatSearch}
            onChange={(e) => setChatSearch(e.target.value)}
            placeholder="Search chats..."
            className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-stone-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/70 text-stone-900 dark:text-slate-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-orange-600 dark:focus:ring-amber-400"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3 pb-3 space-y-1">
        <p className="px-2.5 pt-1 pb-2 text-[11px] font-medium text-stone-500 dark:text-slate-400">
          Chats
        </p>
        {filteredThreads.map((t) => {
          const isActive = t.id === activeThread?.id;
          const isRenaming = renamingThreadId === t.id;
          return (
            <div
              key={t.id}
              className={`group flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs transition-colors ${
                isActive
                  ? 'bg-stone-200/80 dark:bg-slate-800/90 text-stone-900 dark:text-slate-50 font-medium'
                  : 'text-stone-600 dark:text-slate-400 hover:bg-stone-200/50 dark:hover:bg-slate-900/80 hover:text-stone-900 dark:hover:text-slate-200'
              }`}
            >
              {isRenaming ? (
                <input
                  type="text"
                  autoFocus
                  value={renameText}
                  onChange={(e) => setRenameText(e.target.value)}
                  onBlur={() => {
                    const clean = renameText.trim();
                    if (clean) {
                      onUpdateThread(t.id, (prev) => ({ ...prev, title: clean.slice(0, 60) }));
                    }
                    setRenamingThreadId(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const clean = renameText.trim();
                      if (clean) {
                        onUpdateThread(t.id, (prev) => ({ ...prev, title: clean.slice(0, 60) }));
                      }
                      setRenamingThreadId(null);
                    } else if (e.key === 'Escape') {
                      setRenamingThreadId(null);
                    }
                  }}
                  className="flex-1 min-w-0 bg-white dark:bg-slate-950 border border-orange-400 rounded px-1.5 py-0.5 text-xs focus:outline-none"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onSelectThread(t.id);
                    setSidebarOpen(false);
                  }}
                  className="flex-1 text-left truncate cursor-pointer flex items-center gap-1.5 min-w-0"
                >
                  {t.pinned && <Pin className="w-3 h-3 text-orange-600 dark:text-amber-400 shrink-0" />}
                  <span className="truncate">{t.title}</span>
                </button>
              )}
              {!isRenaming && (
                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateThread(t.id, (prev) => ({ ...prev, pinned: !prev.pinned }))
                    }
                    aria-label={t.pinned ? 'Unpin chat' : 'Pin chat'}
                    title={t.pinned ? 'Unpin' : 'Pin'}
                    className="text-stone-500 hover:text-orange-600 dark:text-slate-400 dark:hover:text-amber-400 cursor-pointer"
                  >
                    <Pin className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRenamingThreadId(t.id);
                      setRenameText(t.title);
                    }}
                    aria-label="Rename chat"
                    title="Rename"
                    className="text-stone-500 hover:text-stone-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                  {threads.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteThread(t.id)}
                      aria-label={`Delete ${t.title}`}
                      className="text-stone-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
        {filteredThreads.length === 0 && (
          <p className="px-2.5 py-4 text-xs text-stone-500 dark:text-slate-500">
            No matching chats.
          </p>
        )}
      </div>

      <div className="p-3 border-t border-stone-200/80 dark:border-slate-800/80 space-y-2.5">
        <div className="flex items-center gap-1.5">
          <div className="flex-1">
            <ThemeToggle theme={theme} onToggle={onToggleTheme} compact />
          </div>
          <button
            type="button"
            onClick={() => setBookmarksOpen(true)}
            title="Saved notes"
            aria-label="Open saved notes"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-stone-300/80 dark:border-slate-700 bg-white dark:bg-slate-900 text-stone-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer shrink-0 relative"
          >
            <Bookmark className="w-4 h-4" />
            {bookmarks.length > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-orange-600 text-[9px] font-bold text-white flex items-center justify-center">
                {bookmarks.length > 9 ? '9+' : bookmarks.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={onToggleMotion}
            title={motionEnabled ? 'Pause background effects' : 'Enable background effects'}
            aria-label={motionEnabled ? 'Pause background effects' : 'Enable background effects'}
            className={`w-9 h-9 inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer shrink-0 ${
              motionEnabled
                ? 'border-orange-300 dark:border-amber-500/50 bg-orange-50 dark:bg-orange-950/30 text-orange-600 dark:text-amber-400'
                : 'border-stone-300/80 dark:border-slate-700 bg-white dark:bg-slate-900 text-stone-500 dark:text-slate-400'
            }`}
          >
            <Sparkles className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenAdmin}
            title="Admin Console"
            aria-label="Open Admin Console"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-stone-300/80 dark:border-slate-700 bg-white dark:bg-slate-900 text-stone-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <Shield className="w-4 h-4 text-orange-600 dark:text-amber-400" />
          </button>
        </div>

        <div className="rounded-lg border border-stone-200/90 dark:border-slate-800/90 bg-white/80 dark:bg-slate-900/75 backdrop-blur-sm p-3 space-y-2">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-stone-900 dark:text-slate-100 truncate">
              {displayName}
            </p>
            <p className="text-[11px] font-mono text-stone-500 dark:text-slate-400 truncate">
              {user?.agniId ?? 'admin session'}
            </p>
          </div>
          {user && (
            <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-slate-400">
              <span>
                {PLAN_MAP[user.tier].name}
                {user.planSource === 'admin_free' ? ' (Free)' : ''}
              </span>
              <span className="font-mono tabular-nums">{user.dailyQueries} today</span>
            </div>
          )}
          <div className="flex items-center justify-between pt-1.5 border-t border-stone-200/70 dark:border-slate-800">
            <button
              type="button"
              onClick={onOpenPlans}
              className="text-[11px] font-medium text-orange-700 dark:text-amber-400 hover:underline cursor-pointer"
            >
              Plans
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1 text-[11px] text-stone-500 hover:text-stone-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  const lastAssistantIdx = activeThread
    ? activeThread.messages.reduce((last, m, idx) => (m.role === 'assistant' ? idx : last), -1)
    : -1;

  return (
    <div className="relative z-10 flex h-screen overflow-hidden text-[#1B1917] dark:text-[#F3F2EE]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-72 shrink-0 border-r border-stone-200/80 dark:border-slate-800/80 bg-[#F3F1EC]/80 dark:bg-[#0B0D11]/75 backdrop-blur-md">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setSidebarOpen(false)} />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full bg-[#F3F1EC]/95 dark:bg-[#0B0D11]/95 backdrop-blur-md border-r border-stone-200 dark:border-slate-800">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Chat Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="px-4 sm:px-6 h-14 border-b border-stone-200/80 dark:border-slate-800/80 bg-[#F8F7F4]/70 dark:bg-[#0F1115]/65 backdrop-blur-md flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open chat history"
              className="lg:hidden w-9 h-9 inline-flex items-center justify-center rounded-lg border border-stone-300 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 text-stone-700 dark:text-slate-200 cursor-pointer shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>

            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-stone-200/75 dark:bg-slate-900/85 overflow-x-auto max-w-full">
              {tierList.map((tierId) => {
                const locked = !canUseTier(tierId);
                const isSelected = !imagineMode && selectedTier === tierId;
                const isFreeByAdmin = tierId !== 'balance' && freeTiers[tierId];
                return (
                  <button
                    key={tierId}
                    type="button"
                    onClick={() => {
                      setImagineMode(false);
                      if (locked) {
                        setError(
                          `Agni ${tierId === 'pro' ? 'Pro' : tierId === 'plus' ? 'Plus' : 'Balance'} is locked. Upgrade on Plans or ask the admin to enable free access.`
                        );
                      } else {
                        setError('');
                      }
                      onSelectTier(tierId);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? 'bg-white dark:bg-slate-800 text-stone-900 dark:text-slate-50 shadow-sm'
                        : 'text-stone-600 dark:text-slate-400 hover:text-stone-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {locked && <Lock className="w-3 h-3 opacity-70" />}
                    <span>
                      {tierId === 'balance' ? 'Balance' : tierId === 'plus' ? 'Plus' : 'Pro'}
                      {isFreeByAdmin ? ' · Free' : ''}
                    </span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  setImagineMode(true);
                  if (!canUseImage) {
                    setError('Image generation is available on Agni Pro, Admin access, or when enabled free by the Admin.');
                  } else {
                    setError('');
                  }
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  imagineMode
                    ? 'bg-white dark:bg-slate-800 text-orange-700 dark:text-amber-400 shadow-sm'
                    : 'text-stone-600 dark:text-slate-400 hover:text-stone-900 dark:hover:text-slate-200'
                }`}
              >
                {!canUseImage ? <Lock className="w-3 h-3 opacity-70" /> : <ImageIcon className="w-3.5 h-3.5" />}
                <span>Imagine{freeTiers.image ? ' · Free' : ''}</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeThread && activeThread.messages.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setStudyOpen(true)}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-orange-300/80 dark:border-amber-500/40 bg-orange-50/90 dark:bg-orange-950/40 text-xs font-medium text-orange-700 dark:text-amber-300 hover:bg-orange-100 dark:hover:bg-orange-950/70 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Study</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportMarkdown}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-stone-300/80 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 text-xs font-medium text-stone-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Export</span>
                </button>
              </>
            )}
            <span className="hidden md:inline text-xs text-stone-500 dark:text-slate-400 whitespace-nowrap">
              {imagineMode
                ? 'Vector Image AI'
                : `${PLAN_MAP[selectedTier].shortSpec}${adminToken ? ' · Admin Free' : ''}`}
            </span>
          </div>
        </header>

        {/* Transcript */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-10 py-8">
          <div className="max-w-3xl mx-auto">
            {!activeThread || activeThread.messages.length === 0 ? (
              <div className="py-10 sm:py-16 flex flex-col items-center text-center">
                <div className="w-16 h-16 rounded-2xl bg-orange-50/90 dark:bg-orange-950/45 border border-orange-200/80 dark:border-orange-900/50 backdrop-blur-sm flex items-center justify-center mb-5 shadow-sm">
                  <AgniLogo size={40} />
                </div>
                <h1 className="font-serif text-3xl sm:text-5xl font-semibold text-stone-900 dark:text-slate-50 leading-tight">
                  {imagineMode ? `Create artwork, ${firstName}.` : `Hello, ${firstName}.`}
                </h1>
                <p className="mt-3 text-sm sm:text-base text-stone-600 dark:text-slate-300 max-w-lg leading-relaxed">
                  {imagineMode
                    ? 'Describe any scene, poster, diagram, or emblem and Agni Imagine will illustrate crisp downloadable SVG and PNG artwork.'
                    : 'I am Agni — where all knowledge meets. Ask anything across science, coding, writing, math, everyday ideas, or switch to Imagine to create artwork.'}
                </p>
                {!imagineMode && (
                  <p className="mt-2.5 text-xs font-medium text-orange-700 dark:text-amber-400">
                    {PLAN_MAP[selectedTier].name}: {PLAN_MAP[selectedTier].thinkingLabel} · {PLAN_MAP[selectedTier].accuracyLabel}
                  </p>
                )}

                <div className="mt-8 w-full grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
                  {imagineMode
                    ? IMAGINE_PROMPTS.map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => void handleGenerateImage(p)}
                          className="p-4 rounded-xl border border-stone-200/90 dark:border-slate-800/90 bg-white/80 dark:bg-[#13171F]/75 backdrop-blur-md hover:border-orange-400/70 dark:hover:border-amber-500/50 transition-colors cursor-pointer shadow-sm"
                        >
                          <p className="text-[11px] font-medium text-stone-500 dark:text-slate-400 mb-1">
                            {imageStyle}
                          </p>
                          <p className="text-sm text-stone-800 dark:text-slate-200 leading-snug">
                            {p}
                          </p>
                        </button>
                      ))
                    : QUICK_PROMPTS.map((item) => (
                        <button
                          key={item.text}
                          type="button"
                          onClick={() => void sendMessage(item.text)}
                          className="p-4 rounded-xl border border-stone-200/90 dark:border-slate-800/90 bg-white/80 dark:bg-[#13171F]/75 backdrop-blur-md hover:border-orange-400/70 dark:hover:border-amber-500/50 transition-colors cursor-pointer shadow-sm"
                        >
                          <p className="text-[11px] font-medium text-stone-500 dark:text-slate-400 mb-1">
                            {item.era}
                          </p>
                          <p className="text-sm text-stone-800 dark:text-slate-200 leading-snug">
                            {item.text}
                          </p>
                        </button>
                      ))}
                </div>
              </div>
            ) : (
              <div className="space-y-7">
                {activeThread.messages.map((msg, idx) => {
                  if (msg.role === 'user') {
                    const isEditing = editingMsgId === msg.id;
                    return (
                      <div key={msg.id} className="group flex flex-col items-end gap-1.5">
                        {isEditing ? (
                          <div className="w-full max-w-[88%] rounded-2xl border border-orange-400 dark:border-amber-500/70 bg-white/95 dark:bg-[#13171F]/95 p-3 space-y-2 shadow-sm">
                            <textarea
                              rows={3}
                              value={editingText}
                              onChange={(e) => setEditingText(e.target.value)}
                              className="w-full resize-none text-sm bg-transparent text-stone-900 dark:text-slate-100 focus:outline-none"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMsgId(null);
                                  setEditingText('');
                                }}
                                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-stone-300 dark:border-slate-700 text-stone-700 dark:text-slate-300 cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleSaveEdit(msg.id)}
                                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-gradient-to-r from-orange-600 to-red-600 text-white cursor-pointer"
                              >
                                Save &amp; resend
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="max-w-[85%] rounded-2xl rounded-br-sm px-4 py-3 bg-gradient-to-r from-orange-600 to-red-600 text-white text-[15px] leading-relaxed whitespace-pre-wrap shadow-sm space-y-2">
                              {msg.attachments && msg.attachments.length > 0 && (
                                <div className="flex flex-wrap gap-2">
                                  {msg.attachments.map((att) =>
                                    att.previewUrl ? (
                                      <img
                                        key={att.name}
                                        src={att.previewUrl}
                                        alt={att.name}
                                        className="max-h-36 rounded-lg border border-white/25 object-cover"
                                      />
                                    ) : (
                                      <span
                                        key={att.name}
                                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/15 text-xs"
                                      >
                                        <FileText className="w-3.5 h-3.5" />
                                        <span className="truncate max-w-[160px]">{att.name}</span>
                                      </span>
                                    )
                                  )}
                                </div>
                              )}
                              <div>{msg.content}</div>
                            </div>
                            {!streaming && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMsgId(msg.id);
                                  setEditingText(msg.content);
                                }}
                                className="inline-flex items-center gap-1 text-[11px] text-stone-500 hover:text-stone-900 dark:text-slate-400 dark:hover:text-slate-100 opacity-70 group-hover:opacity-100 cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" />
                                <span>Edit</span>
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    );
                  }

                  const tierLabel = PLAN_MAP[msg.tier ?? 'balance'].name;
                  const isEmptyStreaming = streaming && msg.content.length === 0;
                  const isThoughtExpanded = Boolean(expandedReasoning[msg.id]);
                  const isLastAssistant = idx === lastAssistantIdx;

                  return (
                    <article key={msg.id} className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-lg bg-orange-50/90 dark:bg-orange-950/50 border border-orange-200/70 dark:border-orange-900/50 flex items-center justify-center shrink-0 mt-0.5">
                        <AgniLogo size={20} />
                      </div>
                      <div className="flex-1 min-w-0 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-medium text-stone-500 dark:text-slate-400">
                            {tierLabel}
                            {msg.thinkingDepthLabel ? ` · ${msg.thinkingDepthLabel}` : ''}
                            {msg.accuracyLabel ? ` · ${msg.accuracyLabel}` : ''}
                            {typeof msg.thinkingMs === 'number' && msg.thinkingMs >= 100
                              ? ` · ${(msg.thinkingMs / 1000).toFixed(1)}s`
                              : ''}
                          </p>
                          {msg.content.length > 0 && (
                            <div className="flex items-center gap-3">
                              {ttsSupported && (
                                <button
                                  type="button"
                                  onClick={() => handleSpeakToggle(msg.id, msg.content)}
                                  className="inline-flex items-center gap-1 text-xs text-stone-500 hover:text-stone-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
                                >
                                  {speakingMsgId === msg.id ? (
                                    <>
                                      <VolumeX className="w-3.5 h-3.5 text-orange-600 dark:text-amber-400" />
                                      <span>Stop</span>
                                    </>
                                  ) : (
                                    <>
                                      <Volume2 className="w-3.5 h-3.5" />
                                      <span>Listen</span>
                                    </>
                                  )}
                                </button>
                              )}
                              {isLastAssistant && !streaming && (
                                <button
                                  type="button"
                                  onClick={() => void handleRegenerate()}
                                  className="inline-flex items-center gap-1 text-xs text-stone-500 hover:text-stone-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>Retry</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleCopy(msg.id, msg.content)}
                                className="inline-flex items-center gap-1 text-xs text-stone-500 hover:text-stone-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
                              >
                                {copiedMsgId === msg.id ? (
                                  <>
                                    <Check className="w-3.5 h-3.5" />
                                    <span>Copied</span>
                                  </>
                                ) : (
                                  <>
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleBookmark(msg)}
                              aria-label={bookmarks.some((b) => b.id === msg.id) ? 'Remove bookmark' : 'Save note'}
                              className={`inline-flex items-center gap-1 text-xs cursor-pointer ${
                                bookmarks.some((b) => b.id === msg.id)
                                  ? 'text-orange-600 dark:text-amber-400 font-medium'
                                  : 'text-stone-500 hover:text-stone-900 dark:text-slate-400 dark:hover:text-slate-100'
                              }`}
                            >
                              <Bookmark
                                className={`w-3.5 h-3.5 ${bookmarks.some((b) => b.id === msg.id) ? 'fill-current' : ''}`}
                              />
                              <span>{bookmarks.some((b) => b.id === msg.id) ? 'Saved' : 'Save'}</span>
                            </button>
                          </div>
                          )}
                        </div>

                        {/* Collapsible Reasoning & Verification Trace */}
                        {msg.reasoning && (
                          <div className="rounded-lg border border-stone-200/80 dark:border-slate-800/80 bg-stone-50/85 dark:bg-slate-900/60 backdrop-blur-sm overflow-hidden">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedReasoning((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))
                              }
                              className="w-full px-3.5 py-2 flex items-center gap-1.5 text-xs font-medium text-stone-600 dark:text-slate-300 hover:text-stone-900 dark:hover:text-slate-100 cursor-pointer"
                            >
                              {isThoughtExpanded ? (
                                <ChevronDown className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5" />
                              )}
                              <span>Reasoning trace</span>
                            </button>
                            {isThoughtExpanded && (
                              <p className="px-3.5 pb-3 text-xs leading-relaxed text-stone-600 dark:text-slate-400 whitespace-pre-wrap border-t border-stone-200/60 dark:border-slate-800/60 pt-2">
                                {msg.reasoning}
                              </p>
                            )}
                          </div>
                        )}

                        <div className="rounded-xl border border-stone-200/90 dark:border-slate-800/90 bg-white/85 dark:bg-[#13171F]/80 backdrop-blur-md px-5 py-4 shadow-sm">
                          {msg.artwork ? (
                            <div className="space-y-3">
                              <div className="rounded-lg overflow-hidden border border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-slate-950">
                                <img
                                  src={msg.artwork.svgDataUrl}
                                  alt={msg.artwork.prompt}
                                  className="w-full h-auto block"
                                />
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600 dark:text-slate-300">
                                <span>{msg.content}</span>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleDownloadSvg(msg.artwork!.svgDataUrl, msg.artwork!.prompt)}
                                    className="px-2.5 py-1 rounded-md border border-stone-300 dark:border-slate-700 hover:bg-stone-100 dark:hover:bg-slate-800 font-medium cursor-pointer"
                                  >
                                    Download SVG
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleDownloadPng(
                                        msg.artwork!.svgDataUrl,
                                        msg.artwork!.aspectRatio,
                                        msg.artwork!.prompt
                                      )
                                    }
                                    className="px-2.5 py-1 rounded-md bg-gradient-to-r from-orange-600 to-red-600 text-white font-medium hover:opacity-90 cursor-pointer"
                                  >
                                    Download PNG
                                  </button>
                                </div>
                              </div>
                            </div>
                          ) : isEmptyStreaming || (generatingImage && msg.content.length === 0) ? (
                            <div className="space-y-2.5 py-1">
                              <p className="text-xs font-medium text-orange-700 dark:text-amber-400 animate-pulse">
                                {generatingImage
                                  ? 'Almost there — final touches on your artwork...'
                                  : msg.statusText || 'Where all knowledge meets...'}
                              </p>
                              <div className="space-y-2.5 animate-pulse">
                                <div className="h-3.5 bg-stone-200 dark:bg-slate-800 rounded w-3/4" />
                                <div className="h-3.5 bg-stone-200 dark:bg-slate-800 rounded w-full" />
                                <div className="h-3.5 bg-stone-200 dark:bg-slate-800 rounded w-5/6" />
                              </div>
                            </div>
                          ) : (
                            <MarkdownRenderer content={msg.content} />
                          )}
                        </div>

                        {/* Grounded Web Sources */}
                        {msg.sources && msg.sources.length > 0 && (
                          <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-stone-600 dark:text-slate-400">
                            <span className="font-medium text-stone-500 dark:text-slate-400">Sources:</span>
                            {msg.sources.map((src) => (
                              <a
                                key={src.url}
                                href={src.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-orange-700 dark:text-amber-400 hover:underline"
                              >
                                <span className="truncate max-w-[200px]">
                                  {src.title || safeHostname(src.url)}
                                </span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
                <div ref={scrollEndRef} />
              </div>
            )}
          </div>
        </div>

        {/* Composer */}
        <div className="px-4 sm:px-6 lg:px-10 py-3.5 border-t border-stone-200/80 dark:border-slate-800/80 bg-[#F8F7F4]/70 dark:bg-[#0F1115]/65 backdrop-blur-md">
          <div className="max-w-3xl mx-auto space-y-2">
            {/* Quick Focus Helper Buttons OR Imagine Style/Ratio Controls */}
            {imagineMode ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {IMAGE_STYLES.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setImageStyle(s)}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                        imageStyle === s
                          ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-amber-400'
                          : 'border-stone-200/90 dark:border-slate-800 bg-white/75 dark:bg-slate-900/75 text-stone-600 dark:text-slate-300'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
                <div className="inline-flex items-center gap-1 p-0.5 rounded-md bg-stone-200/75 dark:bg-slate-900/80">
                  {ASPECT_RATIOS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setAspectRatio(r)}
                      className={`px-2 py-0.5 text-[11px] font-mono rounded transition-colors cursor-pointer ${
                        aspectRatio === r
                          ? 'bg-white dark:bg-slate-800 text-stone-900 dark:text-slate-50 shadow-sm'
                          : 'text-stone-600 dark:text-slate-400'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {FOCUS_CHIPS.map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() =>
                        setInput((prev) =>
                          prev.startsWith(chip.prefix) ? prev : `${chip.prefix}${prev}`
                        )
                      }
                      className="px-2.5 py-1 text-[11px] font-medium rounded-md border border-stone-200/90 dark:border-slate-800 bg-white/75 dark:bg-slate-900/75 text-stone-600 dark:text-slate-300 hover:border-orange-400/70 dark:hover:border-amber-500/50 transition-colors cursor-pointer"
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
                <div className="inline-flex items-center gap-0.5 p-0.5 rounded-md bg-stone-200/75 dark:bg-slate-900/80">
                  {TONE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setTone(opt.id)}
                      className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                        tone === opt.id
                          ? 'bg-white dark:bg-slate-800 text-stone-900 dark:text-slate-50 shadow-sm'
                          : 'text-stone-600 dark:text-slate-400 hover:text-stone-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {attachments.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-white/90 dark:bg-slate-900/90 text-xs text-stone-700 dark:text-slate-200"
                  >
                    {att.dataUrl ? (
                      <img src={att.dataUrl} alt={att.name} className="w-6 h-6 rounded object-cover" />
                    ) : (
                      <FileText className="w-4 h-4 text-orange-600 dark:text-amber-400" />
                    )}
                    <span className="truncate max-w-[140px]">{att.name}</span>
                    <button
                      type="button"
                      onClick={() => setAttachments((prev) => prev.filter((a) => a.id !== att.id))}
                      aria-label={`Remove ${att.name}`}
                      className="text-stone-400 hover:text-red-500 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {error && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-red-700 dark:text-red-400 bg-red-50/95 dark:bg-red-950/60 border border-red-200 dark:border-red-900/60 rounded-lg px-3.5 py-2.5">
                <span>{error}</span>
                {!canUseTier(selectedTier) && (
                  <button
                    type="button"
                    onClick={onOpenPlans}
                    className="font-semibold underline underline-offset-2 cursor-pointer whitespace-nowrap"
                  >
                    View plans
                  </button>
                )}
              </div>
            )}

            <div
              onDragOver={(e) => {
                e.preventDefault();
                if (!imagineMode) setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              className={`flex items-end gap-1 rounded-2xl border bg-white/90 dark:bg-[#13171F]/90 backdrop-blur-md p-2 focus-within:ring-2 focus-within:ring-orange-600 dark:focus-within:ring-amber-400 shadow-sm transition-colors ${
                dragOver
                  ? 'border-orange-500 ring-2 ring-orange-500/40'
                  : 'border-stone-300/90 dark:border-slate-700/90'
              }`}
            >
              {!imagineMode && (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,.txt,.md,.csv"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    title="Attach image, PDF, or text file"
                    aria-label="Attach file"
                    className="w-9 h-9 inline-flex items-center justify-center rounded-xl text-stone-500 hover:text-stone-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                  >
                    <Paperclip className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setWebSearchEnabled((v) => !v)}
                    title={webSearchEnabled ? 'Web search grounding on' : 'Enable web search grounding'}
                    aria-label="Toggle web search grounding"
                    className={`w-9 h-9 inline-flex items-center justify-center rounded-xl border transition-colors cursor-pointer shrink-0 ${
                      webSearchEnabled
                        ? 'border-orange-500/70 bg-orange-50 dark:bg-orange-950/40 text-orange-600 dark:text-amber-400'
                        : 'border-transparent text-stone-500 hover:text-stone-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-stone-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Globe className="w-4 h-4" />
                  </button>
                </>
              )}

              {speechSupported && (
                <button
                  type="button"
                  onClick={handleToggleVoice}
                  title={listening ? 'Stop dictation' : 'Voice input'}
                  aria-label={listening ? 'Stop dictation' : 'Start voice input'}
                  className={`w-9 h-9 inline-flex items-center justify-center rounded-xl transition-colors cursor-pointer shrink-0 ${
                    listening
                      ? 'bg-red-600 text-white'
                      : 'text-stone-500 hover:text-stone-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-stone-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
              )}

              <textarea
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  imagineMode
                    ? `Describe artwork to illustrate (${imageStyle}, ${aspectRatio})...`
                    : `Ask Agni anything, paste a link, or drop a file, ${firstName}...`
                }
                className="flex-1 resize-none max-h-36 px-2 py-2 text-sm sm:text-[15px] bg-transparent text-stone-900 dark:text-slate-100 placeholder:text-stone-400 dark:placeholder:text-slate-500 focus:outline-none"
              />

              {input.trim().length >= 3 && !streaming && (
                <button
                  type="button"
                  onClick={() => void handleEnhancePrompt()}
                  disabled={enhancing}
                  title="Enhance prompt"
                  aria-label="Enhance prompt"
                  className="w-9 h-9 inline-flex items-center justify-center rounded-xl text-orange-600 dark:text-amber-400 hover:bg-orange-50 dark:hover:bg-orange-950/40 disabled:opacity-40 cursor-pointer shrink-0"
                >
                  <Wand2 className={`w-4 h-4 ${enhancing ? 'animate-pulse' : ''}`} />
                </button>
              )}

              {streaming ? (
                <button
                  type="button"
                  onClick={stopStreaming}
                  aria-label="Stop generating"
                  className="w-9 h-9 inline-flex items-center justify-center rounded-xl bg-stone-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 transition-opacity cursor-pointer shrink-0"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={(!input.trim() && attachments.length === 0) || generatingImage}
                  onClick={() => void sendMessage(input)}
                  aria-label={imagineMode ? 'Generate image' : 'Send message'}
                  className="w-9 h-9 inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-orange-600 to-red-600 text-white hover:opacity-90 disabled:opacity-40 transition-opacity cursor-pointer shrink-0"
                >
                  {imagineMode ? <ImageIcon className="w-4 h-4" /> : <ArrowUp className="w-4 h-4" />}
                </button>
              )}
            </div>

            <p className="text-[11px] text-stone-500 dark:text-slate-400 text-center">
              {imagineMode
                ? 'Vector artwork studio · Free via Agni · Export as crisp SVG or PNG'
                : webSearchEnabled
                  ? 'Web search grounding enabled · Click sources below replies to verify'
                  : 'Agni · Where all knowledge meets'}
            </p>
          </div>
        </div>
      </div>

      {studyOpen && activeThread && (
        <StudyModal
          threadTitle={activeThread.title}
          contextText={activeThread.messages
            .slice(-8)
            .map((m) => `${m.role === 'user' ? 'User' : 'Agni'}: ${m.content}`)
            .join('\n\n')}
          authToken={authToken}
          adminToken={adminToken}
          onClose={() => setStudyOpen(false)}
        />
      )}

      {bookmarksOpen && (
        <BookmarksDrawer
          bookmarks={bookmarks}
          onRemove={(id) => setBookmarks((prev) => prev.filter((b) => b.id !== id))}
          onClose={() => setBookmarksOpen(false)}
        />
      )}
    </div>
  );
}
