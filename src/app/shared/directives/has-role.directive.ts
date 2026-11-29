import { Directive, TemplateRef, ViewContainerRef, effect, inject, input } from '@angular/core';
import { UserRole } from '../../core/api/api-types';
import { AuthStore } from '../../core/auth/auth.store';

@Directive({
  selector: '[kmHasRole]',
})
export class HasRoleDirective {
  private readonly templateRef = inject(TemplateRef<unknown>);
  private readonly viewContainer = inject(ViewContainerRef);
  private readonly authStore = inject(AuthStore);

  readonly kmHasRole = input.required<UserRole | readonly UserRole[]>();

  private hasRendered = false;

  constructor() {
    effect(() => {
      const roles = this.kmHasRole();
      // Read user signal so the effect reacts whenever session state changes.
      this.authStore.user();
      const allowed = this.authStore.hasRole(roles);

      if (allowed && !this.hasRendered) {
        this.viewContainer.createEmbeddedView(this.templateRef);
        this.hasRendered = true;
      } else if (!allowed && this.hasRendered) {
        this.viewContainer.clear();
        this.hasRendered = false;
      }
    });
  }
}
