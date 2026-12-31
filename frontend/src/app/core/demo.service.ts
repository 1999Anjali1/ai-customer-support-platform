import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';

/** Is this the public demo on the internet, where visitors share accounts and data is reset? */
@Injectable({ providedIn: 'root' })
export class DemoService {
  readonly isPublic = signal(false);

  constructor() {
    inject(HttpClient)
      .get<{ isPublic: boolean }>('/api/demo')
      .subscribe({ next: d => this.isPublic.set(d.isPublic), error: () => undefined });
  }
}
