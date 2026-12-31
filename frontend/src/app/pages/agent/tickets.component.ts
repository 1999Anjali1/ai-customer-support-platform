import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, errorMessage } from '../../core/api.service';
import { Ticket, TicketStatus } from '../../core/models';

@Component({
  selector: 'app-tickets',
  imports: [DatePipe, FormsModule],
  template: `
    <div class="page">
      <div class="flex flex-wrap items-end justify-between gap-4">
        <h1 class="page-title">Support tickets</h1>
        <div class="flex flex-wrap gap-2">
          <input class="input w-60!" type="search" placeholder="Search tickets" aria-label="Search tickets" [(ngModel)]="query" />
          <select class="input w-auto!" aria-label="Filter by status" [(ngModel)]="statusFilter">
            <option value="">All statuses</option>
            @for (s of statuses; track s) { <option [value]="s">{{ statusText[s] }}</option> }
          </select>
        </div>
      </div>

      @if (error()) { <p class="alert mt-4" role="alert">{{ error() }}</p> }

      <div class="panel mt-6 overflow-x-auto">
        <table class="data-table">
          <thead>
            <tr>
              <th>Ticket</th>
              <th>Customer</th>
              <th>Subject</th>
              <th>Priority</th>
              <th>Opened by</th>
              <th>Created</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            @for (t of filtered(); track t.id) {
              <tr>
                <td class="whitespace-nowrap"><code>{{ t.number }}</code></td>
                <td class="whitespace-nowrap">{{ t.customerName }}</td>
                <td class="min-w-60" [title]="t.description">
                  <span class="block font-medium" dir="auto">{{ t.subject }}</span>
                  <span class="text-[13px] text-soft">{{ t.category }}</span>
                </td>
                <td><span [class]="'status ' + t.priority.toLowerCase()">{{ t.priority }}</span></td>
                <td>{{ t.createdByAi ? 'AI' : 'Staff' }}</td>
                <td class="whitespace-nowrap text-soft">{{ t.createdAt | date: 'MMM d, HH:mm' }}</td>
                <td>
                  <select
                    class="input w-auto! py-1.5! text-sm!"
                    [attr.aria-label]="'Status of ' + t.number"
                    [ngModel]="t.status"
                    (ngModelChange)="changeStatus(t, $event)"
                    [disabled]="t.status === 'Closed'">
                    @for (s of statuses; track s) { <option [value]="s">{{ statusText[s] }}</option> }
                  </select>
                </td>
              </tr>
            } @empty {
              <tr><td colspan="7" class="py-10! text-center text-soft">{{ tickets().length ? 'No tickets match your search.' : 'No tickets yet.' }}</td></tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `
})
export class TicketsComponent {
  private readonly api = inject(ApiService);
  protected readonly tickets = signal<Ticket[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly statuses: TicketStatus[] = ['Open', 'InProgress', 'Resolved', 'Closed'];

  protected readonly statusText: Record<TicketStatus, string> = { Open: 'Open', InProgress: 'In progress', Resolved: 'Resolved', Closed: 'Closed' };

  private readonly querySig = signal('');
  private readonly statusSig = signal<string>('');
  protected get query() { return this.querySig(); }
  protected set query(v: string) { this.querySig.set(v); }
  protected get statusFilter() { return this.statusSig(); }
  protected set statusFilter(v: string) { this.statusSig.set(v); }

  protected readonly filtered = computed(() => {
    const q = this.querySig().toLowerCase();
    const s = this.statusSig();
    return this.tickets().filter(
      t =>
        (!s || t.status === s) &&
        (!q || [t.number, t.subject, t.customerName, t.category].some(v => v.toLowerCase().includes(q)))
    );
  });

  constructor() {
    this.load();
  }

  protected async changeStatus(ticket: Ticket, status: TicketStatus): Promise<void> {
    try {
      await this.api.updateTicketStatus(ticket.id, status);
      this.tickets.update(list => list.map(t => (t.id === ticket.id ? { ...t, status } : t)));
    } catch (err) {
      this.error.set(errorMessage(err));
      await this.load();
    }
  }

  private async load(): Promise<void> {
    try {
      this.tickets.set(await this.api.allTickets());
    } catch (err) {
      this.error.set(errorMessage(err));
    }
  }
}
