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
    <div class="page">
      <div class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 class="page-title">Refund requests</h1>
          <p class="mt-1 text-soft">Customers confirmed these in the chat. An approved amount becomes a credit on the next bill.</p>
        </div>
        <div class="segmented">
          <button [class.active]="!showAll()" [attr.aria-pressed]="!showAll()" (click)="showAll.set(false)">To review ({{ pending().length }})</button>
          <button [class.active]="showAll()" [attr.aria-pressed]="showAll()" (click)="showAll.set(true)">All</button>
        </div>
      </div>

      @if (error()) { <p class="alert mt-4" role="alert">{{ error() }}</p> }

      <div class="panel mt-6 divide-y divide-line">
        @for (r of visible(); track r.id) {
          <article class="ticket grid gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <div>
              <div class="flex flex-wrap items-center gap-3 text-sm text-soft">
                <code>{{ r.number }}</code>
                <span [class]="'status ' + r.status.toLowerCase()">{{ labels[r.status] }}</span>
                <time>{{ r.createdAt | date: 'MMM d, HH:mm' }}</time>
              </div>
              <h2 class="mt-2 text-lg font-semibold">QAR {{ r.amountQar | number: '1.0-2' }} for {{ r.customerName }}</h2>
              <p class="text-sm text-soft">{{ r.billPeriod | date: 'MMMM yyyy' }} bill, total QAR {{ r.billAmountQar | number: '1.0-2' }}</p>
              <p class="mt-2 max-w-2xl" dir="auto">{{ r.reason }}</p>
            </div>

            @if (r.status === 'PendingReview') {
              <div>
                <label class="field">
                  Note to the customer (needed to reject)
                  <textarea class="input" rows="2" maxlength="1000" [name]="'note-' + r.id" [(ngModel)]="notes[r.id]"></textarea>
                </label>
                <div class="mt-3 flex justify-end gap-2">
                  <button class="btn" (click)="review(r, false)" [disabled]="busy() === r.id || !notes[r.id]?.trim()">Reject</button>
                  <button class="btn btn-primary" (click)="review(r, true)" [disabled]="busy() === r.id">Approve</button>
                </div>
              </div>
            } @else {
              <p class="text-sm text-soft">
                {{ labels[r.status] }} by {{ r.reviewedByName ?? 'a former agent' }}, {{ r.reviewedAt | date: 'MMM d, HH:mm' }}
                @if (r.reviewNote) { <span class="mt-1 block text-ink" dir="auto">“{{ r.reviewNote }}”</span> }
              </p>
            }
          </article>
        } @empty {
          <p class="px-5 py-10 text-center text-soft">{{ loading() ? 'Loading…' : showAll() ? 'No refund requests yet.' : 'Nothing to review. New requests appear here after a customer confirms them.' }}</p>
        }
      </div>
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
