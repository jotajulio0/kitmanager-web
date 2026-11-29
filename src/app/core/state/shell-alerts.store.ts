import { Injectable, signal } from '@angular/core';

/**
 * Lightweight shared UI state for the App Shell top bar
 * (global search query and unread dashboard alerts badge count).
 */
@Injectable({ providedIn: 'root' })
export class ShellAlertsStore {
  private readonly _unreadCount = signal<number>(0);
  private readonly _searchQuery = signal<string>('');

  readonly unreadCount = this._unreadCount.asReadonly();
  readonly searchQuery = this._searchQuery.asReadonly();

  setUnreadCount(count: number): void {
    this._unreadCount.set(Math.max(0, Math.trunc(count)));
  }

  setSearchQuery(query: string): void {
    this._searchQuery.set(query);
  }
}
