import { Component, input } from '@angular/core';

@Component({
  selector: 'app-brand',
  template: `
    <span class="grid size-9 place-items-center rounded-lg font-semibold" [class]="light() ? 'bg-white text-maroon-700' : 'bg-maroon-700 text-white'" aria-hidden="true">S</span>
    <span class="text-lg font-semibold tracking-tight" dir="ltr">SmartSupport AI</span>
  `,
  host: { class: 'flex items-center gap-2.5' }
})
export class BrandComponent {
  /** White mark, for the maroon panel. */
  readonly light = input(false);
}
