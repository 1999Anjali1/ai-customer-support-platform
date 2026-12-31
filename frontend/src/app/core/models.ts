// Types mirror the .NET DTOs (enums are serialised as strings by the API).
import type { IconName } from '../shared/icon.component';

export type Role = 'Customer' | 'Agent' | 'Admin';
export type ConversationStatus = 'Bot' | 'WaitingForAgent' | 'WithAgent' | 'Resolved';
export type MessageSender = 'Customer' | 'Assistant' | 'Agent' | 'System';
export type Sentiment = 'Positive' | 'Neutral' | 'Negative';
export type TicketStatus = 'Open' | 'InProgress' | 'Resolved' | 'Closed';
export type ArticleStatus = 'Pending' | 'Indexed' | 'Failed';

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  preferredLanguage: 'en' | 'ar';
}

export interface LoginResponse {
  token: string;
  expiresAt: string;
  user: User;
}

export interface Message {
  id: string;
  conversationId: string;
  sender: MessageSender;
  senderName: string | null;
  content: string;
  toolsUsed: string[];
  sources: string[];
  createdAt: string;
  /** client-only: true while the AI reply is still streaming */
  streaming?: boolean;
}

export interface ConversationSummary {
  id: string;
  status: ConversationStatus;
  language: 'en' | 'ar';
  customerName: string;
  customerMobile: string | null;
  assignedAgentName: string | null;
  escalationReason: string | null;
  lastMessage: string | null;
  createdAt: string;
  lastMessageAt: string;
  escalatedAt: string | null;
  sentiment: Sentiment | null;
  topic: string | null;
}

export interface ConversationDetail {
  conversation: ConversationSummary;
  summary: string | null;
  messages: Message[];
  /** True while the AI is still writing a reply (also after a page refresh). */
  aiReplying: boolean;
}

export interface Plan {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  monthlyPriceQar: number;
  dataGb: number | null;
  localMinutes: number | null;
  internationalMinutes: number;
  is5G: boolean;
}

export interface Bill {
  id: string;
  period: string;
  amountQar: number;
  dueDate: string;
  status: 'Unpaid' | 'Paid' | 'Overdue';
  paidAt: string | null;
}

export interface Account {
  accountNumber: string;
  mobileNumber: string;
  fullName: string;
  plan: Plan;
  dataUsedGb: number;
  isRoamingEnabled: boolean;
  outstandingQar: number;
  bills: Bill[];
}

export interface Ticket {
  id: string;
  number: string;
  customerName: string;
  category: string;
  priority: 'Low' | 'Medium' | 'High' | 'Urgent';
  status: TicketStatus;
  subject: string;
  description: string;
  createdByAi: boolean;
  conversationId: string | null;
  createdAt: string;
  updatedAt: string;
}

export type RefundStatus = 'PendingReview' | 'Approved' | 'Rejected';

export interface Refund {
  id: string;
  number: string;
  customerName: string;
  billPeriod: string;
  billAmountQar: number;
  amountQar: number;
  reason: string;
  status: RefundStatus;
  reviewedByName: string | null;
  reviewNote: string | null;
  conversationId: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

/** Something the AI remembers from an earlier chat. The customer can delete it. */
export interface MemoryNote {
  id: string;
  note: string;
  date: string;
}

/** A change the AI prepared. Nothing happens until the customer presses Confirm. */
export interface PendingAction {
  id: string;
  conversationId: string;
  type: 'ChangePlan' | 'SetRoaming' | 'RequestRefund';
  status: 'Pending' | 'Confirmed' | 'Cancelled' | 'Failed' | 'Superseded';
  summaryEn: string;
  summaryAr: string;
  expiresAt: string;
}

export interface KnowledgeArticle {
  id: string;
  title: string;
  category: string;
  language: 'en' | 'ar';
  content: string;
  status: ArticleStatus;
  indexingError: string | null;
  chunkCount: number;
  createdAt: string;
  indexedAt: string | null;
}

export interface KnowledgeHit {
  articleId: string;
  articleTitle: string;
  content: string;
  score: number;
  matchedBy: string;
}

export interface CountItem {
  label: string;
  count: number;
}

export interface AnalyticsOverview {
  totalConversations: number;
  resolvedByAi: number;
  escalated: number;
  aiResolutionRate: number;
  waitingInQueue: number;
  openTickets: number;
  ticketsCreatedByAi: number;
  averageMinutesToEscalation: number | null;
  pendingRefunds: number;
  measuredAiReplies: number;
  averageReplySeconds: number | null;
  averageTokensPerReply: number | null;
  sentiments: CountItem[];
  topics: CountItem[];
  toolUsage: CountItem[];
  daily: { date: string; conversations: number; escalations: number }[];
}

/** Friendly labels for the AI tools, shown as chips under AI messages. */
export const TOOL_LABELS: Record<string, { en: string; ar: string; icon: IconName }> = {
  get_account_summary: { en: 'Checked your account', ar: 'تم فحص حسابك', icon: 'user' },
  get_recent_bills: { en: 'Looked up your bills', ar: 'تم الاطلاع على فواتيرك', icon: 'receipt' },
  list_available_plans: { en: 'Compared plans', ar: 'تمت مقارنة الباقات', icon: 'signal' },
  change_plan: { en: 'Checked a plan change', ar: 'تم فحص تغيير الباقة', icon: 'refresh' },
  set_roaming: { en: 'Checked a roaming change', ar: 'تم فحص تغيير التجوال', icon: 'plane' },
  request_refund: { en: 'Checked a refund request', ar: 'تم فحص طلب استرداد', icon: 'card' },
  get_my_refunds: { en: 'Checked your refunds', ar: 'تم فحص طلبات الاسترداد', icon: 'card' },
  create_support_ticket: { en: 'Opened a ticket', ar: 'تم فتح تذكرة', icon: 'ticket' },
  get_my_tickets: { en: 'Checked your tickets', ar: 'تم فحص التذاكر', icon: 'clipboard' },
  search_knowledge_base: { en: 'Searched help centre', ar: 'تم البحث في مركز المساعدة', icon: 'book' },
  escalate_to_human_agent: { en: 'Transferred to an agent', ar: 'تم التحويل لموظف', icon: 'hand' }
};
