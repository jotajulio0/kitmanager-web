import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { KmPillTone } from '../status-pill/km-status-pill.component';

export interface KmSegmentedBarItem {
  label: string;
  value: number;
  tone?: KmPillTone;
  color?: string;
}

interface ComputedSegment extends KmSegmentedBarItem {
  percent: number;
  resolvedColor: string;
}

const TONE_COLORS: Readonly<Record<KmPillTone, string>> = {
  success: '#10b981',
  info: '#0ea5e9',
  warning: '#f59e0b',
  danger: '#ef4444',
  neutral: '#94a3b8',
};

@Component({
  selector: 'km-segmented-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './km-segmented-bar.component.scss',
  template: `
    <div class="km-segmented-bar">
      <div
        class="km-segmented-bar__track"
        role="img"
        [attr.aria-label]="ariaLabel()"
      >
        @for (segment of computedSegments(); track segment.label) {
          @if (segment.percent > 0) {
            <span
              class="km-segmented-bar__segment"
              [style.width.%]="segment.percent"
              [style.background-color]="segment.resolvedColor"
              [title]="segment.label + ': ' + segment.value"
            ></span>
          }
        }
      </div>

      @if (showLegend() && computedSegments().length > 0) {
        <ul class="km-segmented-bar__legend">
          @for (segment of computedSegments(); track segment.label) {
            <li class="km-segmented-bar__legend-item">
              <span
                class="km-segmented-bar__dot"
                [style.background-color]="segment.resolvedColor"
                aria-hidden="true"
              ></span>
              <span class="km-segmented-bar__legend-label">{{ segment.label }}</span>
              <strong class="km-segmented-bar__legend-value km-numeric">{{ segment.value }}</strong>
            </li>
          }
        </ul>
      }
    </div>
  `,
})
export class KmSegmentedBarComponent {
  readonly segments = input.required<readonly KmSegmentedBarItem[]>();
  readonly showLegend = input<boolean>(true);
  readonly ariaLabel = input<string>('Distribuição proporcional');

  protected readonly computedSegments = computed<readonly ComputedSegment[]>(() => {
    const items = this.segments();
    const total = items.reduce((acc, item) => acc + Math.max(0, item.value), 0);

    return items.map((item) => {
      const safeValue = Math.max(0, item.value);
      const percent = total > 0 ? (safeValue / total) * 100 : 0;
      const resolvedColor = item.color ?? TONE_COLORS[item.tone ?? 'neutral'];

      return {
        ...item,
        value: safeValue,
        percent,
        resolvedColor,
      };
    });
  });
}
