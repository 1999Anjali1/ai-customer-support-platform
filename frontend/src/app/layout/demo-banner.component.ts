import { Component, inject } from '@angular/core';
import { DemoService } from '../core/demo.service';
import { I18nService } from '../core/i18n.service';

/** Shown only on the public demo: visitors share the same accounts, so they must know that others can read along. */
@Component({
  selector: 'app-demo-banner',
  template: `
    @if (demo.isPublic()) {
      <p class="demo-banner border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-sm text-amber-900" role="note">
        {{ i18n.t('demoBanner') }}
      </p>
    }
  `
})
export class DemoBannerComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly demo = inject(DemoService);
}
