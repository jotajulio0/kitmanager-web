import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'km-page-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="km-page-header">
      <div>
        <h1 class="km-page-title">{{ title() }}</h1>
        @if (subtitle()) {
          <p class="km-page-subtitle">{{ subtitle() }}</p>
        }
      </div>
      <div class="km-actions-row">
        <ng-content />
      </div>
    </header>
  `,
})
export class KmPageHeaderComponent {
  readonly title = input.required<string>();
  readonly subtitle = input<string | null>(null);
}
