import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'km-empty-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './km-empty-state.component.scss',
  template: `
    <section class="km-empty-state" role="status">
      <div class="km-empty-state__icon" aria-hidden="true">
        <i [class]="icon()"></i>
      </div>
      <h2 class="km-empty-state__title">{{ title() }}</h2>
      @if (description()) {
        <p class="km-empty-state__description">{{ description() }}</p>
      }
      <div class="km-empty-state__actions">
        <ng-content />
      </div>
    </section>
  `,
})
export class KmEmptyStateComponent {
  readonly icon = input<string>('pi pi-inbox');
  readonly title = input.required<string>();
  readonly description = input<string | null>(null);
}
