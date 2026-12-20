export type TierId = 'balance' | 'plus' | 'pro';

export type ThemeMode = 'light' | 'dark';

export type AppView = 'chat' | 'plans' | 'admin';

export interface FreeTierFlags {
  balance: boolean;
  plus: boolean;
  pro: boolean;
  image: boolean;
}

export interface CitationSource {
  url: string;
  title?: string;
}

export interface GeneratedArtwork {
  svgDataUrl: string;
  prompt: string;
  style: string;
  aspectRatio: string;
}

export interface UserProfile {
  id: string;
  agniId: string; // e.g. "arjun@agni.id"
  displayName: string;
  email: string;
  tier: TierId;
  planSource: 'default' | 'paid' | 'admin_free';
  status: 'active' | 'suspended';
  createdAt: string;
  queriesCount: number;
  dailyQueries: number;
  lastActiveAt: string;
  billingCycle?: 'monthly' | 'annual';
  cardLast4?: string;
}

export type ResponseTone = 'balanced' | 'simple' | 'concise' | 'academic';

export interface ChatAttachment {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl?: string; // preview for images
  base64Data: string; // raw base64 sent to server
}

export interface BookmarkItem {
  id: string;
  threadTitle: string;
  content: string;
  tier: TierId;
  createdAt: string;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface FlashcardItem {
  front: string;
  back: string;
  dateHint?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  reasoning?: string;
  sources?: CitationSource[];
  artwork?: GeneratedArtwork;
  attachments?: Array<{ name: string; mimeType: string; previewUrl?: string }>;
  tier?: TierId;
  usedWebSearch?: boolean;
  usedUrlContext?: boolean;
  thinkingDepthLabel?: string;
  accuracyLabel?: string;
  verifiedPass?: boolean;
  thinkingMs?: number;
  statusText?: string;
  createdAt: string;
}

export interface ChatThread {
  id: string;
  title: string;
  tier: TierId;
  pinned?: boolean;
  messages: ChatMessage[];
  updatedAt: string;
}

export interface AdminStats {
  totalUsers: number;
  activeUsers: number;
  suspendedUsers: number;
  tierCounts: Record<TierId, number>;
  monthlyRevenueUsd: number;
  totalQueries: number;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  action: string;
  actor: string;
  detail: string;
}

export interface PlanDefinition {
  id: TierId;
  name: string;
  tagline: string;
  audience: string;
  monthlyPrice: number;
  annualPrice: number;
  dailyLimitLabel: string;
  thinkingLabel: string;
  accuracyLabel: string;
  shortSpec: string;
  responseDepth: string;
  sourcesLabel: string;
  highlights: string[];
}
