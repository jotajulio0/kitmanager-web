import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { KmPillTone, KmStatusPillComponent } from '../status-pill/km-status-pill.component';

@Component({
  selector: 'km-kpi-card',
  imports: [KmStatusPillComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './km-kpi-card.component.scss',
  template: `
    <article class="km-card km-kpi-card">
      <div class="km-kpi-card__top">
        <span class="km-kpi-card__label">{{ label() }}</span>
        @if (icon()) {
          <span class="km-kpi-card__icon" [class]="iconToneClass()" aria-hidden="true">
            <i [class]="icon()"></i>
          </span>
        }
      </div>

      <p class="km-kpi-value km-numeric">{{ value() }}</p>

      @if (subtitle() || trendLabel()) {
        <div class="km-kpi-card__footer">
          @if (subtitle()) {
            <span class="km-kpi-card__subtitle">{{ subtitle() }}</span>
          }
          @if (trendLabel()) {
            <km-status-pill [label]="trendLabel()" [tone]="trendTone()" />
          }
        </div>
      }
    </article>
  `,
})
export class KmKpiCardComponent {
  readonly label = input.required<string>();
  readonly value = input.required<string>();
  readonly icon = input<string | null>(null);
  readonly tone = input<KmPillTone>('neutral');
  readonly subtitle = input<string | null>(null);
  readonly trendLabel = input<string | null>(null);
  readonly trendTone = input<KmPillTone>('neutral');

  protected readonly iconToneClass = computed(() => `km-kpi-card__icon--${this.tone()}`);
}
