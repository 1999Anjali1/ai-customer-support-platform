import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ApiService } from '../../core/api.service';
import { I18nService, TranslationKey } from '../../core/i18n.service';
import { Refund, RefundStatus, Ticket } from '../../core/models';

@Component({
  selector: 'app-my-tickets',
  imports: [DatePipe, DecimalPipe],
  template: `
    <div class="page">
      <h1 class="page-title">{{ i18n.t('myTickets') }}</h1>
      <p class="mt-1 text-soft">{{ i18n.t('ticketsIntro') }}</p>

      <div class="panel mt-6 divide-y divide-line">
        @for (t of tickets(); track t.id) {
          <article class="ticket p-5">
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-soft">
              <code>{{ t.number }}</code>
              <span [class]="'status ' + t.status.toLowerCase()">{{ t.status }}</span>
              @if (t.createdByAi) { <span class="status ai">{{ i18n.t('openedByAi') }}</span> }
              <time class="ms-auto">{{ t.createdAt | date: 'mediumDate' }}</time>
            </div>
            <h2 class="mt-2 font-semibold" dir="auto">{{ t.subject }}</h2>
            <p class="max-w-3xl text-soft" dir="auto">{{ t.description }}</p>
          </article>
        } @empty {
          <p class="px-5 py-10 text-center text-soft">{{ i18n.t(loading() ? 'loading' : 'noTickets') }}</p>
        }
      </div>

      @if (refunds().length) {
        <h2 class="section-title mt-10 text-lg font-semibold">{{ i18n.t('myRefunds') }}</h2>
        <div class="panel mt-3 divide-y divide-line">
          @for (r of refunds(); track r.id) {
            <article class="ticket p-5">
              <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-soft">
                <code>{{ r.number }}</code>
                <span [class]="'status ' + r.status.toLowerCase()">{{ i18n.t(statusKey[r.status]) }}</span>
                <span class="ms-auto">{{ r.billPeriod | date: 'MMMM yyyy' }}</span>
              </div>
              <h3 class="mt-2 font-semibold">{{ i18n.t('qar') }} {{ r.amountQar | number: '1.0-2' }}</h3>
              <p class="max-w-3xl text-soft" dir="auto">{{ r.reason }}</p>
              @if (r.status === 'Approved') { <p class="mt-1 text-green-800">{{ i18n.t('creditNextBill') }}</p> }
              @if (r.reviewNote) { <p class="mt-1" dir="auto">{{ r.reviewNote }}</p> }
            </article>
          }
        </div>
      }
    </div>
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
