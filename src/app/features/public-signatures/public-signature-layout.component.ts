import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { KmThemeToggleComponent } from '../../shared/components/theme-toggle/km-theme-toggle.component';

@Component({
  selector: 'km-public-signature-layout',
  imports: [RouterLink, KmThemeToggleComponent],
  template: `
    <div class="km-pub-shell">
      <header class="km-pub-header">
        <div class="km-pub-header__inner">
          <div class="km-pub-brand">
            <span class="km-pub-brand__mark" aria-hidden="true">
              <i class="pi pi-home"></i>
            </span>
            <div class="km-pub-brand__copy">
              <strong>KitnetManager</strong>
              <span>{{ subtitle() }}</span>
            </div>
          </div>

          <div class="km-pub-header__actions">
            <a class="km-pub-nav-link" routerLink="/verify">
              <i class="pi pi-shield" aria-hidden="true"></i>
              <span>Verificar Documento</span>
            </a>
            <km-theme-toggle />
          </div>
        </div>
      </header>

      <main class="km-pub-main">
        <div class="km-pub-container">
          <ng-content />
        </div>
      </main>

      <footer class="km-pub-footer">
        <div class="km-pub-footer__inner">
          <p class="km-pub-footer__legal">
            <strong>Assinatura Eletrônica Avançada</strong> — Em conformidade com a MP nº
            2.200-2/2001, Lei nº 14.063/2020 e art. 784, § 4º do Código de Processo Civil (CPC).
          </p>
          <p class="km-pub-footer__note">
            Integridade garantida por hash criptográfico SHA-256 e trilha de auditoria imutável.
          </p>
        </div>
      </footer>
    </div>
  `,
  styleUrl: './public-signature-layout.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PublicSignatureLayoutComponent {
  readonly subtitle = input<string>('Assinatura Eletrônica Avançada');
}
