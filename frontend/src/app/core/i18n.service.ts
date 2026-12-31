import { DOCUMENT, Injectable, computed, effect, inject, signal } from '@angular/core';

export type Lang = 'en' | 'ar';

const STRINGS = {
  en: {
    appTagline: 'AI customer support for Sahab Telecom',
    chat: 'Support chat',
    myTickets: 'My tickets',
    agentConsole: 'Agent console',
    tickets: 'Tickets',
    refunds: 'Refunds',
    myRefunds: 'My refund requests',
    demoBanner: "Public demo: visitors share these accounts, so others may see what you type. Please don't enter real personal details. Everything is reset regularly.",
    connect: 'Connect AI apps',
    connectIntro: 'Let another AI app, such as Claude Desktop, answer questions about your account.',
    connectCan: 'It can read: your plan, usage, bills, tickets, refund requests and the help centre.',
    connectCannot: 'It can never: change your plan, turn on roaming, ask for a refund, read your chats or see your full phone number.',
    connectCreate: 'Create a read-only key',
    connectWarning: 'Treat this key like a password. Anyone who has it can read your account until it expires. It is shown only once.',
    connectExpires: 'Works until',
    connectSetup: 'Settings for Claude Desktop (Settings → Developer → Edit Config). Your computer needs Node.js.',
    copy: 'Copy',
    copied: 'Copied',
    memoryTitle: 'What the AI remembers',
    memoryHint: 'From your earlier chats. Only you and the AI use these notes, and you can delete them.',
    memoryEmpty: 'Nothing yet. After a chat ends, a short note can appear here.',
    memoryForget: 'Forget this',
    memoryForgetAll: 'Forget everything',
    confirmTitle: 'Please confirm',
    confirmHint: 'Nothing changes until you press Confirm.',
    confirm: 'Confirm',
    cancel: 'Cancel',
    refundPendingReview: 'In review',
    refundApproved: 'Approved',
    refundRejected: 'Not approved',
    creditNextBill: 'Credit on your next bill',
    knowledge: 'Knowledge base',
    analytics: 'Analytics',
    logout: 'Sign out',
    typeMessage: 'Type your message…',
    send: 'Send',
    talkToHuman: 'Talk to a human',
    endChat: 'End chat',
    newChat: 'Start new chat',
    aiThinking: 'SmartSupport is thinking…',
    aiSlow: 'Still working on it. The AI is busy, thank you for waiting…',
    agentWillJoin: 'Waiting for an agent to join…',
    withAgent: 'You are chatting with',
    chatClosed: 'This chat is closed.',
    sources: 'Sources',
    myAccount: 'My account',
    plan: 'Plan',
    dataUsed: 'Data used',
    unlimited: 'Unlimited',
    outstanding: 'Outstanding',
    roaming: 'Roaming',
    on: 'On',
    off: 'Off',
    recentBills: 'Recent bills',
    suggestions: 'Try asking',
    noTickets: 'You have no tickets yet.',
    assistant: 'SmartSupport AI',
    you: 'You',
    system: 'System',
    online: 'Online · replies instantly',
    howItWorks: 'How this demo works',
    howItWorksText:
      'The AI calls secure C# tools to read your account, prepare plan changes, refunds and tickets – business rules (like “no plan change with an overdue bill”) are enforced in code. Policy answers come from the help centre via hybrid RAG search.'
  },
  ar: {
    appTagline: 'خدمة عملاء ذكية لسحاب تيليكوم',
    chat: 'محادثة الدعم',
    myTickets: 'تذاكري',
    agentConsole: 'لوحة الموظف',
    tickets: 'التذاكر',
    refunds: 'طلبات الاسترداد',
    myRefunds: 'طلبات الاسترداد الخاصة بي',
    demoBanner: 'عرض عام: يستخدم الزوار الحسابات نفسها، وقد يرى الآخرون ما تكتبه. يرجى عدم إدخال بيانات شخصية حقيقية. تتم إعادة ضبط كل شيء بانتظام.',
    connect: 'ربط تطبيقات الذكاء الاصطناعي',
    connectIntro: 'اسمح لتطبيق ذكاء اصطناعي آخر، مثل Claude Desktop، بالإجابة عن أسئلة حول حسابك.',
    connectCan: 'يمكنه قراءة: باقتك واستهلاكك وفواتيرك وتذاكرك وطلبات الاسترداد ومركز المساعدة.',
    connectCannot: 'لا يمكنه أبداً: تغيير باقتك أو تفعيل التجوال أو طلب استرداد أو قراءة محادثاتك أو رؤية رقم هاتفك كاملاً.',
    connectCreate: 'إنشاء مفتاح للقراءة فقط',
    connectWarning: 'تعامل مع هذا المفتاح ككلمة مرور. من يملكه يستطيع قراءة حسابك حتى انتهاء صلاحيته. يظهر مرة واحدة فقط.',
    connectExpires: 'صالح حتى',
    connectSetup: 'إعدادات Claude Desktop (Settings → Developer → Edit Config). يحتاج جهازك إلى Node.js.',
    copy: 'نسخ',
    copied: 'تم النسخ',
    memoryTitle: 'ما يتذكره المساعد',
    memoryHint: 'من محادثاتك السابقة. تُستخدم هذه الملاحظات لك وللمساعد فقط، ويمكنك حذفها.',
    memoryEmpty: 'لا شيء بعد. قد تظهر هنا ملاحظة قصيرة بعد انتهاء المحادثة.',
    memoryForget: 'انسَ هذا',
    memoryForgetAll: 'انسَ كل شيء',
    confirmTitle: 'يرجى التأكيد',
    confirmHint: 'لن يتغير أي شيء حتى تضغط على تأكيد.',
    confirm: 'تأكيد',
    cancel: 'إلغاء',
    refundPendingReview: 'قيد المراجعة',
    refundApproved: 'تمت الموافقة',
    refundRejected: 'لم تتم الموافقة',
    creditNextBill: 'رصيد في فاتورتك القادمة',
    knowledge: 'قاعدة المعرفة',
    analytics: 'التحليلات',
    logout: 'تسجيل الخروج',
    typeMessage: 'اكتب رسالتك…',
    send: 'إرسال',
    talkToHuman: 'التحدث مع موظف',
    endChat: 'إنهاء المحادثة',
    newChat: 'بدء محادثة جديدة',
    aiThinking: 'المساعد الذكي يفكر…',
    aiSlow: 'ما زلنا نعمل على طلبك. الخدمة مشغولة، شكراً لانتظارك…',
    agentWillJoin: 'بانتظار انضمام أحد الموظفين…',
    withAgent: 'أنت تتحدث مع',
    chatClosed: 'تم إغلاق هذه المحادثة.',
    sources: 'المصادر',
    myAccount: 'حسابي',
    plan: 'الباقة',
    dataUsed: 'البيانات المستخدمة',
    unlimited: 'غير محدود',
    outstanding: 'المبلغ المستحق',
    roaming: 'التجوال',
    on: 'مفعّل',
    off: 'غير مفعّل',
    recentBills: 'آخر الفواتير',
    suggestions: 'جرّب أن تسأل',
    noTickets: 'لا توجد تذاكر حتى الآن.',
    assistant: 'المساعد الذكي',
    you: 'أنت',
    system: 'النظام',
    online: 'متصل · يرد فوراً',
    howItWorks: 'كيف يعمل هذا العرض',
    howItWorksText:
      'يستخدم المساعد الذكي أدوات آمنة لقراءة حسابك وتجهيز تغيير الباقة وطلبات الاسترداد والتذاكر، وقواعد العمل (مثل منع تغيير الباقة مع وجود فاتورة متأخرة) مطبّقة في الكود. وتأتي الإجابات عن السياسات من مركز المساعدة عبر البحث الذكي (RAG).'
  }
} as const;

export type TranslationKey = keyof (typeof STRINGS)['en'];

/**
 * Tiny signal-based i18n: switches UI text and page direction (RTL for Arabic).
 * Kept deliberately simple – no extra library needed for two languages.
 */
@Injectable({ providedIn: 'root' })
export class I18nService {
  private readonly document = inject(DOCUMENT);
  readonly lang = signal<Lang>(this.load());
  readonly dir = computed(() => (this.lang() === 'ar' ? 'rtl' : 'ltr'));

  constructor() {
    effect(() => {
      const lang = this.lang();
      this.document.documentElement.lang = lang;
      this.document.documentElement.dir = this.dir();
      try {
        localStorage.setItem('ss.lang', lang);
      } catch {
        /* storage unavailable */
      }
    });
  }

  t(key: TranslationKey): string {
    return STRINGS[this.lang()][key];
  }

  toggle(): void {
    this.lang.update(l => (l === 'en' ? 'ar' : 'en'));
  }

  set(lang: Lang): void {
    this.lang.set(lang);
  }

  private load(): Lang {
    try {
      return localStorage.getItem('ss.lang') === 'ar' ? 'ar' : 'en';
    } catch {
      return 'en';
    }
  }
}
