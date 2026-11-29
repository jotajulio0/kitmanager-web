import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { KmEmptyStateComponent } from '../../shared/components/empty-state/km-empty-state.component';
import { KmPageHeaderComponent } from '../../shared/components/page-header/km-page-header.component';

@Component({
  selector: 'km-section-placeholder',
  imports: [KmPageHeaderComponent, KmEmptyStateComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="km-page">
      <km-page-header [title]="title" [subtitle]="subtitle" />
      <km-empty-state
        [icon]="icon"
        [title]="title + ' pronto para integração'"
        description="A estrutura base do módulo e a navegação autenticada já estão configuradas."
      />
    </div>
  `,
})
export class SectionPlaceholderComponent {
  private readonly route = inject(ActivatedRoute);

  protected readonly title =
    (this.route.snapshot.data['sectionTitle'] as string | undefined) ?? 'Módulo';
  protected readonly subtitle =
    (this.route.snapshot.data['sectionSubtitle'] as string | undefined) ?? null;
  protected readonly icon =
    (this.route.snapshot.data['sectionIcon'] as string | undefined) ?? 'pi pi-th-large';
}
