import { Component, DestroyRef, ElementRef, OnDestroy, computed, effect, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { debounceTime } from 'rxjs';
import { ApiService, errorMessage } from '../../core/api.service';
import { ConversationDetail, ConversationSummary, TOOL_LABELS } from '../../core/models';
import { RealtimeService, hubError } from '../../core/realtime.service';
import { IconComponent, IconName } from '../../shared/icon.component';
import { ChatTimePipe } from '../../shared/chat-time.pipe';
import { MarkdownPipe } from '../../shared/markdown.pipe';

/**
 * Human agent workspace:
 *  left   – live queue of escalated chats (updates instantly via SignalR)
 *  centre – the conversation, including what the AI already said and which tools it used
 *  right  – AI copilot: handover summary + suggested reply
 */
@Component({
  selector: 'app-agent-console',
  imports: [FormsModule, MarkdownPipe, IconComponent, ChatTimePipe],
  host: { class: 'block h-full' },
  template: `
    <div class="console grid grid-cols-1 lg:h-full lg:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[18rem_minmax(0,1fr)_20rem]">
      <aside class="queue min-h-0 overflow-y-auto border-line bg-white max-lg:max-h-72 max-lg:border-b lg:border-e">
        <div class="sticky top-0 flex items-center justify-between border-b border-line bg-white px-4 py-4">
          <h1 class="font-semibold">Queue</h1>
          <span class="status" [class.waitingforagent]="waitingCount() > 0">{{ waitingCount() }} waiting</span>
        </div>
        @if (queue().length === 0) {
          <p class="p-4 text-sm text-soft">No chats are waiting. When a customer presses “Talk to a human”, the chat appears here at once.</p>
        }
        @for (c of queue(); track c.id) {
          <button
            class="queue-item block w-full border-b border-line px-4 py-3 text-start hover:bg-mist aria-pressed:bg-maroon-50"
            [attr.aria-pressed]="c.id === selectedId()"
            (click)="open(c.id)">
            <span class="flex items-center justify-between gap-2">
              <strong class="truncate font-medium">{{ c.customerName }}</strong>
              <span [class]="'status ' + c.status.toLowerCase()">{{ statusLabel(c.status) }}</span>
            </span>
            <span class="mt-1 block text-sm" dir="auto">{{ c.escalationReason }}</span>
            <span class="block truncate text-sm text-soft" dir="auto">{{ c.lastMessage }}</span>
            <small class="mt-1 flex justify-between text-[13px] text-soft"><span>{{ c.language === 'ar' ? 'Arabic' : 'English' }}</span> <time>{{ c.escalatedAt | chatTime }}</time></small>
          </button>
        }
      </aside>

      <section class="flex min-h-0 flex-col bg-white max-lg:h-[75vh] xl:border-e xl:border-line">
        @if (detail(); as d) {
          <header class="chat-header flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-6">
            <div>
              <h2 class="font-semibold">{{ d.conversation.customerName }}</h2>
              <div class="status-line flex flex-wrap items-center gap-x-3 text-[13px] text-soft">
                <span dir="ltr">{{ d.conversation.customerMobile }}</span>
                <span [class]="'status ' + d.conversation.status.toLowerCase()">{{ statusLabel(d.conversation.status) }}</span>
                @if (d.conversation.assignedAgentName) { <span>{{ d.conversation.assignedAgentName }}</span> }
              </div>
            </div>
            <div class="flex gap-2">
              @if (d.conversation.status === 'WaitingForAgent') {
                <button class="btn btn-sm btn-primary" (click)="claim()">Accept chat</button>
              }
              @if (d.conversation.status !== 'Resolved') {
                <button class="btn btn-sm" (click)="resolve()"><app-icon name="check" /> Resolve</button>
              }
            </div>
          </header>

          <div class="messages flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 py-6 sm:px-6" #scroller>
            @for (m of d.messages; track m.id) {
              @if (m.sender === 'System') {
                <div class="system-note mx-auto max-w-lg rounded-md bg-mist px-4 py-2 text-center text-sm text-soft">{{ m.content }}</div>
              } @else {
                <div class="msg flex max-w-[85%] flex-col gap-1.5" [class]="m.sender === 'Agent' ? 'mine items-end self-end' : 'items-start'">
                  <span class="flex items-center gap-1.5 text-[13px] font-medium" [class]="m.sender === 'Assistant' ? 'text-sea-700' : 'text-soft'">
                    @if (m.sender === 'Assistant') { <app-icon name="bot" [size]="15" /> }
                    {{ m.sender === 'Customer' ? d.conversation.customerName : m.sender === 'Assistant' ? 'AI assistant' : (m.senderName ?? 'Agent') }}
                  </span>
                  <div
                    class="bubble rounded-xl px-4 py-2.5 wrap-anywhere"
                    [class]="m.sender === 'Agent' ? 'rounded-ee-sm bg-maroon-700 text-white' : m.sender === 'Assistant' ? 'rounded-ss-sm bg-sea-50' : 'rounded-ss-sm bg-mist'"
                    dir="auto">
                    <div class="text md" [innerHTML]="m.content | markdown"></div>
                  </div>
                  @if (m.toolsUsed.length) {
                    <div class="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-sea-700">
                      @for (t of m.toolsUsed; track t) { <span class="inline-flex items-center gap-1.5"><app-icon [name]="toolIcon(t)" [size]="15" /> {{ toolLabel(t) }}</span> }
                    </div>
                  }
                  <time class="text-xs text-soft">{{ m.createdAt | chatTime }}</time>
                </div>
              }
            }
          </div>

          <div class="border-t border-line p-4 sm:px-6">
            @if (error()) { <p class="alert mb-3" role="alert">{{ error() }}</p> }
            <form class="composer flex items-end gap-2" (ngSubmit)="send()">
              <textarea
                class="input min-w-0 flex-1 resize-y"
                name="reply"
                rows="2"
                dir="auto"
                [(ngModel)]="reply"
                placeholder="Write a reply… (Ctrl+Enter to send)"
                aria-label="Reply"
                (keydown.control.enter)="send()"
                [disabled]="d.conversation.status === 'Resolved'"></textarea>
              <button class="btn btn-primary" type="submit" [disabled]="!reply.trim() || d.conversation.status === 'Resolved'"><app-icon name="send" /> Send</button>
            </form>
          </div>
        } @else {
          <div class="grid flex-1 place-content-center justify-items-center gap-3 p-8 text-center text-soft">
            <app-icon name="headphones" [size]="32" />
            <p>Choose a chat from the queue to read it and reply.</p>
          </div>
        }
      </section>

      <aside class="copilot min-h-0 divide-y divide-line overflow-y-auto border-line bg-white max-xl:border-t lg:max-xl:col-span-2 lg:max-xl:max-h-64">
        <section class="p-5">
          <div class="flex items-center justify-between gap-2">
            <h2 class="font-semibold">Summary</h2>
            <button class="btn btn-sm text-sea-700" (click)="summarize()" [disabled]="!selectedId() || busy() === 'summary'">
              <app-icon name="sparkles" [size]="16" /> {{ busy() === 'summary' ? 'Writing…' : summary() ? 'Refresh' : 'Generate' }}
            </button>
          </div>
          @if (summary()) {
            <div class="md mt-3 text-sm" dir="auto" [innerHTML]="summary() | markdown"></div>
          } @else {
            <p class="mt-2 text-sm text-soft">A short brief: the problem, what the AI already tried and how the customer feels.</p>
          }
        </section>

        <section class="p-5">
          <div class="flex items-center justify-between gap-2">
            <h2 class="font-semibold">Suggested reply</h2>
            <button class="btn btn-sm text-sea-700" (click)="suggest()" [disabled]="!selectedId() || busy() === 'suggest'">
              <app-icon name="pen" [size]="16" /> {{ busy() === 'suggest' ? 'Writing…' : 'Suggest' }}
            </button>
          </div>
          @if (suggestion()) {
            <p class="suggestion mt-3 rounded-md bg-sea-50 p-3 text-sm" dir="auto">{{ suggestion() }}</p>
            <button class="btn btn-sm mt-3" (click)="useSuggestion()">Use this reply</button>
          } @else {
            <p class="mt-2 text-sm text-soft">Written from the chat and the help articles, in the customer's language. Check it before you send it.</p>
          }
        </section>
      </aside>
    </div>
  `
})
export class AgentConsoleComponent implements OnDestroy {
  private readonly api = inject(ApiService);
  private readonly realtime = inject(RealtimeService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly scroller = viewChild<ElementRef<HTMLDivElement>>('scroller');

  protected readonly queue = signal<ConversationSummary[]>([]);
  protected readonly selectedId = signal<string | null>(null);
  protected readonly detail = signal<ConversationDetail | null>(null);
  protected readonly summary = signal<string | null>(null);
  protected readonly suggestion = signal<string | null>(null);
  protected readonly busy = signal<'summary' | 'suggest' | null>(null);
  protected readonly error = signal<string | null>(null);
  protected reply = '';

  protected readonly waitingCount = computed(() => this.queue().filter(c => c.status === 'WaitingForAgent').length);

  constructor() {
    this.loadQueue();

    // Any status change (new escalation, claim, resolve) → refresh the queue (debounced).
    this.realtime.conversationUpdated$
      .pipe(debounceTime(300), takeUntilDestroyed(this.destroyRef))
      .subscribe(e => {
        this.loadQueue();
        if (e.conversationId === this.selectedId()) this.reload();
      });

    this.realtime.messageAdded$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(message => {
      const d = this.detail();
      if (!d || message.conversationId !== d.conversation.id) return;
      if (d.messages.some(m => m.id === message.id)) return;
      this.detail.set({ ...d, messages: [...d.messages, message] });
    });

    effect(() => {
      this.detail();
      queueMicrotask(() => {
        const el = this.scroller()?.nativeElement;
        if (el) el.scrollTop = el.scrollHeight;
      });
    });
  }

  ngOnDestroy(): void {
    const id = this.selectedId();
    if (id) this.realtime.leave(id).catch(() => undefined);
  }

  protected async open(id: string): Promise<void> {
    const previous = this.selectedId();
    if (previous === id) return;
    if (previous) await this.realtime.leave(previous).catch(() => undefined);

    this.selectedId.set(id);
    this.suggestion.set(null);
    this.error.set(null);
    await this.reload();
    await this.realtime.join(id);
  }

  protected async claim(): Promise<void> {
    await this.run(() => this.api.claim(this.selectedId()!));
  }

  protected async resolve(): Promise<void> {
    await this.run(() => this.api.resolve(this.selectedId()!));
  }

  protected async send(): Promise<void> {
    const text = this.reply.trim();
    const id = this.selectedId();
    if (!text || !id) return;
    this.reply = '';
    try {
      await this.realtime.sendAgentMessage(id, text);
    } catch (err) {
      this.reply = text;
      this.error.set(hubError(err));
    }
  }

  protected async summarize(): Promise<void> {
    this.busy.set('summary');
    try {
      this.summary.set((await this.api.summarize(this.selectedId()!)).text);
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.busy.set(null);
    }
  }

  protected async suggest(): Promise<void> {
    this.busy.set('suggest');
    try {
      this.suggestion.set((await this.api.suggestReply(this.selectedId()!)).text || null);
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.busy.set(null);
    }
  }

  protected useSuggestion(): void {
    this.reply = this.suggestion() ?? '';
  }

  protected statusLabel(status: string): string {
    return { Bot: 'AI', WaitingForAgent: 'Waiting', WithAgent: 'In progress', Resolved: 'Resolved' }[status] ?? status;
  }

  protected toolLabel(tool: string): string {
    const label = TOOL_LABELS[tool];
    return label ? label.en : tool;
  }

  protected toolIcon(tool: string): IconName {
    return TOOL_LABELS[tool]?.icon ?? 'sparkles';
  }

  private async loadQueue(): Promise<void> {
    try {
      this.queue.set(await this.api.queue());
    } catch {
      /* ignore */
    }
  }

  private async reload(): Promise<void> {
    const id = this.selectedId();
    if (!id) return;
    const detail = await this.api.getConversation(id);
    this.detail.set(detail);
    this.summary.set(detail.summary);
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.error.set(null);
    try {
      await action();
      await Promise.all([this.reload(), this.loadQueue()]);
    } catch (err) {
      this.error.set(errorMessage(err));
    }
  }
}
