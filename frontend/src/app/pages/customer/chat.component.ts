import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, DestroyRef, ElementRef, OnDestroy, computed, effect, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ApiService, errorMessage } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { I18nService, TranslationKey } from '../../core/i18n.service';
import { Account, Bill, ConversationStatus, MemoryNote, Message, PendingAction, TOOL_LABELS } from '../../core/models';
import { RealtimeService, hubError } from '../../core/realtime.service';
import { IconComponent, IconName } from '../../shared/icon.component';
import { ChatTimePipe } from '../../shared/chat-time.pipe';
import { MarkdownPipe } from '../../shared/markdown.pipe';

const SUGGESTIONS = {
  en: [
    'What is my bill this month?',
    'I am travelling to Saudi Arabia next week – what roaming pack do you recommend?',
    'Can I upgrade to a plan with more data?',
    'I was charged wrongly last month and want a refund',
    'My mobile data is very slow at home',
    'How do I activate eSIM?'
  ],
  ar: ['كم فاتورتي هذا الشهر؟', 'مسافر إلى السعودية الأسبوع القادم، ما هي باقة التجوال المناسبة؟', 'أريد باقة فيها بيانات أكثر', 'هناك مبلغ خاطئ في فاتورة الشهر الماضي وأريد استرداده', 'الإنترنت بطيء جداً في البيت']
};

@Component({
  selector: 'app-chat',
  imports: [FormsModule, MarkdownPipe, DatePipe, DecimalPipe, IconComponent, ChatTimePipe],
  host: { class: 'block h-full' },
  template: `
    <div class="grid h-full grid-cols-1 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <section class="flex min-h-0 flex-col bg-white lg:border-e lg:border-line">
        <header class="chat-header flex items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-6">
          <div class="flex min-w-0 items-center gap-3">
            <span class="grid size-10 shrink-0 place-items-center rounded-full bg-sea-50 text-sea-700"><app-icon [name]="status() === 'WithAgent' ? 'headphones' : 'bot'" [size]="20" /></span>
            <div class="min-w-0">
              <h1 class="truncate font-semibold">{{ i18n.t('assistant') }}</h1>
              <div class="status-line flex items-center gap-1.5 text-[13px] text-soft">
                @switch (status()) {
                  @case ('Bot') { <span class="size-2 shrink-0 rounded-full bg-green-500"></span> <span class="truncate">{{ i18n.t('online') }}</span> }
                  @case ('WaitingForAgent') { <span class="size-2 shrink-0 rounded-full bg-amber-500"></span> <span class="truncate">{{ i18n.t('agentWillJoin') }}</span> }
                  @case ('WithAgent') { <span class="size-2 shrink-0 rounded-full bg-blue-500"></span> <span class="truncate">{{ i18n.t('withAgent') }} {{ agentName() }}</span> }
                  @case ('Resolved') { <span class="size-2 shrink-0 rounded-full bg-slate-400"></span> <span class="truncate">{{ i18n.t('chatClosed') }}</span> }
                }
              </div>
            </div>
          </div>
          <div class="flex shrink-0 gap-2">
            <button class="btn btn-sm lg:hidden" (click)="panelOpen.set(true)" [attr.aria-label]="i18n.t('myAccount')"><app-icon name="user" /></button>
            @if (status() === 'Bot') {
              <button class="btn btn-sm" (click)="talkToHuman()" [disabled]="!conversationId()" [attr.aria-label]="i18n.t('talkToHuman')">
                <app-icon name="headphones" /> <span class="max-sm:hidden">{{ i18n.t('talkToHuman') }}</span>
              </button>
            }
            @if (status() !== 'Resolved') {
              <button class="btn btn-sm btn-quiet" (click)="endChat()" [disabled]="!conversationId()">{{ i18n.t('endChat') }}</button>
            } @else {
              <button class="btn btn-sm btn-primary" (click)="start()">{{ i18n.t('newChat') }}</button>
            }
          </div>
        </header>

        <div class="messages min-h-0 flex-1 overflow-y-auto" #scroller>
          <div class="mx-auto flex min-h-full max-w-3xl flex-col gap-5 px-4 py-6 sm:px-6">
            @for (m of messages(); track m.id) {
              @if (m.sender === 'System') {
                <div class="system-note mx-auto max-w-lg rounded-md bg-mist px-4 py-2 text-center text-sm text-soft">{{ m.content }}</div>
              } @else {
                <div
                  class="msg flex max-w-[88%] flex-col gap-1.5 sm:max-w-[80%]"
                  [class]="m.sender === 'Customer' ? 'mine items-end self-end' : m.sender === 'Agent' ? 'agent items-start' : 'items-start'">
                  @if (m.sender === 'Agent') {
                    <span class="flex items-center gap-1.5 text-[13px] font-medium text-blue-800"><app-icon name="headphones" [size]="15" /> {{ m.senderName ?? i18n.t('roleAgent') }}</span>
                  }
                  <div
                    class="bubble rounded-xl px-4 py-2.5 wrap-anywhere"
                    [class]="m.sender === 'Customer' ? 'rounded-ee-sm bg-maroon-700 text-white' : m.sender === 'Agent' ? 'rounded-ss-sm bg-blue-50' : 'rounded-ss-sm bg-mist'"
                    dir="auto">
                    @if (m.sender === 'Customer') {
                      <div class="text">{{ m.content }}</div>
                    } @else {
                      <div class="text md" [innerHTML]="m.content | markdown"></div>
                      @if (m.streaming) { <span class="cursor"></span> }
                    }
                  </div>
                  @if (m.toolsUsed.length || m.sources.length) {
                    <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-soft">
                      @for (t of m.toolsUsed; track t) {
                        <span class="inline-flex items-center gap-1.5 text-sea-700" [title]="t"><app-icon [name]="toolIcon(t)" [size]="15" /> {{ toolLabel(t) }}</span>
                      }
                      @if (m.sources.length) {
                        <span class="basis-full">{{ i18n.t('sources') }}: @for (s of m.sources; track s) {<bdi>{{ s }}</bdi>{{ $last ? '' : ', ' }}}</span>
                      }
                    </div>
                  }
                  <time class="text-xs text-soft">{{ m.createdAt | chatTime }}</time>
                </div>
              }
            }

            @if (thinking() && !streamingNow()) {
              <div class="msg max-w-[88%]" role="status">
                <div class="bubble thinking inline-flex items-center gap-3 rounded-xl rounded-ss-sm bg-mist px-4 py-2.5 text-soft">
                  <span class="typing inline-flex gap-1"><i></i><i></i><i></i></span>
                  {{ slow() ? i18n.t('aiSlow') : activeTool() ? toolLabel(activeTool()!) + '…' : i18n.t('aiThinking') }}
                </div>
              </div>
            }

            @if (showSuggestions()) {
              <div class="mt-auto pt-6">
                <h2 class="text-sm font-medium text-soft">{{ i18n.t('suggestions') }}</h2>
                <div class="mt-2 grid gap-2 sm:grid-cols-2">
                  @for (s of suggestions(); track s) {
                    <button class="btn h-auto justify-start px-3.5 py-2.5 text-start font-normal whitespace-normal" (click)="send(s)" [disabled]="!conversationId()">{{ s }}</button>
                  }
                </div>
              </div>
            }
          </div>
        </div>

        <div class="mx-auto w-full max-w-3xl px-4 pb-4 sm:px-6 sm:pb-6">
          @if (action(); as a) {
            @if (!thinking()) {
              <div class="confirm-card mb-3 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-lg border-2 border-maroon-700 bg-white p-4" role="group" aria-labelledby="confirm-title">
                <div class="min-w-56 flex-1">
                  <strong id="confirm-title" class="font-semibold">{{ i18n.t('confirmTitle') }}</strong>
                  <p>{{ i18n.lang() === 'ar' ? a.summaryAr : a.summaryEn }}</p>
                  <small class="text-[13px] text-soft">{{ i18n.t('confirmHint') }}</small>
                </div>
                <div class="flex gap-2">
                  <button class="btn" (click)="decide(false)" [disabled]="deciding()">{{ i18n.t('cancel') }}</button>
                  <button class="btn btn-primary" (click)="decide(true)" [disabled]="deciding()">{{ i18n.t('confirm') }}</button>
                </div>
              </div>
            }
          }

          @if (error()) {
            <p class="alert mb-3" role="alert">{{ error() }}</p>
          }

          <form class="composer flex gap-2" (ngSubmit)="send()">
            <input
              class="input min-w-0 flex-1"
              name="draft"
              dir="auto"
              [(ngModel)]="draft"
              [placeholder]="i18n.t('typeMessage')"
              [attr.aria-label]="i18n.t('typeMessage')"
              [disabled]="status() === 'Resolved' || !conversationId()"
              maxlength="2000"
              autocomplete="off" />
            <button class="btn btn-primary" type="submit" [disabled]="!draft.trim() || thinking() || status() === 'Resolved'">
              <app-icon name="send" class="rtl:-scale-x-100" /> {{ i18n.t('send') }}
            </button>
          </form>
        </div>
      </section>

      @if (panelOpen()) {
        <div class="fixed inset-0 z-20 bg-ink/40 lg:hidden" (click)="panelOpen.set(false)"></div>
      }
      <aside
        class="side-panel divide-y divide-line overflow-y-auto bg-white max-lg:fixed max-lg:inset-y-0 max-lg:end-0 max-lg:z-30 max-lg:w-[min(20rem,90vw)] lg:block"
        [class]="panelOpen() ? '' : 'hidden'"
        (keydown.escape)="panelOpen.set(false)">
        <div class="flex justify-end p-2 lg:hidden">
          <button class="btn btn-quiet px-2.5" (click)="panelOpen.set(false)" [attr.aria-label]="i18n.t('close')"><app-icon name="close" /></button>
        </div>

        @if (account(); as a) {
          <section class="account-card p-5">
            <h2 class="font-semibold">{{ i18n.t('myAccount') }}</h2>
            <p class="text-sm text-soft"><bdi>{{ a.accountNumber }}</bdi>, <span dir="ltr">{{ a.mobileNumber }}</span></p>

            <div class="mt-4 flex items-end justify-between gap-3">
              <strong class="text-2xl leading-tight font-semibold tracking-tight">{{ i18n.lang() === 'ar' ? a.plan.nameAr : a.plan.nameEn }}</strong>
              <span class="text-sm whitespace-nowrap text-soft">{{ i18n.t('qar') }} {{ a.plan.monthlyPriceQar | number: '1.0-2' }} {{ i18n.t('perMonth') }}</span>
            </div>

            <div class="mt-4 flex justify-between text-sm">
              <span class="text-soft">{{ i18n.t('dataUsed') }}</span>
              <span class="font-medium" dir="ltr">{{ a.dataUsedGb | number: '1.0-1' }}{{ a.plan.dataGb === null ? '' : ' / ' + a.plan.dataGb }} GB</span>
            </div>
            @if (a.plan.dataGb === null) {
              <p class="text-sm text-soft">{{ i18n.t('unlimitedData') }}</p>
            } @else {
              <div class="mt-1.5 h-2 overflow-hidden rounded-full bg-mist">
                <span class="block h-full rounded-full" [class]="usagePercent() >= 90 ? 'bg-amber-500' : 'bg-sea-600'" [style.width.%]="usagePercent()"></span>
              </div>
            }

            <dl class="mt-4 grid grid-cols-[1fr_auto] gap-y-1.5 text-sm">
              <dt class="text-soft">{{ i18n.t('outstanding') }}</dt>
              <dd class="text-end font-medium" [class.text-red-700]="hasOverdue()">{{ i18n.t('qar') }} {{ a.outstandingQar | number: '1.0-2' }}</dd>
              <dt class="text-soft">{{ i18n.t('roaming') }}</dt>
              <dd class="text-end font-medium">{{ a.isRoamingEnabled ? i18n.t('on') : i18n.t('off') }}</dd>
            </dl>

            <h3 class="mt-5 text-sm font-semibold">{{ i18n.t('recentBills') }}</h3>
            <ul class="mt-1 divide-y divide-line text-sm">
              @for (b of a.bills.slice(0, 4); track b.id) {
                <li class="grid grid-cols-[1fr_auto_5.5rem] items-center gap-2 py-2">
                  <span>{{ b.period | date: 'MMM yyyy' }}</span>
                  <span class="tabular-nums">{{ i18n.t('qar') }} {{ b.amountQar | number: '1.0-2' }}</span>
                  <span class="justify-self-end" [class]="'status ' + b.status.toLowerCase()">{{ i18n.t(billKey[b.status]) }}</span>
                </li>
              }
            </ul>
          </section>
        }

        <section class="p-5">
          <h2 class="font-semibold">{{ i18n.t('memoryTitle') }}</h2>
          @if (memory().length) {
            <p class="mt-1 text-sm text-soft">{{ i18n.t('memoryHint') }}</p>
            <ul class="memory mt-2 divide-y divide-line text-sm">
              @for (n of memory(); track n.id) {
                <li class="py-3">
                  <p dir="auto">{{ n.note }}</p>
                  <div class="mt-1 flex items-center justify-between">
                    <time class="text-[13px] text-soft">{{ n.date | date: 'mediumDate' }}</time>
                    <button class="btn btn-sm btn-quiet -me-3 text-maroon-700" (click)="forget(n.id)">{{ i18n.t('memoryForget') }}</button>
                  </div>
                </li>
              }
            </ul>
            <button class="btn btn-sm" (click)="forget()">{{ i18n.t('memoryForgetAll') }}</button>
          } @else {
            <p class="mt-1 text-sm text-soft">{{ i18n.t('memoryEmpty') }}</p>
          }
        </section>

        <details class="p-5">
          <summary class="font-semibold">{{ i18n.t('howItWorks') }}</summary>
          <p class="mt-2 text-sm text-soft">{{ i18n.t('howItWorksText') }}</p>
        </details>
      </aside>
    </div>
  `
})
export class ChatComponent implements OnDestroy {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly realtime = inject(RealtimeService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly i18n = inject(I18nService);

  private readonly scroller = viewChild<ElementRef<HTMLDivElement>>('scroller');

  protected readonly conversationId = signal<string | null>(null);
  protected readonly status = signal<ConversationStatus>('Bot');
  protected readonly agentName = signal<string | null>(null);
  protected readonly messages = signal<Message[]>([]);
  protected readonly account = signal<Account | null>(null);
  protected readonly thinking = signal(false);
  /** The reply is taking longer than usual, so tell the customer instead of leaving them guessing. */
  protected readonly slow = signal(false);
  protected readonly activeTool = signal<string | null>(null);
  /** The change waiting for this customer's Confirm, if any. */
  protected readonly action = signal<PendingAction | null>(null);
  protected readonly deciding = signal(false);
  protected readonly memory = signal<MemoryNote[]>([]);
  protected readonly error = signal<string | null>(null);
  /** Small screens: the account panel slides in over the chat. */
  protected readonly panelOpen = signal(false);
  protected readonly billKey: Record<Bill['status'], TranslationKey> = { Paid: 'billPaid', Unpaid: 'billUnpaid', Overdue: 'billOverdue' };
  protected draft = '';

  protected readonly streamingNow = computed(() => this.messages().some(m => m.streaming));
  protected readonly suggestions = computed(() => SUGGESTIONS[this.i18n.lang()]);
  protected readonly showSuggestions = computed(
    () => this.status() === 'Bot' && !this.thinking() && !this.messages().some(m => m.sender === 'Customer')
  );
  protected readonly hasOverdue = computed(() => this.account()?.bills.some(b => b.status === 'Overdue') ?? false);
  protected readonly usagePercent = computed(() => {
    const a = this.account();
    if (!a || !a.plan.dataGb) return 15;
    return Math.min(100, Math.round((a.dataUsedGb / a.plan.dataGb) * 100));
  });

  constructor() {
    this.subscribeToRealtime();
    this.start();
    this.loadAccount();
    this.loadMemory();

    effect(onCleanup => {
      this.slow.set(false);
      if (!this.thinking()) return;
      const timer = setTimeout(() => this.slow.set(true), 10_000);
      onCleanup(() => clearTimeout(timer));
    });

    // keep the newest message in view
    effect(() => {
      this.messages();
      this.thinking();
      queueMicrotask(() => {
        const el = this.scroller()?.nativeElement;
        if (el) el.scrollTop = el.scrollHeight;
      });
    });
  }

  ngOnDestroy(): void {
    const id = this.conversationId();
    if (id) this.realtime.leave(id).catch(() => undefined);
  }

  protected async start(): Promise<void> {
    this.error.set(null);
    try {
      const previous = this.conversationId();
      if (previous) await this.realtime.leave(previous).catch(() => undefined);

      if (previous) this.loadMemory(); // the last chat may have left a note
      const detail = await this.api.startConversation(this.i18n.lang());
      this.conversationId.set(detail.conversation.id);
      this.status.set(detail.conversation.status);
      this.agentName.set(detail.conversation.assignedAgentName);
      this.messages.set(detail.messages);
      this.action.set(await this.api.openAction(detail.conversation.id));
    } catch (err) {
      this.error.set(errorMessage(err, 'Could not start the chat.'));
      return;
    }
    try {
      const id = this.conversationId()!;
      await this.realtime.join(id);
      // Ask again after joining, so a reply that finished in between is not missed.
      const latest = await this.api.getConversation(id);
      this.messages.set(latest.messages);
      this.thinking.set(latest.aiReplying);
    } catch {
      this.error.set('Live connection unavailable – please refresh the page.');
    }
  }

  protected async send(text?: string): Promise<void> {
    const content = (text ?? this.draft).trim();
    const id = this.conversationId();
    if (!content || !id || this.thinking()) return;

    this.draft = '';
    this.error.set(null);
    this.activeTool.set(null);
    if (this.status() === 'Bot') this.thinking.set(true);

    try {
      // Resolves when the server has finished (including the full AI reply).
      await this.realtime.sendCustomerMessage(id, content);
    } catch (err) {
      this.error.set(hubError(err));
      this.auth.checkSession(); // the public demo may have deleted this account in a reset
    } finally {
      this.thinking.set(false);
      this.activeTool.set(null);
      this.loadAccount(); // the AI may have changed the plan or roaming
    }
  }

  protected async talkToHuman(): Promise<void> {
    const id = this.conversationId();
    if (!id) return;
    try {
      await this.api.requestHuman(id);
    } catch (err) {
      this.error.set(errorMessage(err));
    }
  }

  protected async endChat(): Promise<void> {
    const id = this.conversationId();
    if (!id) return;
    try {
      await this.api.closeConversation(id);
      this.status.set('Resolved');
      this.action.set(null);
    } catch (err) {
      this.error.set(errorMessage(err));
    }
  }

  protected async decide(confirmed: boolean): Promise<void> {
    const action = this.action();
    if (!action || this.deciding()) return;

    this.deciding.set(true);
    this.error.set(null);
    try {
      // Only the id is sent. The server already has the exact change saved.
      await (confirmed ? this.api.confirmAction(action.id) : this.api.cancelAction(action.id));
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.action.set(null);
      this.deciding.set(false);
      this.loadAccount();
    }
  }

  protected toolLabel(tool: string): string {
    const label = TOOL_LABELS[tool];
    return label ? label[this.i18n.lang()] : tool;
  }

  protected toolIcon(tool: string): IconName {
    return TOOL_LABELS[tool]?.icon ?? 'sparkles';
  }

  /** Deletes one note, or all of them when no id is given. */
  protected async forget(id?: string): Promise<void> {
    try {
      await (id ? this.api.forget(id) : this.api.forgetAll());
      this.memory.update(list => (id ? list.filter(n => n.id !== id) : []));
    } catch (err) {
      this.error.set(errorMessage(err));
    }
  }

  private async loadMemory(): Promise<void> {
    try {
      this.memory.set(await this.api.myMemory());
    } catch {
      /* the memory card is optional */
    }
  }

  private async loadAccount(): Promise<void> {
    try {
      this.account.set(await this.api.myAccount());
    } catch {
      /* account card is optional */
    }
  }

  private subscribeToRealtime(): void {
    const mine = (conversationId: string) => conversationId === this.conversationId();

    this.realtime.assistantDelta$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(e => {
      if (!mine(e.conversationId)) return;
      this.messages.update(list => {
        const existing = list.find(m => m.id === e.messageId);
        if (existing) {
          return list.map(m => (m.id === e.messageId ? { ...m, content: m.content + e.delta } : m));
        }
        return [
          ...list,
          {
            id: e.messageId,
            conversationId: e.conversationId,
            sender: 'Assistant',
            senderName: null,
            content: e.delta,
            toolsUsed: [],
            sources: [],
            createdAt: new Date().toISOString(),
            streaming: true
          }
        ];
      });
    });

    this.realtime.toolActivity$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(e => {
      if (mine(e.conversationId)) this.activeTool.set(e.tool);
    });

    this.realtime.actionProposed$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(a => {
      if (mine(a.conversationId)) this.action.set(a);
    });

    this.realtime.messageAdded$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(message => {
      if (!mine(message.conversationId)) return;
      this.messages.update(list =>
        list.some(m => m.id === message.id) ? list.map(m => (m.id === message.id ? message : m)) : [...list, message]
      );
      if (message.sender === 'Assistant') this.thinking.set(false);
      if (message.sender === 'Agent') this.agentName.set(message.senderName);
    });

    this.realtime.conversationUpdated$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(async e => {
      if (!mine(e.conversationId)) return;
      this.status.set(e.status);
      if (e.status === 'WithAgent') {
        const detail = await this.api.getConversation(e.conversationId);
        this.agentName.set(detail.conversation.assignedAgentName);
      }
    });
  }
}
