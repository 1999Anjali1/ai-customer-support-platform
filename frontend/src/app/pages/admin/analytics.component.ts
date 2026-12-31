import { DecimalPipe } from '@angular/common';
import { AfterViewInit, Component, ElementRef, OnDestroy, inject, signal, viewChild } from '@angular/core';
import { Chart, registerables } from 'chart.js';
import { ApiService, errorMessage } from '../../core/api.service';
import { AnalyticsOverview, TOOL_LABELS } from '../../core/models';

Chart.register(...registerables);

const COLORS = {
  maroon: '#8a1538',
  sea: '#0f7c82',
  slate: '#a9b6c0',
  green: '#3f9b63',
  red: '#c8414b'
};
Chart.defaults.font.family = "'IBM Plex Sans', 'IBM Plex Sans Arabic', sans-serif";
Chart.defaults.color = '#546371';

@Component({
  selector: 'app-analytics',
  imports: [DecimalPipe],
  template: `
    <div class="page">
      <div class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 class="page-title">Support analytics</h1>
          <p class="mt-1 text-soft">How much the AI solves on its own, and how customers feel.</p>
        </div>
        <div class="segmented">
          @for (d of [7, 14, 30]; track d) {
            <button [class.active]="days() === d" [attr.aria-pressed]="days() === d" (click)="load(d)">{{ d }} days</button>
          }
        </div>
      </div>

      @if (error()) { <p class="alert mt-4" role="alert">{{ error() }}</p> }

      @if (data(); as d) {
        <div class="mt-6 grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div class="kpi highlight flex flex-col justify-between gap-6 bg-sea-700 p-6 text-white sm:max-lg:col-span-2 lg:row-span-2">
            <h2>Solved by the AI without a person</h2>
            <div>
              <strong class="text-6xl font-semibold tracking-tight">{{ d.aiResolutionRate | number: '1.0-1' }}%</strong>
              <p class="mt-2 text-sea-100">{{ d.resolvedByAi }} finished chats, {{ d.totalConversations }} chats in total</p>
            </div>
          </div>
          <div class="kpi bg-white p-5">
            <h2 class="text-sm text-soft">Passed to an agent</h2>
            <strong class="mt-1 block text-2xl font-semibold tabular-nums">{{ d.escalated }}</strong>
            <span class="text-[13px] text-soft">{{ d.averageMinutesToEscalation === null ? '' : 'after ' + (d.averageMinutesToEscalation | number: '1.0-1') + ' min on average' }}</span>
          </div>
          <div class="kpi bg-white p-5">
            <h2 class="text-sm text-soft">Waiting now</h2>
            <strong class="mt-1 block text-2xl font-semibold tabular-nums">{{ d.waitingInQueue }}</strong>
            <span class="text-[13px] text-soft">in the agent queue</span>
          </div>
          <div class="kpi bg-white p-5">
            <h2 class="text-sm text-soft">Refunds to review</h2>
            <strong class="mt-1 block text-2xl font-semibold tabular-nums">{{ d.pendingRefunds }}</strong>
            <span class="text-[13px] text-soft">confirmed by customers</span>
          </div>
          <div class="kpi bg-white p-5">
            <h2 class="text-sm text-soft">Open tickets</h2>
            <strong class="mt-1 block text-2xl font-semibold tabular-nums">{{ d.openTickets }}</strong>
            <span class="text-[13px] text-soft">{{ d.ticketsCreatedByAi }} opened by the AI</span>
          </div>
          <div class="kpi bg-white p-5">
            <h2 class="text-sm text-soft">AI reply time</h2>
            <strong class="mt-1 block text-2xl font-semibold tabular-nums">{{ d.averageReplySeconds === null ? 'No data' : (d.averageReplySeconds | number: '1.1-1') + ' s' }}</strong>
            <span class="text-[13px] text-soft">average of {{ d.measuredAiReplies }} replies</span>
          </div>
          <div class="kpi bg-white p-5">
            <h2 class="text-sm text-soft">Tokens per reply</h2>
            <strong class="mt-1 block text-2xl font-semibold tabular-nums">{{ d.averageTokensPerReply === null ? 'No data' : (d.averageTokensPerReply | number: '1.0-0') }}</strong>
            <span class="text-[13px] text-soft">input and output, average</span>
          </div>
        </div>
      }

      <div class="mt-6 grid gap-px overflow-hidden rounded-lg border border-line bg-line lg:grid-cols-3">
        <section class="min-w-0 bg-white p-5 lg:col-span-2">
          <h2 class="font-semibold">Conversations per day</h2>
          <div class="relative mt-4 h-64"><canvas #daily role="img" aria-label="Conversations per day"></canvas></div>
        </section>
        <section class="min-w-0 bg-white p-5 ">
          <h2 class="font-semibold">Customer mood</h2>
          <div class="relative mt-4 h-64"><canvas #sentiment role="img" aria-label="Customer mood"></canvas></div>
        </section>
        <section class="min-w-0 bg-white p-5 ">
          <h2 class="font-semibold">Top topics</h2>
          <div class="relative mt-4 h-64"><canvas #topics role="img" aria-label="Top topics"></canvas></div>
        </section>
        <section class="min-w-0 bg-white p-5 lg:col-span-2">
          <h2 class="font-semibold">What the AI looked up</h2>
          <div class="relative mt-4 h-64"><canvas #tools role="img" aria-label="What the AI looked up"></canvas></div>
        </section>
      </div>
    </div>
  `
})
export class AnalyticsComponent implements AfterViewInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly dailyCanvas = viewChild.required<ElementRef<HTMLCanvasElement>>('daily');
  private readonly sentimentCanvas = viewChild.required<ElementRef<HTMLCanvasElement>>('sentiment');
  private readonly topicsCanvas = viewChild.required<ElementRef<HTMLCanvasElement>>('topics');
  private readonly toolsCanvas = viewChild.required<ElementRef<HTMLCanvasElement>>('tools');
  private charts: Chart[] = [];

  protected readonly data = signal<AnalyticsOverview | null>(null);
  protected readonly days = signal(30);
  protected readonly error = signal<string | null>(null);

  ngAfterViewInit(): void {
    this.load(30);
  }

  ngOnDestroy(): void {
    this.charts.forEach(c => c.destroy());
  }

  protected async load(days: number): Promise<void> {
    this.days.set(days);
    try {
      const data = await this.api.analytics(days);
      this.data.set(data);
      this.render(data);
    } catch (err) {
      this.error.set(errorMessage(err));
    }
  }

  private render(d: AnalyticsOverview): void {
    this.charts.forEach(c => c.destroy());
    const grid = { color: 'rgba(100,116,139,.15)' };

    this.charts = [
      new Chart(this.dailyCanvas().nativeElement, {
        type: 'line',
        data: {
          labels: d.daily.map(x => new Date(x.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })),
          datasets: [
            { label: 'Conversations', data: d.daily.map(x => x.conversations), borderColor: COLORS.sea, backgroundColor: 'rgba(15,124,130,.1)', fill: true, tension: 0.35 },
            { label: 'Escalations', data: d.daily.map(x => x.escalations), borderColor: COLORS.maroon, backgroundColor: COLORS.maroon, tension: 0.35 }
          ]
        },
        options: { maintainAspectRatio: false, scales: { y: { beginAtZero: true, ticks: { precision: 0 }, grid }, x: { grid: { display: false } } } }
      }),
      new Chart(this.sentimentCanvas().nativeElement, {
        type: 'doughnut',
        data: {
          labels: d.sentiments.map(s => s.label),
          datasets: [{ data: d.sentiments.map(s => s.count), backgroundColor: [COLORS.green, COLORS.slate, COLORS.red], borderWidth: 0 }]
        },
        options: { maintainAspectRatio: false, cutout: '65%', plugins: { legend: { position: 'bottom' } } }
      }),
      new Chart(this.topicsCanvas().nativeElement, {
        type: 'bar',
        data: {
          labels: d.topics.map(t => t.label),
          datasets: [{ label: 'Conversations', data: d.topics.map(t => t.count), backgroundColor: COLORS.maroon, borderRadius: 3, maxBarThickness: 26 }]
        },
        options: { maintainAspectRatio: false, indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true, ticks: { precision: 0 }, grid } } }
      }),
      new Chart(this.toolsCanvas().nativeElement, {
        type: 'bar',
        data: {
          labels: d.toolUsage.map(t => TOOL_LABELS[t.label]?.en ?? t.label),
          datasets: [{ label: 'Calls', data: d.toolUsage.map(t => t.count), backgroundColor: COLORS.sea, borderRadius: 3, maxBarThickness: 26 }]
        },
        options: { maintainAspectRatio: false, indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true, ticks: { precision: 0 }, grid } } }
      })
    ];
  }
}
