import { Component, inject } from '@angular/core';
import { I18nService } from '../core/i18n.service';
import { IconComponent } from '../shared/icon.component';
import { BrandComponent } from './brand.component';
import { DemoBannerComponent } from './demo-banner.component';

/** The frame around "Sign in" and "Create account". */
@Component({
  selector: 'app-auth-layout',
  imports: [BrandComponent, DemoBannerComponent, IconComponent],
  template: `
    <div class="flex min-h-dvh flex-col">
      <app-demo-banner />
      <div class="grid flex-1 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        <section class="relative hidden bg-maroon-700 text-white lg:block">
          <!-- the nine-point edge of the Qatar flag -->
          <svg class="absolute inset-y-0 -end-14 z-10 h-full w-14 text-maroon-700 rtl:-scale-x-100" viewBox="0 0 10 90" preserveAspectRatio="none" aria-hidden="true">
            <path fill="currentColor" d="M-1 0H0L10 5 0 10 10 15 0 20 10 25 0 30 10 35 0 40 10 45 0 50 10 55 0 60 10 65 0 70 10 75 0 80 10 85 0 90H-1z" />
          </svg>

          <div class="flex h-full flex-col justify-between gap-10 p-12 xl:p-16">
            <app-brand [light]="true" />

            <div class="max-w-lg">
              <h1 class="text-4xl leading-[1.15] font-semibold tracking-tight text-balance xl:text-5xl">{{ i18n.t('heroTitle') }}</h1>
              <p class="mt-5 max-w-md text-lg text-maroon-100">{{ i18n.t('heroText') }}</p>

              <!-- a real exchange from the product, not a decoration -->
              <div class="mt-10 grid gap-3 text-[15px] text-ink" aria-hidden="true">
                <p class="max-w-[80%] justify-self-end rounded-xl rounded-se-sm bg-maroon-900 px-4 py-2.5 text-white">{{ i18n.t('heroAsk') }}</p>
                <p class="max-w-[85%] justify-self-start rounded-xl rounded-ss-sm bg-white px-4 py-2.5">{{ i18n.t('heroAnswer') }}</p>
                <div class="flex items-center justify-between gap-4 rounded-xl bg-white px-4 py-3">
                  <span>
                    <strong class="block font-semibold">{{ i18n.t('heroCard') }}</strong>
                    <small class="text-sm text-soft">{{ i18n.t('confirmHint') }}</small>
                  </span>
                  <span class="rounded-md bg-maroon-700 px-4 py-2 text-sm font-medium text-white">{{ i18n.t('confirm') }}</span>
                </div>
              </div>
            </div>

            <p class="text-sm text-maroon-100">{{ i18n.t('fictional') }}</p>
          </div>
        </section>

        <section class="flex flex-col bg-white px-5 py-6 sm:px-10 lg:ps-24">
          <div class="flex items-center justify-between lg:justify-end">
            <app-brand class="lg:hidden!" />
            <button type="button" class="btn btn-quiet" (click)="i18n.toggle()">
              <app-icon name="languages" /> {{ i18n.lang() === 'en' ? 'العربية' : 'English' }}
            </button>
          </div>
          <div class="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-8">
            <ng-content />
          </div>
          <p class="mx-auto text-center text-sm text-soft lg:hidden">{{ i18n.t('fictional') }}</p>
        </section>
      </div>
    </div>
  `
})
export class AuthLayoutComponent {
  protected readonly i18n = inject(I18nService);
}
