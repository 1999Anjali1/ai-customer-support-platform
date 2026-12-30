import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, errorMessage } from '../../core/api.service';
import { Refund, RefundStatus } from '../../core/models';

const LABELS: Record<RefundStatus, string> = { PendingReview: 'In review', Approved: 'Approved', Rejected: 'Rejected' };

/** The billing team's page: the AI collects refund requests, a person decides. */
@Component({
  selector: 'app-refunds',
  imports: [DatePipe, DecimalPipe, FormsModule],
  template: `
    <div class="page-header">
      <div>
        <h1>Refund requests</h1>
        <p class="muted">Submitted and confirmed by customers. Approved amounts become a credit on the next bill.</p>
      </div>
      <div class="segmented">
        <button [class.active]="!showAll()" (click)="showAll.set(false)">To review ({{ pending().length }})</button>
        <button [class.active]="showAll()" (click)="showAll.set(true)">All</button>
      </div>
    </div>

    @if (error()) { <p class="alert error" role="alert">{{ error() }}</p> }

    <div class="ticket-grid">
      @for (r of visible(); track r.id) {
        <article class="card ticket">
          <div class="row between">
            <code>{{ r.number }}</code>
            <span class="status" [class]="'status ' + r.status.toLowerCase()">{{ labels[r.status] }}</span>
          </div>
          <h3>{{ r.customerName }}: QAR {{ r.amountQar | number: '1.0-2' }}</h3>
          <p class="small muted">
            {{ r.billPeriod | date: 'MMMM yyyy' }} bill, total QAR {{ r.billAmountQar | number: '1.0-2' }} ·
            sent {{ r.createdAt | date: 'MMM d, HH:mm' }}
          </p>
          <p dir="auto">{{ r.reason }}</p>

          @if (r.status === 'PendingReview') {
            <label>
              Note to the customer (needed to reject)
              <textarea rows="2" maxlength="1000" [name]="'note-' + r.id" [(ngModel)]="notes[r.id]"></textarea>
            </label>
            <div class="row gap refund-actions">
              <button class="btn small" (click)="review(r, false)" [disabled]="busy() === r.id || !notes[r.id]?.trim()">Reject</button>
              <button class="btn primary small" (click)="review(r, true)" [disabled]="busy() === r.id">Approve</button>
            </div>
          } @else {
            <p class="small muted">
              {{ labels[r.status] }} by {{ r.reviewedByName ?? 'a former agent' }}, {{ r.reviewedAt | date: 'MMM d, HH:mm' }}
              @if (r.reviewNote) { <br />“{{ r.reviewNote }}” }
            </p>
          }
        </article>
      } @empty {
        <div class="card empty">{{ loading() ? 'Loading…' : showAll() ? 'No refund requests yet.' : 'Nothing to review.' }}</div>
      }
    </div>
  `
})
export class RefundsComponent {
  private readonly api = inject(ApiService);
  protected readonly labels = LABELS;
  protected readonly refunds = signal<Refund[]>([]);
  protected readonly showAll = signal(false);
  protected readonly loading = signal(true);
  protected readonly busy = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly notes: Record<string, string> = {};

  protected readonly pending = computed(() => this.refunds().filter(r => r.status === 'PendingReview'));
  protected readonly visible = computed(() => (this.showAll() ? this.refunds() : this.pending()));

  constructor() {
    this.load();
  }

  protected async review(refund: Refund, approve: boolean): Promise<void> {
    const note = this.notes[refund.id]?.trim() ?? '';
    this.busy.set(refund.id);
    this.error.set(null);
    try {
      await (approve ? this.api.approveRefund(refund.id, note) : this.api.rejectRefund(refund.id, note));
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.busy.set(null);
    }
    await this.load();
  }

  private async load(): Promise<void> {
    try {
      this.refunds.set(await this.api.allRefunds());
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }
}
