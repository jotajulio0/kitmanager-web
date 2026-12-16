import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { PasswordModule } from 'primeng/password';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { finalize } from 'rxjs';
import { CreateOrgUserRequest, OrgUserResponse } from '../../core/api/api-types';
import { ParsedProblemDetail, parseProblemDetail } from '../../core/api/problem-detail.util';
import { AuthStore } from '../../core/auth/auth.store';
import { KmEmptyStateComponent } from '../../shared/components/empty-state/km-empty-state.component';
import { KmPaywallGateComponent } from '../../shared/components/paywall-gate/km-paywall-gate.component';
import { KmStatusPillComponent } from '../../shared/components/status-pill/km-status-pill.component';
import { SettingsService } from './settings.service';

@Component({
  selector: 'km-team-settings',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    ButtonModule,
    DialogModule,
    InputTextModule,
    PasswordModule,
    SelectModule,
    SkeletonModule,
    TableModule,
    KmEmptyStateComponent,
    KmPaywallGateComponent,
    KmStatusPillComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .km-team-header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      margin-bottom: 1rem;
    }
    .km-table-card {
      padding: 0;
      overflow: hidden;
    }
    .km-skeleton-stack {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      padding: 1.25rem;
    }
    .km-col-right {
      text-align: right;
    }
    .km-self-tag {
      font-size: 0.75rem;
      color: var(--km-text-muted);
    }
    .km-dialog-form {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    .km-field {
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
    }
    .km-field__label {
      font-size: 0.8125rem;
      font-weight: 500;
      color: var(--km-text-primary);
    }
    .km-field__error {
      font-size: 0.75rem;
      color: var(--km-status-danger-text);
    }
    .km-inline-error {
      padding: 0.75rem 0.875rem;
      border-radius: var(--km-radius-md);
      border: 1px solid var(--km-status-danger-border);
      background: var(--km-status-danger-bg);
      color: var(--km-status-danger-text);
      font-size: 0.8125rem;
      margin-bottom: 0.75rem;
    }
    .km-inline-error__list {
      margin: 0.375rem 0 0 1.25rem;
      padding: 0;
    }
    .km-full {
      width: 100%;
    }
  `,
  template: `
    <km-paywall-gate
      feature="team_invite"
      title="Gestão de Equipe exclusiva para assinantes"
      description="Adicione gerentes e visualizadores com permissões granulares para colaborar na administração dos seus empreendimentos."
    >
    <div class="km-team-header">
      <div>
        <h2 class="km-section-title">Membros da Organização</h2>
        <p class="km-page-subtitle">
          Controle quem pode gerenciar contratos, faturas ou apenas consultar indicadores.
        </p>
      </div>
      <p-button
        type="button"
        icon="pi pi-user-plus"
        label="Convidar / Adicionar Membro"
        (onClick)="openInviteDialog()"
      />
    </div>

    <section class="km-card km-table-card">
      @if (loading()) {
        <div class="km-skeleton-stack">
          @for (item of [1, 2, 3]; track item) {
            <p-skeleton width="100%" height="2.5rem" />
          }
        </div>
      } @else if (users().length === 0) {
        <km-empty-state
          icon="pi pi-users"
          title="Nenhum membro encontrado"
          description="Adicione gerentes ou visualizadores para colaborar na sua carteira."
        />
      } @else {
        <p-table [value]="users()" [rowHover]="true">
          <ng-template #header>
            <tr>
              <th>Nome</th>
              <th>E-mail</th>
              <th>Perfil</th>
              <th>Status</th>
              <th>Criado em</th>
              <th class="km-col-right">Ações</th>
            </tr>
          </ng-template>
          <ng-template #body let-member>
            <tr>
              <td><strong>{{ member.name }}</strong></td>
              <td>{{ member.email }}</td>
              <td><km-status-pill [status]="member.role" /></td>
              <td>
                <km-status-pill
                  [label]="member.is_active ? 'Ativo' : 'Desativado'"
                  [tone]="member.is_active ? 'success' : 'neutral'"
                />
              </td>
              <td class="km-numeric">{{ member.created_at | date: 'dd/MM/yyyy' }}</td>
              <td class="km-col-right">
                @if (isSelf(member)) {
                  <span class="km-self-tag">Sua conta</span>
                } @else if (member.is_active) {
                  <p-button
                    type="button"
                    severity="danger"
                    [outlined]="true"
                    size="small"
                    icon="pi pi-ban"
                    label="Desativar"
                    (onClick)="confirmDeactivate(member)"
                  />
                } @else {
                  <span class="km-self-tag">Revogado</span>
                }
              </td>
            </tr>
          </ng-template>
        </p-table>
      }
    </section>
    </km-paywall-gate>

    <p-dialog
      [visible]="dialogVisible()"
      (visibleChange)="dialogVisible.set($event)"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      header="Adicionar Membro da Equipe"
      [style]="{ width: '480px', maxWidth: '95vw' }"
    >
      @if (serverError(); as error) {
        <div class="km-inline-error" role="alert">
          <strong>{{ error.title }}</strong> — {{ error.detail }}
          @if (error.fieldErrors.length > 0) {
            <ul class="km-inline-error__list">
              @for (fe of error.fieldErrors; track fe.field + fe.message) {
                <li>{{ fe.message }}</li>
              }
            </ul>
          }
        </div>
      }

      <form class="km-dialog-form" [formGroup]="form" (ngSubmit)="onSubmit()" novalidate>
        <div class="km-field">
          <label class="km-field__label" for="team-name">Nome completo *</label>
          <input id="team-name" pInputText type="text" class="km-full" formControlName="name" />
          @if (form.controls.name.invalid && form.controls.name.touched) {
            <small class="km-field__error">Informe ao menos 2 caracteres.</small>
          }
        </div>

        <div class="km-field">
          <label class="km-field__label" for="team-email">E-mail *</label>
          <input
            id="team-email"
            pInputText
            type="email"
            class="km-full"
            placeholder="membro@empresa.com.br"
            formControlName="email"
          />
          @if (form.controls.email.invalid && form.controls.email.touched) {
            <small class="km-field__error">Informe um e-mail válido.</small>
          }
        </div>

        <div class="km-field">
          <label class="km-field__label" for="team-role">Perfil de acesso *</label>
          <p-select
            inputId="team-role"
            formControlName="role"
            [options]="roleOptions"
            optionLabel="label"
            optionValue="value"
            [fluid]="true"
            appendTo="body"
          />
        </div>

        <div class="km-field">
          <label class="km-field__label" for="team-password">Senha inicial *</label>
          <p-password
            inputId="team-password"
            formControlName="password"
            [toggleMask]="true"
            [fluid]="true"
            placeholder="Mínimo 8 caracteres"
            promptLabel="Crie uma senha forte"
            weakLabel="Fraca"
            mediumLabel="Média"
            strongLabel="Forte"
          />
          @if (form.controls.password.invalid && form.controls.password.touched) {
            <small class="km-field__error">A senha deve ter ao menos 8 caracteres.</small>
          }
        </div>

        <div class="km-actions-row">
          <p-button
            type="button"
            severity="secondary"
            label="Cancelar"
            (onClick)="dialogVisible.set(false)"
          />
          <p-button
            type="submit"
            label="Adicionar membro"
            icon="pi pi-check"
            [loading]="saving()"
            [disabled]="saving()"
          />
        </div>
      </form>
    </p-dialog>
  `,
})
export class TeamSettingsComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly settingsService = inject(SettingsService);
  private readonly authStore = inject(AuthStore);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly messageService = inject(MessageService);

  protected readonly loading = signal(true);
  protected readonly users = signal<OrgUserResponse[]>([]);
  protected readonly dialogVisible = signal(false);
  protected readonly saving = signal(false);
  protected readonly serverError = signal<ParsedProblemDetail | null>(null);

  protected readonly roleOptions: { label: string; value: 'MANAGER' | 'VIEWER' }[] = [
    { label: 'Gerente — Operação completa, exceto LGPD/Configurações', value: 'MANAGER' },
    { label: 'Visualizador — Somente leitura', value: 'VIEWER' },
  ];

  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(255)]],
    role: ['MANAGER' as 'MANAGER' | 'VIEWER', [Validators.required]],
    password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(128)]],
  });

  ngOnInit(): void {
    this.loadUsers();
  }

  protected loadUsers(): void {
    this.loading.set(true);
    this.settingsService
      .listUsers(100, 0)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (res) => this.users.set(res.data),
      });
  }

  protected isSelf(member: OrgUserResponse): boolean {
    return member.id === this.authStore.user()?.id;
  }

  protected openInviteDialog(): void {
    this.serverError.set(null);
    this.form.reset({ name: '', email: '', role: 'MANAGER', password: '' });
    this.dialogVisible.set(true);
  }

  protected onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    const payload: CreateOrgUserRequest = {
      name: raw.name.trim(),
      email: raw.email.trim(),
      role: raw.role,
      password: raw.password,
    };

    this.saving.set(true);
    this.serverError.set(null);

    this.settingsService
      .createUser(payload)
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: (created) => {
          this.users.update((list) => [...list, created]);
          this.dialogVisible.set(false);
          this.messageService.add({
            severity: 'success',
            summary: 'Membro adicionado',
            detail: `${created.name} agora possui acesso como ${this.roleLabel(created.role)}.`,
          });
        },
        error: (err: unknown) => {
          this.serverError.set(parseProblemDetail(err));
        },
      });
  }

  private roleLabel(role: OrgUserResponse['role']): string {
    switch (role) {
      case 'ADMIN':
        return 'Administrador';
      case 'MANAGER':
        return 'Gerente';
      case 'VIEWER':
        return 'Visualizador';
    }
  }

  protected confirmDeactivate(member: OrgUserResponse): void {
    if (this.isSelf(member)) {
      return;
    }
    this.confirmationService.confirm({
      header: 'Desativar membro',
      message: `Deseja desativar "${member.name}"? Todas as sessões e tokens de acesso ativos serão revogados imediatamente.`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Desativar',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => {
        this.settingsService.deactivateUser(member.id).subscribe({
          next: (updated) => {
            this.users.update((list) => list.map((u) => (u.id === updated.id ? updated : u)));
            this.messageService.add({
              severity: 'success',
              summary: 'Membro desativado',
              detail: `${updated.name} não possui mais acesso à organização.`,
            });
          },
        });
      },
    });
  }
}
