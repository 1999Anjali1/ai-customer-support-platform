import { DOCUMENT, Injectable, computed, effect, inject, signal } from '@angular/core';

export type Lang = 'en' | 'ar';

const STRINGS = {
  en: {
    menu: 'Menu',
    connOnline: 'Online',
    connOffline: 'Offline',
    connConnecting: 'Connecting…',
    heroTitle: 'Support that asks before it acts.',
    heroText: 'Ask about your bill, plan or roaming in Arabic or English. Nothing on your account changes until you press Confirm.',
    heroAsk: "I was charged QAR 50 by mistake. I'd like a refund.",
    heroAnswer: 'I found it on your November bill and prepared the request.',
    heroCard: 'Refund request, QAR 50',
    fictional: 'This demo uses a made-up mobile company, Sahab Telecom. All customers and bills are sample data.',
    signIn: 'Sign in',
    signingIn: 'Signing in…',
    createAccount: 'Create account',
    creatingAccount: 'Creating account…',
    newHere: 'New here?',
    haveAccount: 'Already have an account?',
    email: 'Email',
    password: 'Password',
    fullName: 'Full name',
    showPassword: 'Show password',
    hidePassword: 'Hide password',
    passwordHint: 'At least 8 characters.',
    choosePlan: 'Choose your plan',
    unlimitedData: 'Unlimited data',
    gbData: 'GB data',
    with5g: ', 5G',
    qar: 'QAR',
    signupNote: 'You get a new line and your first bill, so the assistant has something to look up.',
    signupPublic: 'This is a public demo. Use a made-up name and email, and a password you use nowhere else. New accounts are deleted at every reset.',
    demoTitle: 'Or look around with a demo account',
    demoHint: 'One click, no password needed.',
    roleCustomer: 'Customer',
    roleAgent: 'Agent',
    roleAdmin: 'Admin',
    demoRahul: 'Smart 50 plan, has an overdue bill',
    demoFatima: 'Smart 100 plan, prefers Arabic',
    demoSara: 'Takes over chats and reviews refunds',
    demoOmar: 'Manages help articles and analytics',
    billPaid: 'Paid',
    billUnpaid: 'Unpaid',
    billOverdue: 'Overdue',
    perMonth: 'per month',
    close: 'Close',
    loading: 'Loading…',
    openedByAi: 'Opened by AI',
    ticketsIntro: 'Problems the support team is working on, and your refund requests.',
    appTagline: 'AI customer support for Sahab Telecom',
    chat: 'Support chat',
    myTickets: 'My tickets',
    agentConsole: 'Agent console',
    tickets: 'Tickets',
    refunds: 'Refunds',
    myRefunds: 'My refund requests',
    demoBanner: "Public demo: the demo accounts are shared, so others may see what you type. Please don't enter real personal details. All data is deleted regularly.",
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
    noTickets: 'No tickets yet. If the assistant can\'t solve something in the chat, it opens a ticket here.',
    assistant: 'SmartSupport AI',
    you: 'You',
    system: 'System',
    online: 'Online · replies instantly',
    howItWorks: 'How this demo works',
    howItWorksText:
      'The AI calls secure C# tools to read your account, prepare plan changes, refunds and tickets – business rules (like “no plan change with an overdue bill”) are enforced in code. Policy answers come from the help centre via hybrid RAG search.'
  },
  ar: {
    menu: 'القائمة',
    connOnline: 'متصل',
    connOffline: 'غير متصل',
    connConnecting: 'جارٍ الاتصال…',
    heroTitle: 'دعم يسألك قبل أن ينفّذ.',
    heroText: 'اسأل عن فاتورتك أو باقتك أو التجوال بالعربية أو الإنجليزية. لن يتغير أي شيء في حسابك حتى تضغط على تأكيد.',
    heroAsk: 'تم خصم 50 ريالاً بالخطأ وأريد استرداد المبلغ.',
    heroAnswer: 'وجدت المبلغ في فاتورة نوفمبر وجهّزت الطلب.',
    heroCard: 'طلب استرداد 50 ريالاً',
    fictional: 'يستخدم هذا العرض شركة اتصالات خيالية اسمها سحاب تيليكوم. جميع العملاء والفواتير بيانات تجريبية.',
    signIn: 'تسجيل الدخول',
    signingIn: 'جارٍ تسجيل الدخول…',
    createAccount: 'إنشاء حساب',
    creatingAccount: 'جارٍ إنشاء الحساب…',
    newHere: 'عميل جديد؟',
    haveAccount: 'لديك حساب بالفعل؟',
    email: 'البريد الإلكتروني',
    password: 'كلمة المرور',
    fullName: 'الاسم الكامل',
    showPassword: 'إظهار كلمة المرور',
    hidePassword: 'إخفاء كلمة المرور',
    passwordHint: '8 أحرف على الأقل.',
    choosePlan: 'اختر باقتك',
    unlimitedData: 'بيانات غير محدودة',
    gbData: 'جيجابايت',
    with5g: '، 5G',
    qar: 'ر.ق',
    signupNote: 'ستحصل على خط جديد وأول فاتورة، ليتمكن المساعد من الاطلاع عليها.',
    signupPublic: 'هذا عرض عام. استخدم اسماً وبريداً غير حقيقيين وكلمة مرور لا تستخدمها في أي مكان آخر. تُحذف الحسابات الجديدة عند كل إعادة ضبط.',
    demoTitle: 'أو جرّب أحد الحسابات التجريبية',
    demoHint: 'بنقرة واحدة، دون كلمة مرور.',
    roleCustomer: 'عميل',
    roleAgent: 'موظف دعم',
    roleAdmin: 'مدير',
    demoRahul: 'باقة سمارت 50، لديه فاتورة متأخرة',
    demoFatima: 'باقة سمارت 100، تفضّل العربية',
    demoSara: 'تتولى المحادثات وتراجع طلبات الاسترداد',
    demoOmar: 'يدير مقالات المساعدة والتحليلات',
    billPaid: 'مدفوعة',
    billUnpaid: 'غير مدفوعة',
    billOverdue: 'متأخرة',
    perMonth: 'شهرياً',
    close: 'إغلاق',
    loading: 'جارٍ التحميل…',
    openedByAi: 'فتحها المساعد',
    ticketsIntro: 'المشكلات التي يعمل عليها فريق الدعم وطلبات الاسترداد الخاصة بك.',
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
    noTickets: 'لا توجد تذاكر حتى الآن. إذا لم يتمكن المساعد من حل المشكلة في المحادثة، فسيفتح تذكرة هنا.',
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
