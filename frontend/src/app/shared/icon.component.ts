import { Component, ElementRef, effect, inject, input } from '@angular/core';
import {
  Ban, BookOpen, Bot, ChartColumn, Check, ClipboardList, Copy, CreditCard, Eye, EyeOff, Hand, Headphones, Info, Languages, LogOut, Menu,
  MessageCircle, PenLine, Plane, Plug, Plus, Receipt, RefreshCw, Search, Send, ShieldCheck, Signal, Sparkles, Ticket, TriangleAlert,
  Upload, User, X, createElement
} from 'lucide';

/** Only the icons listed here end up in the download. */
const ICONS = {
  ban: Ban, book: BookOpen, bot: Bot, chart: ChartColumn, check: Check, clipboard: ClipboardList, copy: Copy, card: CreditCard, eye: Eye,
  'eye-off': EyeOff, hand: Hand, headphones: Headphones, info: Info, languages: Languages, logout: LogOut, menu: Menu, chat: MessageCircle,
  pen: PenLine, plane: Plane, plug: Plug, plus: Plus, receipt: Receipt, refresh: RefreshCw, search: Search, send: Send, shield: ShieldCheck,
  signal: Signal, sparkles: Sparkles, ticket: Ticket, alert: TriangleAlert, upload: Upload, user: User, close: X
} as const;

export type IconName = keyof typeof ICONS;

/** Decorative icon: always put a text label next to it, or an aria-label on the button. */
@Component({
  selector: 'app-icon',
  template: '',
  host: { class: 'inline-flex shrink-0', 'aria-hidden': 'true' }
})
export class IconComponent {
  readonly name = input.required<IconName>();
  readonly size = input(18);

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    effect(() => {
      const size = this.size();
      host.replaceChildren(createElement(ICONS[this.name()], { width: size, height: size, 'stroke-width': 1.75 }));
    });
  }
}
