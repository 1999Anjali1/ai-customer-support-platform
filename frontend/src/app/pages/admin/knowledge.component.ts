import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, ArticleInput, errorMessage } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { KnowledgeArticle, KnowledgeHit } from '../../core/models';
import { IconComponent } from '../../shared/icon.component';

/**
 * Admin page for the help-centre articles the AI uses (RAG).
 * New/edited articles are chunked and embedded by a background worker on the server.
 */
@Component({
  selector: 'app-knowledge',
  imports: [FormsModule, DatePipe, IconComponent],
  template: `
    <div class="page">
      <div class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 class="page-title">Knowledge base</h1>
          <p class="mt-1 text-soft">The AI searches these {{ articles().length }} articles ({{ totalChunks() }} indexed parts) before it answers a policy question.</p>
        </div>
        @if (isAdmin()) {
          <div class="flex flex-wrap gap-2">
            <label class="btn">
              <app-icon name="upload" /> Upload .md or .txt
              <input type="file" accept=".md,.txt" class="sr-only" (change)="upload($event)" />
            </label>
            <button class="btn btn-primary" (click)="newArticle()"><app-icon name="plus" /> New article</button>
          </div>
        }
      </div>

      @if (error()) { <p class="alert mt-4" role="alert">{{ error() }}</p> }

      @if (editing(); as form) {
        <section class="panel mt-6 p-5 sm:p-6">
          <h2 class="text-lg font-semibold">{{ form.id ? 'Edit article' : 'New article' }}</h2>
          <form class="mt-4 grid gap-4" (ngSubmit)="save()">
            <label class="field">Title <input class="input" name="title" [(ngModel)]="form.title" required dir="auto" /></label>
            <div class="grid gap-4 sm:grid-cols-[1fr_12rem]">
              <label class="field">Category
                <input class="input" name="category" [(ngModel)]="form.category" list="categories" required />
                <datalist id="categories">
                  @for (c of categories(); track c) { <option [value]="c"></option> }
                </datalist>
              </label>
              <label class="field">Language
                <select class="input" name="language" [(ngModel)]="form.language">
                  <option value="en">English</option>
                  <option value="ar">Arabic</option>
                </select>
              </label>
            </div>
            <label class="field">Content (Markdown works)
              <textarea class="input" name="content" rows="12" [(ngModel)]="form.content" required dir="auto"></textarea>
            </label>
            <div class="flex gap-2">
              <button class="btn btn-primary" type="submit" [disabled]="saving()">{{ saving() ? 'Saving…' : 'Save article' }}</button>
              <button class="btn" type="button" (click)="editing.set(null)">Cancel</button>
            </div>
          </form>
        </section>
      }

      <section class="panel mt-6 p-5 sm:p-6">
        <h2 class="font-semibold">Test the search</h2>
        <p class="mt-0.5 text-sm text-soft">Type a customer's question to see which parts of the articles the AI would get.</p>
        <form class="mt-3 flex gap-2" (ngSubmit)="search()">
          <input class="input min-w-0 flex-1" name="q" dir="auto" aria-label="Customer question" [(ngModel)]="query" placeholder="I'm going to Riyadh, how much is roaming?" />
          <button class="btn" type="submit" [disabled]="!query.trim()"><app-icon name="search" /> Search</button>
        </form>
        @if (hits(); as list) {
          <div class="mt-4 divide-y divide-line">
            @for (h of list; track $index) {
              <div class="hit py-3">
                <div class="flex flex-wrap justify-between gap-x-4 text-sm">
                  <strong class="font-medium" dir="auto">{{ h.articleTitle }}</strong>
                  <span class="text-soft">score {{ h.score }}, found by {{ h.matchedBy }}</span>
                </div>
                <p class="mt-1 text-sm whitespace-pre-line text-soft" dir="auto">{{ h.content }}</p>
              </div>
            } @empty {
              <p class="py-3 text-sm text-soft">No article matches this question. The AI would say it doesn't know.</p>
            }
          </div>
        }
      </section>

      <div class="panel mt-6 overflow-x-auto">
        <table class="data-table">
          <thead>
            <tr><th>Title</th><th>Category</th><th>Language</th><th>Parts</th><th>Status</th><th>Indexed</th>@if (isAdmin()) { <th><span class="sr-only">Actions</span></th> }</tr>
          </thead>
          <tbody>
            @for (a of articles(); track a.id) {
              <tr>
                <td class="min-w-56 font-medium"><bdi>{{ a.title }}</bdi></td>
                <td>{{ a.category }}</td>
                <td>{{ a.language === 'ar' ? 'Arabic' : 'English' }}</td>
                <td class="tabular-nums">{{ a.chunkCount }}</td>
                <td>
                  <span [class]="'status ' + a.status.toLowerCase()">{{ a.status }}</span>
                  @if (a.indexingError) { <span class="mt-1 block max-w-60 text-[13px] text-red-700">{{ a.indexingError }}</span> }
                </td>
                <td class="whitespace-nowrap text-soft">{{ a.indexedAt ? (a.indexedAt | date: 'MMM d, HH:mm') : 'Not yet' }}</td>
                @if (isAdmin()) {
                  <td class="text-end whitespace-nowrap">
                    <button class="btn btn-sm btn-quiet" (click)="edit(a)">Edit</button>
                    <button class="btn btn-sm btn-quiet" (click)="reindex(a)">Re-index</button>
                    <button class="btn btn-sm btn-quiet text-red-700" (click)="remove(a)">Delete</button>
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `
})
export class KnowledgeComponent {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);

  protected readonly articles = signal<KnowledgeArticle[]>([]);
  protected readonly hits = signal<KnowledgeHit[] | null>(null);
  protected readonly editing = signal<(ArticleInput & { id?: string }) | null>(null);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected query = '';

  protected readonly isAdmin = computed(() => this.auth.role() === 'Admin');
  protected readonly totalChunks = computed(() => this.articles().reduce((sum, a) => sum + a.chunkCount, 0));
  protected readonly categories = computed(() => [...new Set(this.articles().map(a => a.category))].sort());

  constructor() {
    this.load();
  }

  protected newArticle(): void {
    this.editing.set({ title: '', category: '', language: 'en', content: '' });
  }

  protected edit(a: KnowledgeArticle): void {
    this.editing.set({ id: a.id, title: a.title, category: a.category, language: a.language, content: a.content });
  }

  protected async save(): Promise<void> {
    const form = this.editing();
    if (!form) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      const { id, ...input } = form;
      if (id) await this.api.updateArticle(id, input);
      else await this.api.createArticle(input);
      this.editing.set(null);
      await this.loadUntilIndexed();
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.saving.set(false);
    }
  }

  protected async upload(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const category = prompt('Category for this article (e.g. Roaming, Billing):', 'General');
    if (!category) return;
    try {
      await this.api.uploadArticle(file, category, 'en');
      await this.loadUntilIndexed();
    } catch (err) {
      this.error.set(errorMessage(err));
    }
  }

  protected async reindex(a: KnowledgeArticle): Promise<void> {
    await this.api.reindexArticle(a.id);
    await this.loadUntilIndexed();
  }

  protected async remove(a: KnowledgeArticle): Promise<void> {
    if (!confirm(`Delete "${a.title}"? The AI will no longer use it.`)) return;
    await this.api.deleteArticle(a.id);
    await this.load();
  }

  protected async search(): Promise<void> {
    try {
      this.hits.set(await this.api.searchKnowledge(this.query));
    } catch (err) {
      this.error.set(errorMessage(err));
    }
  }

  private async load(): Promise<void> {
    try {
      this.articles.set(await this.api.articles());
    } catch (err) {
      this.error.set(errorMessage(err));
    }
  }

  /** Indexing runs in the background – poll briefly so the status flips to "Indexed" on screen. */
  private async loadUntilIndexed(): Promise<void> {
    for (let i = 0; i < 10; i++) {
      await this.load();
      if (!this.articles().some(a => a.status === 'Pending')) return;
      await new Promise(r => setTimeout(r, 1500));
    }
  }
}
