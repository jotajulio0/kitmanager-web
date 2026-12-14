import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SkeletonModule } from 'primeng/skeleton';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { finalize } from 'rxjs';
import {
  OrganizationProfileResponse,
  UpdateOrganizationProfileRequest,
} from '../../core/api/api-types';
import { ParsedProblemDetail, parseProblemDetail } from '../../core/api/problem-detail.util';
import { ViaCepService } from '../../core/api/viacep.service';
import { digitsOnly } from '../../core/utils/document.util';
import { CpfCnpjPipe } from '../../shared/pipes/cpf-cnpj.pipe';
import { SettingsService } from './settings.service';

const MAX_LOGO_BYTES = 2 * 1024 * 1024;

@Component({
  selector: 'km-company-settings',
  imports: [
    ReactiveFormsModule,
    ButtonModule,
    InputTextModule,
    SkeletonModule,
    ToggleSwitchModule,
    CpfCnpjPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .km-company-grid {
      display: grid;
      grid-template-columns: minmax(0, 2fr) minmax(260px, 1fr);
      gap: 1.25rem;
      align-items: start;
    }

    @media (max-width: 960px) {
      .km-company-grid {
        grid-template-columns: 1fr;
      }
    }

    .km-form-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0.95rem;
    }

    @media (max-width: 640px) {
      .km-form-grid {
        grid-template-columns: 1fr;
      }
    }

    .km-span-2 {
      grid-column: span 2;
    }

    @media (max-width: 640px) {
      .km-span-2 {
        grid-column: span 1;
      }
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

    .km-toggle-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      padding: 0.75rem 0.9rem;
      border: 1px solid var(--km-border-subtle);
      border-radius: var(--km-radius-md);
      background: var(--km-bg-subtle);
    }

    .km-toggle-row__title {
      font-size: 0.875rem;
      font-weight: 600;
      color: var(--km-text-primary);
    }

    .km-toggle-row__desc {
      font-size: 0.78rem;
      color: var(--km-text-secondary);
      margin-top: 0.15rem;
    }

    .km-logo-box {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 1rem;
      text-align: center;
    }

    .km-logo-preview {
      width: 100%;
      max-width: 240px;
      height: 110px;
      border-radius: var(--km-radius-md);
      border: 1px dashed var(--km-border-subtle);
      background: var(--km-bg-subtle);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 0.75rem;
      overflow: hidden;
    }

    .km-logo-preview img {
      max-width: 100%;
      max-height: 100%;
      object-fit: contain;
    }

    .km-inline-error {
      padding: 0.75rem 0.9rem;
      border-radius: var(--km-radius-md);
      background: #fef2f2;
      border: 1px solid #fecaca;
      color: #991b1b;
      font-size: 0.84rem;
      margin-bottom: 1rem;
    }

    .km-full {
      width: 100%;
    }
  `,
  template: `
    @if (loading()) {
      <div class="km-card">
        <p-skeleton width="40%" height="1.5rem" />
        <p-skeleton width="100%" height="14rem" styleClass="mt-3" />
      </div>
    } @else {
      <div class="km-company-grid">
        <section class="km-card">
          <h2 class="km-section-title" style="margin-top: 0">Dados da Empresa / Locador</h2>
          <p class="km-page-subtitle" style="margin-bottom: 1.15rem">
            Essas informações aparecem automaticamente no cabeçalho dos contratos de locação, aditivos e recibos de pagamento em PDF.
          </p>

          @if (serverError(); as err) {
            <div class="km-inline-error" role="alert">
              <strong>{{ err.title }}</strong> — {{ err.detail }}
            </div>
          }

          <form class="km-form-grid" [formGroup]="form" (ngSubmit)="saveProfile()" novalidate>
            <div class="km-field km-span-2">
              <label class="km-field__label" for="org-name">Razão Social / Nome do Locador *</label>
              <input id="org-name" pInputText type="text" class="km-full" formControlName="name" />
            </div>

            <div class="km-field">
              <label class="km-field__label">CPF / CNPJ cadastrado</label>
              <input
                pInputText
                type="text"
                class="km-full km-numeric"
                [value]="(profile()?.document ?? '') | cpfCnpj"
                [disabled]="true"
              />
            </div>

            <div class="km-field">
              <label class="km-field__label" for="org-creci">CRECI (opcional)</label>
              <input
                id="org-creci"
                pInputText
                type="text"
                class="km-full"
                placeholder="Ex.: CRECI-SP 123456-F"
                formControlName="creci"
              />
            </div>

            <div class="km-field">
              <label class="km-field__label" for="org-email">E-mail comercial</label>
              <input id="org-email" pInputText type="email" class="km-full" formControlName="email" />
            </div>

            <div class="km-field">
              <label class="km-field__label" for="org-phone">Telefone / WhatsApp comercial</label>
              <input
                id="org-phone"
                pInputText
                type="text"
                class="km-full"
                placeholder="(11) 99999-9999"
                formControlName="phone"
              />
            </div>

            <div class="km-field">
              <label class="km-field__label" for="org-cep">CEP</label>
              <input
                id="org-cep"
                pInputText
                type="text"
                inputmode="numeric"
                class="km-full km-numeric"
                placeholder="01001-000"
                formControlName="zip_code"
                (blur)="lookupCep()"
              />
            </div>

            <div class="km-field">
              <label class="km-field__label" for="org-street">Logradouro</label>
              <input id="org-street" pInputText type="text" class="km-full" formControlName="street" />
            </div>

            <div class="km-field">
              <label class="km-field__label" for="org-number">Número</label>
              <input id="org-number" pInputText type="text" class="km-full" formControlName="number" />
            </div>

            <div class="km-field">
              <label class="km-field__label" for="org-complement">Complemento</label>
              <input
                id="org-complement"
                pInputText
                type="text"
                class="km-full"
                formControlName="complement"
              />
            </div>

            <div class="km-field">
              <label class="km-field__label" for="org-neighborhood">Bairro</label>
              <input
                id="org-neighborhood"
                pInputText
                type="text"
                class="km-full"
                formControlName="neighborhood"
              />
            </div>

            <div class="km-field">
              <label class="km-field__label" for="org-city">Cidade</label>
              <input id="org-city" pInputText type="text" class="km-full" formControlName="city" />
            </div>

            <div class="km-field">
              <label class="km-field__label" for="org-state">UF</label>
              <input
                id="org-state"
                pInputText
                type="text"
                maxlength="2"
                class="km-full"
                placeholder="SP"
                formControlName="state"
              />
            </div>

            <div class="km-span-2 km-toggle-row">
              <div>
                <div class="km-toggle-row__title">Exibir logotipo nos documentos PDF</div>
                <div class="km-toggle-row__desc">
                  Inclui a marca da sua empresa no topo dos contratos, termos aditivos e recibos.
                </div>
              </div>
              <p-toggleswitch formControlName="show_logo_in_documents" />
            </div>

            <div class="km-span-2 km-toggle-row">
              <div>
                <div class="km-toggle-row__title">Ocultar telefone e e-mail do locador no contrato</div>
                <div class="km-toggle-row__desc">
                  Mantém apenas nome/razão social, CPF/CNPJ, CRECI e endereço na qualificação contratual.
                </div>
              </div>
              <p-toggleswitch formControlName="hide_contact_in_contract" />
            </div>

            <div class="km-span-2" style="display: flex; justify-content: flex-end; margin-top: 0.35rem">
              <p-button
                type="submit"
                icon="pi pi-save"
                label="Salvar perfil da empresa"
                [loading]="saving()"
                [disabled]="saving()"
              />
            </div>
          </form>
        </section>

        <!-- Logo Upload Card -->
        <section class="km-card km-logo-box">
          <div>
            <h3 class="km-section-title" style="margin: 0">Logotipo da Marca</h3>
            <p class="km-page-subtitle" style="margin: 0.35rem 0 0">
              PNG ou JPEG até 2 MB. Ideal com fundo transparente ou branco.
            </p>
          </div>

          <div class="km-logo-preview">
            @if (logoUrl()) {
              <img [src]="logoUrl()" alt="Logotipo da organização" />
            } @else {
              <span style="font-size: 0.82rem; color: var(--km-text-muted)">
                Nenhum logotipo enviado
              </span>
            }
          </div>

          <input
            #logoInput
            type="file"
            accept="image/png,image/jpeg"
            style="display: none"
            (change)="onLogoSelected($event, logoInput)"
          />

          <div style="display: flex; flex-direction: column; gap: 0.6rem; width: 100%">
            <p-button
              type="button"
              icon="pi pi-upload"
              [label]="profile()?.has_logo ? 'Substituir logotipo' : 'Enviar logotipo'"
              [loading]="uploadingLogo()"
              [fluid]="true"
              (onClick)="logoInput.click()"
            />
            @if (profile()?.has_logo) {
              <p-button
                type="button"
                severity="danger"
                [outlined]="true"
                size="small"
                icon="pi pi-trash"
                label="Remover logotipo"
                [loading]="removingLogo()"
                [fluid]="true"
                (onClick)="removeLogo()"
              />
            }
          </div>
        </section>
      </div>
    }
  `,
})
export class CompanySettingsComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly settingsService = inject(SettingsService);
  private readonly viaCep = inject(ViaCepService);
  private readonly messageService = inject(MessageService);

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly uploadingLogo = signal(false);
  protected readonly removingLogo = signal(false);
  protected readonly profile = signal<OrganizationProfileResponse | null>(null);
  protected readonly logoUrl = signal<string | null>(null);
  protected readonly serverError = signal<ParsedProblemDetail | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(150)]],
    email: ['', [Validators.email]],
    phone: [''],
    creci: [''],
    zip_code: [''],
    street: [''],
    number: [''],
    complement: [''],
    neighborhood: [''],
    city: [''],
    state: ['', [Validators.maxLength(2)]],
    show_logo_in_documents: [true],
    hide_contact_in_contract: [false],
  });

  ngOnInit(): void {
    this.loadProfile();
  }

  protected loadProfile(): void {
    this.loading.set(true);
    this.settingsService
      .getOrganizationProfile()
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (res) => {
          this.applyProfile(res);
          if (res.has_logo) {
            this.loadLogoUrl();
          } else {
            this.logoUrl.set(null);
          }
        },
      });
  }

  protected lookupCep(): void {
    const digits = digitsOnly(this.form.controls.zip_code.value);
    if (digits.length !== 8) {
      return;
    }
    this.viaCep.lookup(digits).subscribe({
      next: (res) => {
        if (res.status !== 'found') {
          return;
        }
        const addr = res.address;
        this.form.patchValue({
          street: addr.street || this.form.controls.street.value,
          neighborhood: addr.neighborhood || this.form.controls.neighborhood.value,
          city: addr.city || this.form.controls.city.value,
          state: addr.state || this.form.controls.state.value,
        });
      },
    });
  }

  protected saveProfile(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    const opt = (v: string): string | null => {
      const trimmed = v.trim();
      return trimmed ? trimmed : null;
    };

    const payload: UpdateOrganizationProfileRequest = {
      name: raw.name.trim(),
      email: opt(raw.email),
      phone: opt(raw.phone),
      creci: opt(raw.creci),
      zip_code: opt(raw.zip_code),
      street: opt(raw.street),
      number: opt(raw.number),
      complement: opt(raw.complement),
      neighborhood: opt(raw.neighborhood),
      city: opt(raw.city),
      state: opt(raw.state)?.toUpperCase() ?? null,
      show_logo_in_documents: raw.show_logo_in_documents,
      hide_contact_in_contract: raw.hide_contact_in_contract,
    };

    this.saving.set(true);
    this.serverError.set(null);
    this.settingsService
      .updateOrganizationProfile(payload)
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: (updated) => {
          this.applyProfile(updated);
          this.messageService.add({
            severity: 'success',
            summary: 'Perfil atualizado',
            detail: 'Os dados da empresa foram salvos e já valem para os próximos PDFs.',
          });
        },
        error: (err: unknown) => {
          this.serverError.set(parseProblemDetail(err));
        },
      });
  }

  protected onLogoSelected(event: Event, inputEl: HTMLInputElement): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    inputEl.value = '';
    if (!file) {
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Arquivo muito grande',
        detail: 'O logotipo deve ter no máximo 2 MB.',
      });
      return;
    }

    this.uploadingLogo.set(true);
    this.settingsService
      .uploadOrganizationLogo(file)
      .pipe(finalize(() => this.uploadingLogo.set(false)))
      .subscribe({
        next: (updated) => {
          this.applyProfile(updated);
          this.loadLogoUrl();
          this.messageService.add({
            severity: 'success',
            summary: 'Logotipo atualizado',
            detail: 'Sua marca foi enviada com sucesso.',
          });
        },
        error: (err: unknown) => {
          const problem = parseProblemDetail(err);
          this.messageService.add({
            severity: 'error',
            summary: problem.title,
            detail: problem.detail,
          });
        },
      });
  }

  protected removeLogo(): void {
    this.removingLogo.set(true);
    this.settingsService
      .deleteOrganizationLogo()
      .pipe(finalize(() => this.removingLogo.set(false)))
      .subscribe({
        next: (updated) => {
          this.applyProfile(updated);
          this.logoUrl.set(null);
          this.messageService.add({
            severity: 'info',
            summary: 'Logotipo removido',
            detail: 'O logotipo foi removido dos documentos.',
          });
        },
      });
  }

  private applyProfile(res: OrganizationProfileResponse): void {
    this.profile.set(res);
    this.form.patchValue({
      name: res.name,
      email: res.email ?? '',
      phone: res.phone ?? '',
      creci: res.creci ?? '',
      zip_code: res.zip_code ?? '',
      street: res.street ?? '',
      number: res.number ?? '',
      complement: res.complement ?? '',
      neighborhood: res.neighborhood ?? '',
      city: res.city ?? '',
      state: res.state ?? '',
      show_logo_in_documents: res.show_logo_in_documents,
      hide_contact_in_contract: res.hide_contact_in_contract,
    });
  }

  private loadLogoUrl(): void {
    this.settingsService.getOrganizationLogoUrl().subscribe({
      next: (res) => this.logoUrl.set(res.url),
      error: () => this.logoUrl.set(null),
    });
  }
}
