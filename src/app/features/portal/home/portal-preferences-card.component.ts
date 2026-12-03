import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { SkeletonModule } from 'primeng/skeleton';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { finalize } from 'rxjs';
import { parseProblemDetail } from '../../../core/api/problem-detail.util';
import { PortalAuthStore } from '../../../core/portal-auth/portal-auth.store';
import { KmStatusPillComponent } from '../../../shared/components/status-pill/km-status-pill.component';
import { PortalService } from '../portal.service';

@Component({
  selector: 'km-portal-preferences-card',
  imports: [DatePipe, FormsModule, SkeletonModule, ToggleSwitchModule, KmStatusPillComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .km-pref-card {
      display: flex;
      flex-direction: column;
      gap: 0.875rem;
    }

    .km-pref-card__head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
    }

    .km-pref-card__title-group {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
    }

    .km-pref-card__icon {
      color: var(--km-text-secondary);
      font-size: 1rem;
    }

    .km-pref-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      padding: 0.875rem 1rem;
      border-radius: var(--km-radius-md);
      border: 1px solid var(--km-border-subtle);
      background: var(--km-bg-canvas);
      cursor: pointer;
    }

    .km-pref-row--disabled {
      opacity: 0.7;
      cursor: not-allowed;
    }

    .km-pref-row__copy {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      font-size: 0.875rem;
      color: var(--km-text-primary);
    }

    .km-pref-row__desc {
      margin: 0;
      font-size: 0.8125rem;
      line-height: 1.45;
      color: var(--km-text-secondary);
    }

    .km-pref-row__meta {
      font-size: 0.75rem;
      color: var(--km-text-muted);
    }

    .km-pref-error {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.625rem 0.75rem;
      border-radius: var(--km-radius-md);
      border: 1px solid var(--km-status-danger-border);
      background: var(--km-status-danger-bg);
      color: var(--km-status-danger-text);
      font-size: 0.8125rem;
    }
  `,
  template: `
    <section
      id="notificacoes"
      class="km-card km-pref-card"
      aria-label="Preferências de notificações por WhatsApp"
    >
      <div class="km-pref-card__head">
        <div class="km-pref-card__title-group">
          <i class="pi pi-whatsapp km-pref-card__icon" aria-hidden="true"></i>
          <h2 class="km-section-title">Notificações por WhatsApp</h2>
        </div>

        @if (!profileLoading()) {
          <km-status-pill
            [label]="enabled() ? 'Ativadas' : 'Desativadas'"
            [tone]="enabled() ? 'success' : 'neutral'"
          />
        }
      </div>

      @if (profileLoading()) {
        <p-skeleton width="100%" height="4.25rem" borderRadius="8px" />
      } @else {
        <label
          class="km-pref-row"
          [class.km-pref-row--disabled]="saving()"
          for="portal-whatsapp-toggle"
        >
          <div class="km-pref-row__copy">
            <strong>Receber avisos automáticos por WhatsApp</strong>
            <p class="km-pref-row__desc">
              As mensagens são enviadas automaticamente pelo KitnetManager em modo somente envio
              (sem resposta) para lembretes de vencimento, confirmações de pagamento e avisos de
              atraso. Você pode desativar a qualquer momento.
            </p>
            @if (optInAt(); as timestamp) {
              <span class="km-pref-row__meta km-numeric">
                Último consentimento registrado em {{ timestamp | date: 'dd/MM/yyyy HH:mm' }}
              </span>
            }
          </div>

          <p-toggleswitch
            inputId="portal-whatsapp-toggle"
            [ngModel]="enabled()"
            [disabled]="saving() || portalAuthStore.mustChangePassword()"
            (ngModelChange)="onToggleChange($event)"
          />
        </label>

        @if (errorMessage(); as error) {
          <div class="km-pref-error" role="alert">
            <i class="pi pi-exclamation-circle" aria-hidden="true"></i>
            <span>{{ error }}</span>
          </div>
        }
      }
    </section>
  `,
})
export class PortalPreferencesCardComponent {
  private readonly portalService = inject(PortalService);
  protected readonly portalAuthStore = inject(PortalAuthStore);
  private readonly messageService = inject(MessageService);
  private readonly router = inject(Router);

  protected readonly enabled = signal(true);
  protected readonly optInAt = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly profileLoading = computed(
    () => this.portalAuthStore.tenantProfile()?.whatsappNotificationsEnabled === null
  );

  constructor() {
    effect(() => {
      const pref = this.portalAuthStore.tenantProfile()?.whatsappNotificationsEnabled;
      if (typeof pref === 'boolean') {
        this.enabled.set(pref);
      }
    });
  }

  protected onToggleChange(nextValue: boolean): void {
    if (this.saving() || this.portalAuthStore.mustChangePassword()) {
      return;
    }

    const previousValue = this.enabled();
    this.enabled.set(nextValue);
    this.saving.set(true);
    this.errorMessage.set(null);

    this.portalService
      .updatePreferences({ whatsapp_notifications_enabled: nextValue })
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: (res) => {
          this.enabled.set(res.whatsapp_notifications_enabled);
          this.optInAt.set(res.whatsapp_opt_in_at ?? null);
          this.portalAuthStore.setWhatsappNotificationsEnabled(res.whatsapp_notifications_enabled);
          this.messageService.add({
            severity: 'success',
            summary: res.whatsapp_notifications_enabled
              ? 'Notificações ativadas'
              : 'Notificações desativadas',
            detail: res.whatsapp_notifications_enabled
              ? 'Você receberá avisos automáticos por WhatsApp sobre suas faturas.'
              : 'Você não receberá mais avisos automáticos por WhatsApp.',
          });
        },
        error: (err: unknown) => {
          this.enabled.set(previousValue);
          const problem = parseProblemDetail(err);

          if (problem.status === 401) {
            this.portalAuthStore.clearSession();
            void this.router.navigateByUrl('/portal/login');
            return;
          }

          if (problem.status === 403 && problem.type?.includes('password-change-required')) {
            this.portalAuthStore.markPasswordChangeRequired();
            void this.router.navigateByUrl('/portal/change-password');
            return;
          }

          if (problem.status === 429) {
            this.errorMessage.set(
              'Muitas tentativas em pouco tempo. Aguarde alguns instantes e tente novamente.'
            );
            return;
          }

          this.errorMessage.set(problem.detail);
        },
      });
  }
}
