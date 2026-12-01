import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { KmEmptyStateComponent } from '../../../shared/components/empty-state/km-empty-state.component';

@Component({
  selector: 'km-portal-placeholder-page',
  imports: [KmEmptyStateComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="km-card">
      <km-empty-state [icon]="icon" [title]="heading" [description]="description" />
    </section>
  `,
})
export class PortalPlaceholderPageComponent {
  private readonly route = inject(ActivatedRoute);

  protected readonly icon = (this.route.snapshot.data['icon'] as string | undefined) ?? 'pi pi-home';
  protected readonly heading =
    (this.route.snapshot.data['heading'] as string | undefined) ?? 'Portal do Inquilino';
  protected readonly description =
    (this.route.snapshot.data['description'] as string | undefined) ??
    'Esta área do Portal do Inquilino estará disponível em breve.';
}
