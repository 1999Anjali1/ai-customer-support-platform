import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { I18nService, TranslationKey } from '../core/i18n.service';
import { Role } from '../core/models';
import { RealtimeService } from '../core/realtime.service';
import { IconComponent, IconName } from '../shared/icon.component';
import { BrandComponent } from './brand.component';
import { DemoBannerComponent } from './demo-banner.component';

interface NavItem {
  path: string;
  label: TranslationKey;
  icon: IconName;
  roles: Role[];
}

const NAV: NavItem[] = [
  { path: '/chat', label: 'chat', icon: 'chat', roles: ['Customer'] },
  { path: '/my-tickets', label: 'myTickets', icon: 'ticket', roles: ['Customer'] },
  { path: '/connect', label: 'connect', icon: 'plug', roles: ['Customer'] },
  { path: '/agent', label: 'agentConsole', icon: 'headphones', roles: ['Agent', 'Admin'] },
  { path: '/tickets', label: 'tickets', icon: 'ticket', roles: ['Agent', 'Admin'] },
  { path: '/refunds', label: 'refunds', icon: 'card', roles: ['Agent', 'Admin'] },
  { path: '/knowledge', label: 'knowledge', icon: 'book', roles: ['Agent', 'Admin'] },
  { path: '/analytics', label: 'analytics', icon: 'chart', roles: ['Agent', 'Admin'] }
];

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, DemoBannerComponent, BrandComponent, IconComponent],
  template: `
    <div class="flex h-dvh flex-col lg:flex-row" (keydown.escape)="menuOpen.set(false)">
      <!-- small screens: a top bar with a menu button -->
      <header class="flex items-center justify-between border-b border-line bg-white px-4 py-2.5 lg:hidden">
        <a [routerLink]="home()"><app-brand /></a>
        <button class="btn btn-quiet px-2.5" (click)="menuOpen.set(!menuOpen())" [attr.aria-expanded]="menuOpen()" aria-controls="side-menu" [attr.aria-label]="i18n.t('menu')">
          <app-icon [name]="menuOpen() ? 'close' : 'menu'" [size]="22" />
        </button>
      </header>

      @if (menuOpen()) {
        <div class="fixed inset-0 z-20 bg-ink/40 lg:hidden" (click)="menuOpen.set(false)"></div>
      }

      <aside
        id="side-menu"
        class="fixed inset-y-0 start-0 z-30 w-64 flex-col border-e border-line bg-white lg:static lg:flex lg:w-60"
        [class]="menuOpen() ? 'flex' : 'hidden'">
        <a class="px-5 pt-5 pb-6" [routerLink]="home()"><app-brand /></a>

        <nav class="flex flex-1 flex-col gap-1 px-3">
          @for (item of items(); track item.path) {
            <a
              class="flex items-center gap-3 rounded-md px-3 py-2.5 font-medium text-soft hover:bg-mist hover:text-ink aria-[current=page]:bg-maroon-50 aria-[current=page]:text-maroon-700"
              [routerLink]="item.path"
              routerLinkActive="active"
              ariaCurrentWhenActive="page"
              (click)="menuOpen.set(false)">
              <app-icon [name]="item.icon" /> {{ i18n.t(item.label) }}
            </a>
          }
        </nav>

        <div class="border-t border-line p-3">
          <div class="flex items-center gap-3 px-3 py-2">
            <span class="relative grid size-9 shrink-0 place-items-center rounded-full bg-mist text-sm font-semibold" aria-hidden="true">
              {{ initials() }}
              <span class="absolute -end-0.5 -bottom-0.5 size-3 rounded-full border-2 border-white" [class]="'conn ' + realtime.state() + ' ' + connectionColour()"></span>
            </span>
            <span class="min-w-0 leading-tight">
              <strong class="block truncate font-medium">{{ auth.user()?.fullName }}</strong>
              <small class="text-[13px] text-soft">{{ connectionText() }}</small>
            </span>
          </div>
          <button class="btn btn-quiet w-full justify-start px-3" (click)="i18n.toggle()">
            <app-icon name="languages" /> {{ i18n.lang() === 'en' ? 'العربية' : 'English' }}
          </button>
          <button class="btn btn-quiet w-full justify-start px-3" (click)="auth.logout()">
            <app-icon name="logout" class="rtl:-scale-x-100" /> {{ i18n.t('logout') }}
          </button>
        </div>
      </aside>

      <div class="flex min-h-0 min-w-0 flex-1 flex-col">
        <app-demo-banner />
        <main class="min-h-0 flex-1 overflow-y-auto">
          <router-outlet />
        </main>
      </div>
    </div>
  `
})
export class ShellComponent implements OnDestroy {
  protected readonly auth = inject(AuthService);
  protected readonly i18n = inject(I18nService);
  protected readonly realtime = inject(RealtimeService);
  private readonly router = inject(Router);

  protected readonly menuOpen = signal(false);
  protected readonly items = computed(() => NAV.filter(n => n.roles.includes(this.auth.role()!)));
  protected readonly home = computed(() => this.auth.homeFor(this.auth.role()));
  protected readonly initials = computed(() =>
    (this.auth.user()?.fullName ?? '?')
      .split(' ')
      .map(p => p[0])
      .slice(0, 2)
      .join('')
  );
  protected readonly connectionColour = computed(() =>
    this.realtime.state() === 'connected' ? 'bg-green-500' : this.realtime.state() === 'disconnected' ? 'bg-slate-400' : 'bg-amber-500'
  );
  protected readonly connectionText = computed(() =>
    this.i18n.t(this.realtime.state() === 'connected' ? 'connOnline' : this.realtime.state() === 'disconnected' ? 'connOffline' : 'connConnecting')
  );

  constructor() {
    // "/" → the right home page for this role
    if (this.router.url === '/' || this.router.url === '') this.router.navigateByUrl(this.home());
    this.auth.checkSession();
    this.realtime.connect().catch(() => undefined);
  }

  /** Leaving the shell means signing out, so the next user must not get this user's live connection. */
  ngOnDestroy(): void {
    this.realtime.disconnect().catch(() => undefined);
  }
}
