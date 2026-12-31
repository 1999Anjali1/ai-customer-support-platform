import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { ApiService, errorMessage } from '../../core/api.service';
import { I18nService } from '../../core/i18n.service';
import { IconComponent } from '../../shared/icon.component';

/** Creates a read-only MCP key, so the customer can use another AI app with their own account. */
@Component({
  selector: 'app-connect',
  imports: [DatePipe, IconComponent],
  template: `
    <div class="page">
      <h1 class="page-title">{{ i18n.t('connect') }}</h1>
      <p class="mt-1 text-soft">{{ i18n.t('connectIntro') }}</p>

      <div class="panel mt-6 max-w-3xl p-5 sm:p-6">
        <p class="flex gap-3"><app-icon name="check" class="mt-0.5 text-green-700" /> {{ i18n.t('connectCan') }}</p>
        <p class="mt-3 flex gap-3"><app-icon name="ban" class="mt-0.5 text-red-700" /> {{ i18n.t('connectCannot') }}</p>

        @if (error()) { <p class="alert mt-5" role="alert">{{ error() }}</p> }

        @if (key(); as k) {
          <p class="mt-6 flex gap-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" role="status">
            <app-icon name="alert" /> <span>{{ i18n.t('connectWarning') }} {{ i18n.t('connectExpires') }} {{ k.expiresAt | date: 'MMM d, HH:mm' }}.</span>
          </p>
          <p class="mt-5 text-sm">{{ i18n.t('connectSetup') }}</p>
          <pre class="mt-2 rounded-md bg-mist p-4 font-mono text-[13px] whitespace-pre-wrap wrap-anywhere" dir="ltr" tabindex="0">{{ config() }}</pre>
          <button class="btn btn-primary mt-4" (click)="copy()"><app-icon [name]="copied() ? 'check' : 'copy'" /> {{ i18n.t(copied() ? 'copied' : 'copy') }}</button>
        } @else {
          <button class="btn btn-primary mt-6" (click)="create()" [disabled]="busy()">{{ i18n.t('connectCreate') }}</button>
        }
      </div>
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
