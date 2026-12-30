import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { ApiService, errorMessage } from '../../core/api.service';
import { I18nService } from '../../core/i18n.service';

/** Creates a read-only MCP key, so the customer can use another AI app with their own account. */
@Component({
  selector: 'app-connect',
  imports: [DatePipe],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ i18n.t('connect') }}</h1>
        <p class="muted">{{ i18n.t('connectIntro') }}</p>
      </div>
    </div>

    <div class="card connect">
      <p>✅ {{ i18n.t('connectCan') }}</p>
      <p>🚫 {{ i18n.t('connectCannot') }}</p>

      @if (error()) { <p class="alert error" role="alert">{{ error() }}</p> }

      @if (key(); as k) {
        <p class="alert error" role="status">{{ i18n.t('connectWarning') }}</p>
        <p class="small muted">{{ i18n.t('connectExpires') }} {{ k.expiresAt | date: 'MMM d, HH:mm' }}</p>
        <p class="small">{{ i18n.t('connectSetup') }}</p>
        <pre dir="ltr" tabindex="0">{{ config() }}</pre>
        <button class="btn primary" (click)="copy()">{{ i18n.t(copied() ? 'copied' : 'copy') }}</button>
      } @else {
        <button class="btn primary" (click)="create()" [disabled]="busy()">{{ i18n.t('connectCreate') }}</button>
      }
    </div>
  `
})
export class ConnectComponent {
  private readonly api = inject(ApiService);
  protected readonly i18n = inject(I18nService);

  // Kept in memory only: leaving the page forgets the key.
  protected readonly key = signal<{ key: string; expiresAt: string } | null>(null);
  protected readonly busy = signal(false);
  protected readonly copied = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly config = computed(() =>
    JSON.stringify(
      {
        mcpServers: {
          smartsupport: {
            command: 'npx',
            args: ['-y', 'mcp-remote', `${location.origin}/mcp`, '--header', 'Authorization:${AUTH}'],
            env: { AUTH: `Bearer ${this.key()?.key ?? ''}` }
          }
        }
      },
      null,
      2
    )
  );

  protected async create(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      this.key.set(await this.api.createMcpKey());
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }

  protected async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.config());
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    } catch (err) {
      this.error.set(errorMessage(err));
    }
  }
}
