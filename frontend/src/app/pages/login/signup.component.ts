import { DecimalPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ApiService, errorMessage } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { DemoService } from '../../core/demo.service';
import { I18nService } from '../../core/i18n.service';
import { Plan } from '../../core/models';
import { AuthLayoutComponent } from '../../layout/auth-layout.component';
import { IconComponent } from '../../shared/icon.component';

/** A new customer picks a plan and gets a line with a first bill. Staff accounts can't be created here. */
@Component({
  selector: 'app-signup',
  imports: [FormsModule, RouterLink, DecimalPipe, AuthLayoutComponent, IconComponent],
  template: `
    <app-auth-layout>
      <h2 class="text-3xl font-semibold tracking-tight">{{ i18n.t('createAccount') }}</h2>
      <p class="mt-2 text-soft">
        {{ i18n.t('haveAccount') }}
        <a routerLink="/login" class="font-medium text-maroon-700 underline underline-offset-4">{{ i18n.t('signIn') }}</a>
      </p>

      @if (demo.isPublic()) {
        <p class="mt-5 rounded-md border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900" role="note">{{ i18n.t('signupPublic') }}</p>
      }

      <form (ngSubmit)="submit()" ngNativeValidate class="mt-6 grid gap-4">
        <label class="field">
          {{ i18n.t('fullName') }}
          <input class="input" name="fullName" dir="auto" [(ngModel)]="fullName" required minlength="2" maxlength="60" autocomplete="name" />
        </label>
        <label class="field">
          {{ i18n.t('email') }}
          <input class="input" name="email" type="email" dir="ltr" [(ngModel)]="email" required maxlength="200" autocomplete="username" />
        </label>
        <div class="field">
          <label for="password">{{ i18n.t('password') }}</label>
          <div class="relative" dir="ltr">
            <input
              class="input pe-12"
              id="password"
              name="password"
              [type]="visible() ? 'text' : 'password'"
              [(ngModel)]="password"
              required
              minlength="8"
              maxlength="128"
              autocomplete="new-password"
              aria-describedby="password-hint" />
            <button
              type="button"
              class="absolute inset-y-0 end-0 grid w-11 place-items-center rounded-md text-soft hover:text-ink"
              (click)="visible.set(!visible())"
              [attr.aria-label]="i18n.t(visible() ? 'hidePassword' : 'showPassword')">
              <app-icon [name]="visible() ? 'eye-off' : 'eye'" />
            </button>
          </div>
          <small id="password-hint" class="text-[13px] font-normal text-soft">{{ i18n.t('passwordHint') }}</small>
        </div>

        <fieldset>
          <legend class="text-sm font-medium">{{ i18n.t('choosePlan') }}</legend>
          <div class="mt-1.5 divide-y divide-line rounded-lg border border-line">
            @for (p of plans(); track p.code) {
              <label class="flex cursor-pointer items-center gap-3 px-4 py-2.5 first:rounded-t-lg last:rounded-b-lg hover:bg-mist has-checked:bg-maroon-50">
                <input type="radio" name="plan" class="size-4 accent-maroon-700" [value]="p.code" [(ngModel)]="planCode" />
                <span class="flex-1">
                  <strong class="font-medium">{{ i18n.lang() === 'ar' ? p.nameAr : p.nameEn }}</strong>
                  <small class="block text-[13px] text-soft">
                    {{ p.dataGb === null ? i18n.t('unlimitedData') : p.dataGb + ' ' + i18n.t('gbData') }}{{ p.is5G ? i18n.t('with5g') : '' }}
                  </small>
                </span>
                <span class="text-sm font-medium">{{ i18n.t('qar') }} {{ p.monthlyPriceQar | number: '1.0-2' }}</span>
              </label>
            }
          </div>
        </fieldset>

        @if (error()) {
          <p class="alert" role="alert">{{ error() }}</p>
        }
        <button class="btn btn-primary min-h-11" type="submit" [disabled]="busy() || !plans().length">
          {{ i18n.t(busy() ? 'creatingAccount' : 'createAccount') }}
        </button>
        <p class="text-[13px] text-soft">{{ i18n.t('signupNote') }}</p>
      </form>
    </app-auth-layout>
  `
})
export class SignupComponent {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly demo = inject(DemoService);
  protected readonly i18n = inject(I18nService);

  protected fullName = '';
  protected email = '';
  protected password = '';
  protected planCode = '';
  protected readonly plans = signal<Plan[]>([]);
  protected readonly visible = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    if (this.auth.isLoggedIn()) this.router.navigateByUrl(this.auth.homeFor(this.auth.role()));
    this.api
      .plans()
      .then(plans => {
        this.planCode = plans[0]?.code ?? '';
        this.plans.set(plans);
      })
      .catch(err => this.error.set(errorMessage(err)));
  }

  protected async submit(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      const user = await this.auth.signUp({
        fullName: this.fullName,
        email: this.email,
        password: this.password,
        planCode: this.planCode,
        language: this.i18n.lang()
      });
      await this.router.navigateByUrl(this.auth.homeFor(user.role));
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }
}
