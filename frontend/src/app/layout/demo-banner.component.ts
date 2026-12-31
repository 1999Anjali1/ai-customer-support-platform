import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { I18nService } from '../core/i18n.service';

/** Shown only on the public demo: visitors share the same accounts, so they must know that others can read along. */
@Component({
  selector: 'app-demo-banner',
  template: `@if (isPublic()) { <p class="demo-banner" role="note">{{ i18n.t('demoBanner') }}</p> }`
})
export class DemoBannerComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly isPublic = signal(false);

  constructor() {
    inject(HttpClient)
      .get<{ isPublic: boolean }>('/api/demo')
      .subscribe({ next: d => this.isPublic.set(d.isPublic), error: () => undefined });
  }
}
