import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TooltipModule } from 'primeng/tooltip';
import { ThemeStore } from '../../../core/theme/theme.store';

@Component({
  selector: 'km-theme-toggle',
  imports: [TooltipModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: inline-flex;
      flex-shrink: 0;
    }

    .km-theme-toggle-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 2.25rem;
      height: 2.25rem;
      border-radius: var(--km-radius-md);
      border: 1px solid var(--km-border-subtle);
      background: var(--km-bg-surface);
      color: var(--km-text-secondary);
      cursor: pointer;
      transition:
        background-color 150ms ease,
        border-color 150ms ease,
        color 150ms ease;

      &:hover {
        background: var(--km-bg-subtle);
        border-color: var(--km-border-strong);
        color: var(--km-text-primary);
      }

      &:focus-visible {
        outline: 2px solid var(--km-focus-ring);
        outline-offset: 1px;
      }

      i {
        font-size: 0.9375rem;
      }
    }
  `,
  template: `
    <button
      type="button"
      class="km-theme-toggle-btn"
      [attr.aria-label]="actionLabel()"
      [attr.aria-pressed]="themeStore.isDark()"
      [pTooltip]="actionLabel()"
      tooltipPosition="bottom"
      (click)="themeStore.toggle()"
    >
      <i [class]="themeStore.isDark() ? 'pi pi-sun' : 'pi pi-moon'" aria-hidden="true"></i>
    </button>
  `,
})
export class KmThemeToggleComponent {
  protected readonly themeStore = inject(ThemeStore);

  protected readonly actionLabel = computed(() =>
    this.themeStore.isDark() ? 'Alternar para modo claro' : 'Alternar para modo escuro'
  );
}
