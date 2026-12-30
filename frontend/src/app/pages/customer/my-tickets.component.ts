import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ApiService } from '../../core/api.service';
import { I18nService, TranslationKey } from '../../core/i18n.service';
import { Refund, RefundStatus, Ticket } from '../../core/models';

@Component({
  selector: 'app-my-tickets',
  imports: [DatePipe, DecimalPipe],
  template: `
    <div class="page-header">
      <h1>{{ i18n.t('myTickets') }}</h1>
    </div>

    @if (loading()) {
      <p class="muted">Loading…</p>
    } @else if (tickets().length === 0) {
      <div class="card empty">{{ i18n.t('noTickets') }}</div>
    } @else {
      <div class="ticket-grid">
        @for (t of tickets(); track t.id) {
          <article class="card ticket">
            <div class="row between">
              <code>{{ t.number }}</code>
              <span class="status" [class]="'status ' + t.status.toLowerCase()">{{ t.status }}</span>
            </div>
            <h3 dir="auto">{{ t.subject }}</h3>
            <p class="small muted" dir="auto">{{ t.description }}</p>
            <div class="row gap small">
              <span class="badge">{{ t.category }}</span>
              <span class="badge" [class]="'badge prio-' + t.priority.toLowerCase()">{{ t.priority }}</span>
              @if (t.createdByAi) { <span class="badge ai">🤖 opened by AI</span> }
              <span class="muted push-end">{{ t.createdAt | date: 'mediumDate' }}</span>
            </div>
          </article>
        }
      </div>
    }

    @if (refunds().length) {
      <h2 class="section-title">{{ i18n.t('myRefunds') }}</h2>
      <div class="ticket-grid">
        @for (r of refunds(); track r.id) {
          <article class="card ticket">
            <div class="row between">
              <code>{{ r.number }}</code>
              <span class="status" [class]="'status ' + r.status.toLowerCase()">{{ i18n.t(statusKey[r.status]) }}</span>
            </div>
            <h3>QAR {{ r.amountQar | number: '1.0-2' }} · {{ r.billPeriod | date: 'MMMM yyyy' }}</h3>
            <p class="small muted" dir="auto">{{ r.reason }}</p>
            @if (r.status === 'Approved') { <p class="small">{{ i18n.t('creditNextBill') }}</p> }
            @if (r.reviewNote) { <p class="small" dir="auto">{{ r.reviewNote }}</p> }
          </article>
        }
      </div>
    }
  `
})
export class MyTicketsComponent {
  private readonly api = inject(ApiService);
  protected readonly i18n = inject(I18nService);
  protected readonly tickets = signal<Ticket[]>([]);
  protected readonly refunds = signal<Refund[]>([]);
  protected readonly statusKey: Record<RefundStatus, TranslationKey> = {
    PendingReview: 'refundPendingReview',
    Approved: 'refundApproved',
    Rejected: 'refundRejected'
  };
  protected readonly loading = signal(true);

  constructor() {
    this.api
      .myTickets()
      .then(t => this.tickets.set(t))
      .finally(() => this.loading.set(false));
    this.api.myRefunds().then(r => this.refunds.set(r)).catch(() => undefined);
  }
}
