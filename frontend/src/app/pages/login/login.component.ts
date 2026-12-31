import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { errorMessage } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { I18nService, TranslationKey } from '../../core/i18n.service';
import { AuthLayoutComponent } from '../../layout/auth-layout.component';

interface DemoAccount {
  email: string;
  name: string;
  role: TranslationKey;
  note: TranslationKey;
}

@Component({
  selector: 'app-login',
  imports: [FormsModule, RouterLink, AuthLayoutComponent],
  template: `
    <app-auth-layout>
      <h2 class="text-3xl font-semibold tracking-tight">{{ i18n.t('signIn') }}</h2>
      <p class="mt-2 text-soft">
        {{ i18n.t('newHere') }}
        <a routerLink="/signup" class="font-medium text-maroon-700 underline underline-offset-4">{{ i18n.t('createAccount') }}</a>
      </p>

      <form (ngSubmit)="submit()" ngNativeValidate class="mt-7 grid gap-4">
        <label class="field">
          {{ i18n.t('email') }}
          <input class="input" name="email" type="email" dir="ltr" [(ngModel)]="email" required autocomplete="username" />
        </label>
        <label class="field">
          {{ i18n.t('password') }}
          <input class="input" name="password" type="password" dir="ltr" [(ngModel)]="password" required autocomplete="current-password" />
        </label>
        @if (error()) {
          <p class="alert" role="alert">{{ error() }}</p>
        }
        <button class="btn btn-primary min-h-11" type="submit" [disabled]="busy()">
          {{ i18n.t(busy() ? 'signingIn' : 'signIn') }}
        </button>
      </form>

      <h3 class="mt-9 font-medium">{{ i18n.t('demoTitle') }}</h3>
      <p class="mt-0.5 text-sm text-soft">{{ i18n.t('demoHint') }}</p>
      <div class="mt-3 divide-y divide-line rounded-lg border border-line">
        @for (a of demo; track a.email) {
          <button
            type="button"
            class="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-start first:rounded-t-lg last:rounded-b-lg enabled:hover:bg-maroon-50"
            [disabled]="busy()"
            (click)="use(a)">
            <span>
              <strong class="block font-medium"><bdi>{{ a.name }}</bdi></strong>
              <small class="text-[13px] text-soft">{{ i18n.t(a.note) }}</small>
            </span>
            <span class="status">{{ i18n.t(a.role) }}</span>
          </button>
        }
      </div>
    </app-auth-layout>
  `
})
export class LoginComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly i18n = inject(I18nService);

  protected email = '';
  protected password = '';
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly demo: DemoAccount[] = [
    { email: 'rahul@demo.qa', name: 'Rahul Nair', role: 'roleCustomer', note: 'demoRahul' },
    { email: 'fatima@demo.qa', name: 'Fatima Al-Marri', role: 'roleCustomer', note: 'demoFatima' },
    { email: 'sara@demo.qa', name: 'Sara Thomas', role: 'roleAgent', note: 'demoSara' },
    { email: 'admin@demo.qa', name: 'Omar Haddad', role: 'roleAdmin', note: 'demoOmar' }
  ];

  constructor() {
    if (this.auth.isLoggedIn()) this.router.navigateByUrl(this.auth.homeFor(this.auth.role()));
  }

  protected use(account: DemoAccount): Promise<void> {
    return this.signIn(account.email, 'Demo@123');
  }

  protected async submit(): Promise<void> {
    if (this.email && this.password) await this.signIn(this.email, this.password);
  }

  private async signIn(email: string, password: string): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      const user = await this.auth.login(email, password);
      if (user.role === 'Customer') this.i18n.set(user.preferredLanguage);
      await this.router.navigateByUrl(this.auth.homeFor(user.role));
    } catch (err) {
      this.error.set(errorMessage(err, 'Sign in failed.'));
    } finally {
      this.busy.set(false);
    }
  }
}
