import { definePreset } from '@primeng/themes';
import Aura from '@primeng/themes/aura';

/**
 * KitnetManager Centralized PrimeNG Design System Preset
 *
 * Visual Aesthetic: Crisp White / Aura Noir Light Theme
 * - Off-white app canvas (#f8fafc) with pure white cards/panels (#ffffff)
 * - Subtle 1px solid #e2e8f0 borders and flat surfaces (no heavy drop shadows)
 * - High-contrast charcoal/black primary actions (#18181b / zinc-900) with white text
 * - Crisp white outlined secondary actions and circular dark active pagination buttons
 * - Dark mode ready via `.km-dark` selector in `providePrimeNG`
 *
 * Single source of truth: adjust global radius, padding, typography weights,
 * borders, or component color tokens here rather than overriding PrimeNG classes
 * inside feature components.
 */
export const KitManagerPreset = definePreset(Aura, {
  primitive: {
    borderRadius: {
      none: '0',
      xs: '2px',
      sm: '6px',
      md: '8px',
      lg: '10px',
      xl: '12px',
    },
  },
  semantic: {
    transitionDuration: '0.18s',
    primary: {
      50: '{zinc.50}',
      100: '{zinc.100}',
      200: '{zinc.200}',
      300: '{zinc.300}',
      400: '{zinc.400}',
      500: '{zinc.500}',
      600: '{zinc.600}',
      700: '{zinc.700}',
      800: '{zinc.800}',
      900: '{zinc.900}',
      950: '{zinc.950}',
    },
    formField: {
      paddingX: '0.75rem',
      paddingY: '0.5rem',
      borderRadius: '{border.radius.md}',
      sm: {
        fontSize: '0.8125rem',
        paddingX: '0.625rem',
        paddingY: '0.375rem',
      },
      lg: {
        fontSize: '1rem',
        paddingX: '0.875rem',
        paddingY: '0.625rem',
      },
      focusRing: {
        width: '2px',
        style: 'solid',
        color: 'var(--km-focus-ring, rgba(24, 24, 27, 0.14))',
        offset: '0px',
        shadow: 'none',
      },
    },
    content: {
      borderRadius: '{border.radius.xl}',
    },
    overlay: {
      select: {
        borderRadius: '{border.radius.lg}',
        shadow: '0 4px 12px rgba(15, 23, 42, 0.06)',
      },
      popover: {
        borderRadius: '{border.radius.lg}',
        padding: '0.75rem',
        shadow: '0 4px 12px rgba(15, 23, 42, 0.06)',
      },
      modal: {
        borderRadius: '{border.radius.xl}',
        padding: '1.25rem',
        shadow: '0 12px 28px rgba(15, 23, 42, 0.1)',
      },
      navigation: {
        shadow: '0 4px 12px rgba(15, 23, 42, 0.06)',
      },
    },
    colorScheme: {
      light: {
        surface: {
          0: '#ffffff',
          50: '#f8fafc',
          100: '#f1f5f9',
          200: '#e2e8f0',
          300: '#cbd5e1',
          400: '#94a3b8',
          500: '#64748b',
          600: '#475569',
          700: '#334155',
          800: '#1e293b',
          900: '#0f172a',
          950: '#020617',
        },
        primary: {
          color: '{zinc.900}',
          contrastColor: '#ffffff',
          hoverColor: '{zinc.800}',
          activeColor: '{zinc.950}',
        },
        highlight: {
          background: '{zinc.900}',
          focusBackground: '{zinc.800}',
          color: '#ffffff',
          focusColor: '#ffffff',
        },
        content: {
          background: '{surface.0}',
          hoverBackground: '{surface.50}',
          borderColor: '{surface.200}',
          color: '{surface.900}',
          hoverColor: '{surface.950}',
        },
        text: {
          color: '{surface.900}',
          hoverColor: '{surface.950}',
          mutedColor: '{surface.500}',
          hoverMutedColor: '{surface.700}',
        },
        formField: {
          background: '{surface.0}',
          disabledBackground: '{surface.100}',
          filledBackground: '{surface.50}',
          filledHoverBackground: '{surface.100}',
          filledFocusBackground: '{surface.0}',
          borderColor: '{surface.200}',
          hoverBorderColor: '{surface.300}',
          focusBorderColor: '{zinc.900}',
          invalidBorderColor: '{red.500}',
          color: '{surface.900}',
          disabledColor: '{surface.400}',
          placeholderColor: '{surface.400}',
          invalidPlaceholderColor: '{red.500}',
          shadow: 'none',
        },
        list: {
          option: {
            focusBackground: '{surface.100}',
            selectedBackground: '{surface.100}',
            selectedFocusBackground: '{surface.200}',
            color: '{surface.800}',
            focusColor: '{surface.950}',
            selectedColor: '{zinc.900}',
            selectedFocusColor: '{zinc.950}',
          },
        },
        navigation: {
          item: {
            focusBackground: '{surface.100}',
            activeBackground: '{surface.100}',
            color: '{surface.700}',
            focusColor: '{surface.950}',
            activeColor: '{zinc.900}',
            icon: {
              color: '{surface.500}',
              focusColor: '{surface.900}',
              activeColor: '{zinc.900}',
            },
          },
        },
      },
      dark: {
        surface: {
          0: '#ffffff',
          50: '{zinc.50}',
          100: '{zinc.100}',
          200: '{zinc.200}',
          300: '{zinc.300}',
          400: '{zinc.400}',
          500: '{zinc.500}',
          600: '{zinc.600}',
          700: '{zinc.700}',
          800: '{zinc.800}',
          900: '{zinc.900}',
          950: '{zinc.950}',
        },
        primary: {
          color: '{zinc.50}',
          contrastColor: '{zinc.950}',
          hoverColor: '{zinc.200}',
          activeColor: '{zinc.300}',
        },
        highlight: {
          background: '{zinc.50}',
          focusBackground: '{zinc.200}',
          color: '{zinc.950}',
          focusColor: '{zinc.950}',
        },
        content: {
          background: '{zinc.900}',
          hoverBackground: '{zinc.800}',
          borderColor: '{zinc.800}',
          color: '{zinc.50}',
          hoverColor: '#ffffff',
        },
        text: {
          color: '{zinc.50}',
          hoverColor: '#ffffff',
          mutedColor: '{zinc.400}',
          hoverMutedColor: '{zinc.200}',
        },
        formField: {
          background: '{zinc.950}',
          disabledBackground: '{zinc.800}',
          filledBackground: '{zinc.900}',
          filledHoverBackground: '{zinc.800}',
          filledFocusBackground: '{zinc.950}',
          borderColor: '{zinc.700}',
          hoverBorderColor: '{zinc.600}',
          focusBorderColor: '{zinc.50}',
          invalidBorderColor: '{red.400}',
          color: '{zinc.50}',
          disabledColor: '{zinc.500}',
          placeholderColor: '{zinc.500}',
          invalidPlaceholderColor: '{red.300}',
          shadow: 'none',
        },
        list: {
          option: {
            focusBackground: '{zinc.800}',
            selectedBackground: '{zinc.800}',
            selectedFocusBackground: '{zinc.700}',
            color: '{zinc.200}',
            focusColor: '#ffffff',
            selectedColor: '#ffffff',
            selectedFocusColor: '#ffffff',
          },
        },
        navigation: {
          item: {
            focusBackground: '{zinc.800}',
            activeBackground: '{zinc.800}',
            color: '{zinc.200}',
            focusColor: '#ffffff',
            activeColor: '#ffffff',
            icon: {
              color: '{zinc.400}',
              focusColor: '#ffffff',
              activeColor: '#ffffff',
            },
          },
        },
      },
    },
  },
  components: {
    button: {
      root: {
        borderRadius: '{border.radius.md}',
        paddingX: '0.875rem',
        paddingY: '0.5rem',
        gap: '0.5rem',
        transitionDuration: '150ms',
        label: {
          fontWeight: '500',
        },
        raisedShadow: 'none',
        sm: {
          fontSize: '0.8125rem',
          paddingX: '0.75rem',
          paddingY: '0.375rem',
        },
        lg: {
          fontSize: '0.9375rem',
          paddingX: '1.125rem',
          paddingY: '0.625rem',
        },
      },
      colorScheme: {
        light: {
          root: {
            primary: {
              background: '{zinc.900}',
              hoverBackground: '{zinc.800}',
              activeBackground: '{zinc.950}',
              borderColor: '{zinc.900}',
              hoverBorderColor: '{zinc.800}',
              activeBorderColor: '{zinc.950}',
              color: '#ffffff',
              hoverColor: '#ffffff',
              activeColor: '#ffffff',
            },
            secondary: {
              background: '#ffffff',
              hoverBackground: '{surface.50}',
              activeBackground: '{surface.100}',
              borderColor: '{surface.200}',
              hoverBorderColor: '{surface.300}',
              activeBorderColor: '{surface.300}',
              color: '{surface.900}',
              hoverColor: '{surface.950}',
              activeColor: '{surface.950}',
            },
            danger: {
              background: '{red.600}',
              hoverBackground: '{red.700}',
              activeBackground: '{red.800}',
              borderColor: '{red.600}',
              hoverBorderColor: '{red.700}',
              activeBorderColor: '{red.800}',
              color: '#ffffff',
              hoverColor: '#ffffff',
              activeColor: '#ffffff',
            },
          },
          outlined: {
            primary: {
              hoverBackground: '{surface.50}',
              activeBackground: '{surface.100}',
              borderColor: '{surface.200}',
              color: '{zinc.900}',
            },
            secondary: {
              hoverBackground: '{surface.50}',
              activeBackground: '{surface.100}',
              borderColor: '{surface.200}',
              color: '{surface.700}',
            },
            danger: {
              hoverBackground: '{red.50}',
              activeBackground: '{red.100}',
              borderColor: '{red.200}',
              color: '{red.600}',
            },
          },
          text: {
            primary: {
              hoverBackground: '{surface.100}',
              activeBackground: '{surface.200}',
              color: '{zinc.900}',
            },
            secondary: {
              hoverBackground: '{surface.100}',
              activeBackground: '{surface.200}',
              color: '{surface.600}',
            },
          },
        },
        dark: {
          root: {
            primary: {
              background: '{zinc.50}',
              hoverBackground: '{zinc.200}',
              activeBackground: '{zinc.300}',
              borderColor: '{zinc.50}',
              hoverBorderColor: '{zinc.200}',
              activeBorderColor: '{zinc.300}',
              color: '{zinc.950}',
              hoverColor: '{zinc.950}',
              activeColor: '{zinc.950}',
            },
            secondary: {
              background: '{zinc.900}',
              hoverBackground: '{zinc.800}',
              activeBackground: '{zinc.700}',
              borderColor: '{zinc.700}',
              hoverBorderColor: '{zinc.600}',
              activeBorderColor: '{zinc.600}',
              color: '{zinc.100}',
              hoverColor: '#ffffff',
              activeColor: '#ffffff',
            },
            danger: {
              background: '{red.600}',
              hoverBackground: '{red.500}',
              activeBackground: '{red.700}',
              borderColor: '{red.600}',
              hoverBorderColor: '{red.500}',
              activeBorderColor: '{red.700}',
              color: '#ffffff',
              hoverColor: '#ffffff',
              activeColor: '#ffffff',
            },
          },
          outlined: {
            primary: {
              hoverBackground: '{zinc.800}',
              activeBackground: '{zinc.700}',
              borderColor: '{zinc.700}',
              color: '{zinc.50}',
            },
            secondary: {
              hoverBackground: '{zinc.800}',
              activeBackground: '{zinc.700}',
              borderColor: '{zinc.700}',
              color: '{zinc.200}',
            },
            danger: {
              hoverBackground: 'rgba(239, 68, 68, 0.14)',
              activeBackground: 'rgba(239, 68, 68, 0.22)',
              borderColor: 'rgba(239, 68, 68, 0.4)',
              color: '{red.300}',
            },
          },
          text: {
            primary: {
              hoverBackground: '{zinc.800}',
              activeBackground: '{zinc.700}',
              color: '{zinc.50}',
            },
            secondary: {
              hoverBackground: '{zinc.800}',
              activeBackground: '{zinc.700}',
              color: '{zinc.300}',
            },
          },
        },
      },
      css: `
        .p-button {
          transition:
            background-color 150ms ease,
            border-color 150ms ease,
            color 150ms ease,
            box-shadow 150ms ease,
            opacity 150ms ease;
        }
        .p-button:not(:disabled):active {
          opacity: 0.92;
        }
      `,
    },

    selectbutton: {
      root: {
        borderRadius: '{border.radius.lg}',
      },
      css: `
        .p-selectbutton {
          display: inline-flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 2px;
          width: fit-content;
          max-width: 100%;
          padding: 4px;
          background: var(--km-bg-subtle, #f1f5f9);
          border: 1px solid transparent;
          border-radius: 10px;
        }
        .p-selectbutton.p-selectbutton-fluid {
          width: 100%;
        }
        .p-selectbutton .p-togglebutton,
        .p-selectbutton .p-togglebutton:first-child,
        .p-selectbutton .p-togglebutton:last-child {
          background: transparent;
          border: 0;
          border-width: 0;
          padding: 0;
          border-radius: 8px;
          overflow: visible;
        }
        .p-selectbutton .p-togglebutton:not(:disabled):not(.p-togglebutton-checked):hover {
          background: var(--p-togglebutton-hover-background, rgba(15, 23, 42, 0.04));
          color: var(--km-text-primary, #0f172a);
        }
        .p-selectbutton .p-togglebutton.p-togglebutton-checked,
        .p-selectbutton .p-togglebutton.p-togglebutton-checked:hover {
          background: transparent;
        }
        .p-selectbutton .p-togglebutton .p-togglebutton-content {
          border-radius: 8px;
        }
        .p-selectbutton .p-togglebutton:focus-visible {
          outline: 2px solid var(--km-focus-ring, rgba(24, 24, 27, 0.16));
          outline-offset: -1px;
        }
      `,
    },

    togglebutton: {
      root: {
        padding: '0',
        borderRadius: '{border.radius.md}',
        gap: '0.375rem',
        fontWeight: '500',
        transitionDuration: '150ms',
        focusRing: {
          width: '2px',
          style: 'solid',
          color: 'var(--km-focus-ring, rgba(24, 24, 27, 0.16))',
          offset: '0px',
          shadow: 'none',
        },
        sm: {
          fontSize: '0.8125rem',
          padding: '0',
        },
        lg: {
          fontSize: '0.9375rem',
          padding: '0',
        },
      },
      content: {
        padding: '0.375rem 0.75rem',
        borderRadius: '{border.radius.md}',
        checkedShadow: '0 1px 2px rgba(15, 23, 42, 0.06)',
        sm: {
          padding: '0.25rem 0.625rem',
        },
        lg: {
          padding: '0.5rem 0.875rem',
        },
      },
      colorScheme: {
        light: {
          root: {
            background: 'transparent',
            hoverBackground: 'rgba(15, 23, 42, 0.04)',
            checkedBackground: 'transparent',
            borderColor: 'transparent',
            checkedBorderColor: 'transparent',
            color: '{surface.600}',
            hoverColor: '{surface.900}',
            checkedColor: '{surface.900}',
          },
          content: {
            checkedBackground: '#ffffff',
          },
          icon: {
            color: '{surface.500}',
            hoverColor: '{surface.900}',
            checkedColor: '{surface.900}',
          },
        },
        dark: {
          root: {
            background: 'transparent',
            hoverBackground: 'rgba(255, 255, 255, 0.06)',
            checkedBackground: 'transparent',
            borderColor: 'transparent',
            checkedBorderColor: 'transparent',
            color: '{zinc.400}',
            hoverColor: '{zinc.50}',
            checkedColor: '#ffffff',
          },
          content: {
            checkedBackground: '{zinc.800}',
          },
          icon: {
            color: '{zinc.400}',
            hoverColor: '{zinc.50}',
            checkedColor: '#ffffff',
          },
        },
      },
      css: `
        .p-togglebutton {
          font-size: 0.8125rem;
          line-height: 1.25;
          border: 0;
          transition:
            background-color 150ms ease,
            color 150ms ease,
            box-shadow 150ms ease;
        }
        .p-togglebutton-content {
          white-space: nowrap;
          border: 1px solid transparent;
          transition:
            background-color 150ms ease,
            color 150ms ease,
            border-color 150ms ease,
            box-shadow 150ms ease;
        }
        .p-togglebutton.p-togglebutton-checked {
          font-weight: 600;
        }
        .p-togglebutton.p-togglebutton-checked .p-togglebutton-content {
          border-color: var(--km-border-subtle, #e2e8f0);
        }
      `,
    },

    toggleswitch: {
      root: {
        width: '2.75rem',
        height: '1.5rem',
        borderRadius: '9999px',
        gap: '0.1875rem',
        borderWidth: '1px',
        borderColor: 'transparent',
        hoverBorderColor: 'transparent',
        checkedBorderColor: 'transparent',
        checkedHoverBorderColor: 'transparent',
        shadow: 'none',
        transitionDuration: '150ms',
        slideDuration: '180ms',
        focusRing: {
          width: '2px',
          style: 'solid',
          color: 'var(--km-focus-ring, rgba(24, 24, 27, 0.18))',
          offset: '2px',
          shadow: 'none',
        },
      },
      handle: {
        size: '1.125rem',
        borderRadius: '9999px',
      },
      colorScheme: {
        light: {
          root: {
            background: '{surface.300}',
            hoverBackground: '{surface.400}',
            checkedBackground: '{zinc.900}',
            checkedHoverBackground: '{zinc.800}',
            disabledBackground: '{surface.200}',
          },
          handle: {
            background: '#ffffff',
            hoverBackground: '#ffffff',
            checkedBackground: '#ffffff',
            checkedHoverBackground: '#ffffff',
            disabledBackground: '{surface.50}',
          },
        },
        dark: {
          root: {
            background: '{zinc.700}',
            hoverBackground: '{zinc.600}',
            checkedBackground: '{zinc.100}',
            checkedHoverBackground: '#ffffff',
            disabledBackground: '{zinc.800}',
          },
          handle: {
            background: '{zinc.200}',
            hoverBackground: '#ffffff',
            checkedBackground: '{zinc.950}',
            checkedHoverBackground: '{zinc.950}',
            disabledBackground: '{zinc.600}',
          },
        },
      },
      css: `
        .p-toggleswitch {
          position: relative;
          display: inline-flex;
          align-items: center;
          flex-shrink: 0;
          min-width: var(--p-toggleswitch-width, 2.75rem);
          min-height: var(--p-toggleswitch-height, 1.5rem);
          vertical-align: middle;
        }
        .p-toggleswitch-slider {
          display: block;
          width: 100%;
          height: 100%;
          box-sizing: border-box;
        }
        .p-toggleswitch-handle {
          box-shadow: 0 1px 2px rgba(15, 23, 42, 0.22);
        }
        .p-toggleswitch.p-disabled {
          opacity: 0.55;
          cursor: not-allowed;
        }
        .p-toggleswitch.p-disabled .p-toggleswitch-input,
        .p-toggleswitch.p-disabled .p-toggleswitch-slider {
          cursor: not-allowed;
        }
      `,
    },

    card: {
      root: {
        background: '{content.background}',
        borderRadius: '{border.radius.xl}',
        color: '{content.color}',
        shadow: 'none',
      },
      body: {
        padding: '1.25rem',
        gap: '0.75rem',
      },
      caption: {
        gap: '0.25rem',
      },
      title: {
        fontSize: '1.0625rem',
        fontWeight: '600',
      },
      subtitle: {
        color: '{text.muted.color}',
      },
      css: `
        .p-card {
          border: 1px solid var(--p-content-border-color);
        }
      `,
    },

    datatable: {
      root: {
        transitionDuration: '{transition.duration}',
      },
      header: {
        background: '{content.background}',
        borderColor: '{content.border.color}',
        color: '{content.color}',
        borderWidth: '0 0 1px 0',
        padding: '0.875rem 1.25rem',
      },
      headerCell: {
        background: '{surface.50}',
        hoverBackground: '{surface.100}',
        selectedBackground: '{surface.100}',
        borderColor: '{content.border.color}',
        color: '{text.muted.color}',
        hoverColor: '{text.color}',
        selectedColor: '{text.color}',
        padding: '0.75rem 1rem',
        gap: '0.375rem',
      },
      columnTitle: {
        fontWeight: '600',
      },
      row: {
        background: '{content.background}',
        hoverBackground: '{surface.50}',
        selectedBackground: '{surface.100}',
        color: '{content.color}',
        hoverColor: '{content.color}',
        selectedColor: '{content.color}',
      },
      bodyCell: {
        borderColor: '{content.border.color}',
        padding: '0.8125rem 1rem',
      },
      footerCell: {
        background: '{surface.50}',
        borderColor: '{content.border.color}',
        color: '{content.color}',
        padding: '0.75rem 1rem',
      },
      footer: {
        background: '{content.background}',
        borderColor: '{content.border.color}',
        color: '{text.muted.color}',
        borderWidth: '1px 0 0 0',
        padding: '0.75rem 1.25rem',
      },
      colorScheme: {
        dark: {
          headerCell: {
            background: '{zinc.950}',
            hoverBackground: '{zinc.800}',
            selectedBackground: '{zinc.800}',
          },
          row: {
            hoverBackground: '{zinc.800}',
            selectedBackground: '{zinc.800}',
          },
          footerCell: {
            background: '{zinc.950}',
          },
        },
      },
    },

    paginator: {
      root: {
        padding: '0.75rem 1rem',
        gap: '0.25rem',
        borderRadius: '{border.radius.md}',
        background: '{content.background}',
        color: '{content.color}',
      },
      navButton: {
        background: 'transparent',
        selectedBackground: '{primary.color}',
        color: '{text.muted.color}',
        hoverColor: '{text.color}',
        selectedColor: '{primary.contrast.color}',
        width: '2.125rem',
        height: '2.125rem',
        borderRadius: '50%',
      },
      currentPageReport: {
        color: '{text.muted.color}',
      },
      colorScheme: {
        light: {
          navButton: {
            hoverBackground: '{surface.100}',
          },
        },
        dark: {
          navButton: {
            hoverBackground: '{zinc.800}',
          },
        },
      },
    },

    inputtext: {
      root: {
        background: '{form.field.background}',
        disabledBackground: '{form.field.disabled.background}',
        borderColor: '{form.field.border.color}',
        hoverBorderColor: '{form.field.hover.border.color}',
        focusBorderColor: '{form.field.focus.border.color}',
        invalidBorderColor: '{form.field.invalid.border.color}',
        color: '{form.field.color}',
        placeholderColor: '{form.field.placeholder.color}',
        shadow: 'none',
        paddingX: '{form.field.padding.x}',
        paddingY: '{form.field.padding.y}',
        borderRadius: '{form.field.border.radius}',
      },
    },

    select: {
      root: {
        background: '{form.field.background}',
        disabledBackground: '{form.field.disabled.background}',
        borderColor: '{form.field.border.color}',
        hoverBorderColor: '{form.field.hover.border.color}',
        focusBorderColor: '{form.field.focus.border.color}',
        invalidBorderColor: '{form.field.invalid.border.color}',
        color: '{form.field.color}',
        placeholderColor: '{form.field.placeholder.color}',
        shadow: 'none',
        paddingX: '{form.field.padding.x}',
        paddingY: '{form.field.padding.y}',
        borderRadius: '{form.field.border.radius}',
      },
      overlay: {
        background: '{content.background}',
        borderColor: '{content.border.color}',
        borderRadius: '{overlay.select.border.radius}',
        color: '{content.color}',
        shadow: '{overlay.select.shadow}',
      },
      option: {
        padding: '0.5rem 0.75rem',
        borderRadius: '{border.radius.sm}',
      },
    },

    datepicker: {
      panel: {
        background: '{content.background}',
        borderColor: '{content.border.color}',
        color: '{content.color}',
        borderRadius: '{border.radius.lg}',
        shadow: '{overlay.popover.shadow}',
        padding: '0.875rem',
      },
      header: {
        background: '{content.background}',
        borderColor: '{content.border.color}',
        color: '{content.color}',
        padding: '0 0 0.5rem 0',
      },
      date: {
        selectedBackground: '{primary.color}',
        selectedColor: '{primary.contrast.color}',
        rangeSelectedColor: '{text.color}',
        width: '2.125rem',
        height: '2.125rem',
        borderRadius: '50%',
      },
      colorScheme: {
        light: {
          date: {
            hoverBackground: '{surface.100}',
            rangeSelectedBackground: '{surface.100}',
          },
        },
        dark: {
          date: {
            hoverBackground: '{zinc.800}',
            rangeSelectedBackground: '{zinc.800}',
          },
        },
      },
    },

    dialog: {
      root: {
        background: '{content.background}',
        borderColor: '{content.border.color}',
        color: '{content.color}',
        borderRadius: '{border.radius.xl}',
        shadow: '{overlay.modal.shadow}',
      },
      header: {
        padding: '1.25rem 1.5rem 0.75rem 1.5rem',
        gap: '0.5rem',
      },
      title: {
        fontSize: '1.125rem',
        fontWeight: '600',
      },
      content: {
        padding: '0.5rem 1.5rem 1.25rem 1.5rem',
      },
      footer: {
        padding: '0.75rem 1.5rem 1.25rem 1.5rem',
        gap: '0.5rem',
      },
    },

    drawer: {
      root: {
        background: '{content.background}',
        borderColor: '{content.border.color}',
        color: '{content.color}',
        shadow: '{overlay.modal.shadow}',
      },
      header: {
        padding: '1.25rem 1.5rem',
      },
      title: {
        fontSize: '1.125rem',
        fontWeight: '600',
      },
      content: {
        padding: '0 1.5rem 1.25rem 1.5rem',
      },
      footer: {
        padding: '1rem 1.5rem',
      },
    },

    tabs: {
      tablist: {
        borderWidth: '0 0 1px 0',
        background: 'transparent',
        borderColor: '{content.border.color}',
      },
      tab: {
        background: 'transparent',
        hoverBackground: 'transparent',
        activeBackground: 'transparent',
        borderWidth: '0 0 2px 0',
        borderColor: 'transparent',
        activeBorderColor: '{primary.color}',
        color: '{text.muted.color}',
        hoverColor: '{text.color}',
        activeColor: '{primary.color}',
        padding: '0.75rem 1rem',
        fontWeight: '500',
        gap: '0.5rem',
      },
      tabpanel: {
        background: 'transparent',
        color: '{content.color}',
        padding: '1rem 0 0 0',
      },
      activeBar: {
        height: '2px',
        bottom: '-1px',
        background: '{primary.color}',
      },
      colorScheme: {
        light: {
          tab: {
            hoverBorderColor: '{surface.300}',
          },
        },
        dark: {
          tab: {
            hoverBorderColor: '{zinc.600}',
          },
        },
      },
    },

    accordion: {
      panel: {
        borderWidth: '0 0 1px 0',
        borderColor: '{content.border.color}',
      },
      header: {
        color: '{text.color}',
        hoverColor: '{text.hover.color}',
        activeColor: '{text.color}',
        activeHoverColor: '{text.hover.color}',
        padding: '1rem 1.125rem',
        fontWeight: '600',
        background: '{content.background}',
        activeBackground: '{content.background}',
        borderColor: '{content.border.color}',
      },
      content: {
        background: '{content.background}',
        color: '{text.color}',
        borderColor: '{content.border.color}',
        padding: '0 1.125rem 1.125rem 1.125rem',
      },
      colorScheme: {
        light: {
          header: {
            hoverBackground: '{surface.50}',
            activeHoverBackground: '{surface.50}',
          },
        },
        dark: {
          header: {
            hoverBackground: '{zinc.800}',
            activeHoverBackground: '{zinc.800}',
          },
        },
      },
    },

    tag: {
      root: {
        fontSize: '0.75rem',
        fontWeight: '600',
        padding: '0.2rem 0.625rem',
        gap: '0.25rem',
        borderRadius: '9999px',
        roundedBorderRadius: '9999px',
      },
      icon: {
        size: '0.75rem',
      },
      colorScheme: {
        light: {
          primary: {
            background: '{zinc.900}',
            color: '#ffffff',
          },
          secondary: {
            background: '{surface.100}',
            color: '{surface.700}',
          },
          success: {
            background: '{emerald.50}',
            color: '{emerald.700}',
          },
          info: {
            background: '{sky.50}',
            color: '{sky.700}',
          },
          warn: {
            background: '{amber.50}',
            color: '{amber.800}',
          },
          danger: {
            background: '{red.50}',
            color: '{red.700}',
          },
          contrast: {
            background: '{zinc.950}',
            color: '#ffffff',
          },
        },
        dark: {
          primary: {
            background: '{zinc.100}',
            color: '{zinc.950}',
          },
          secondary: {
            background: '{zinc.800}',
            color: '{zinc.200}',
          },
          success: {
            background: 'color-mix(in srgb, {emerald.500}, transparent 82%)',
            color: '{emerald.300}',
          },
          info: {
            background: 'color-mix(in srgb, {sky.500}, transparent 82%)',
            color: '{sky.300}',
          },
          warn: {
            background: 'color-mix(in srgb, {amber.500}, transparent 82%)',
            color: '{amber.300}',
          },
          danger: {
            background: 'color-mix(in srgb, {red.500}, transparent 82%)',
            color: '{red.300}',
          },
          contrast: {
            background: '#ffffff',
            color: '{zinc.950}',
          },
        },
      },
    },

    toast: {
      root: {
        width: '24rem',
        borderRadius: '{border.radius.lg}',
        borderWidth: '1px',
      },
      content: {
        padding: '0.875rem 1rem',
        gap: '0.625rem',
      },
      summary: {
        fontWeight: '600',
        fontSize: '0.875rem',
      },
      detail: {
        fontWeight: '400',
        fontSize: '0.8125rem',
      },
      colorScheme: {
        light: {
          info: {
            background: '#ffffff',
            borderColor: '{sky.200}',
            color: '{sky.700}',
            detailColor: '{surface.700}',
            shadow: '0 4px 12px rgba(15, 23, 42, 0.06)',
          },
          success: {
            background: '#ffffff',
            borderColor: '{emerald.200}',
            color: '{emerald.700}',
            detailColor: '{surface.700}',
            shadow: '0 4px 12px rgba(15, 23, 42, 0.06)',
          },
          warn: {
            background: '#ffffff',
            borderColor: '{amber.200}',
            color: '{amber.800}',
            detailColor: '{surface.700}',
            shadow: '0 4px 12px rgba(15, 23, 42, 0.06)',
          },
          error: {
            background: '#ffffff',
            borderColor: '{red.200}',
            color: '{red.700}',
            detailColor: '{surface.700}',
            shadow: '0 4px 12px rgba(15, 23, 42, 0.06)',
          },
        },
        dark: {
          info: {
            background: '{zinc.900}',
            borderColor: 'rgba(14, 165, 233, 0.35)',
            color: '{sky.300}',
            detailColor: '{zinc.300}',
            shadow: '0 8px 24px rgba(0, 0, 0, 0.35)',
          },
          success: {
            background: '{zinc.900}',
            borderColor: 'rgba(16, 185, 129, 0.35)',
            color: '{emerald.300}',
            detailColor: '{zinc.300}',
            shadow: '0 8px 24px rgba(0, 0, 0, 0.35)',
          },
          warn: {
            background: '{zinc.900}',
            borderColor: 'rgba(245, 158, 11, 0.35)',
            color: '{amber.300}',
            detailColor: '{zinc.300}',
            shadow: '0 8px 24px rgba(0, 0, 0, 0.35)',
          },
          error: {
            background: '{zinc.900}',
            borderColor: 'rgba(239, 68, 68, 0.35)',
            color: '{red.300}',
            detailColor: '{zinc.300}',
            shadow: '0 8px 24px rgba(0, 0, 0, 0.35)',
          },
        },
      },
    },

    menu: {
      root: {
        background: '{content.background}',
        borderColor: '{content.border.color}',
        color: '{content.color}',
        borderRadius: '{border.radius.lg}',
        shadow: '{overlay.navigation.shadow}',
      },
      list: {
        padding: '0.375rem',
        gap: '0.125rem',
      },
      item: {
        padding: '0.5rem 0.75rem',
        borderRadius: '{border.radius.sm}',
        gap: '0.5rem',
      },
      submenuLabel: {
        padding: '0.5rem 0.75rem 0.25rem 0.75rem',
        fontWeight: '600',
        background: 'transparent',
        color: '{text.muted.color}',
      },
      separator: {
        borderColor: '{content.border.color}',
      },
      colorScheme: {
        light: {
          item: {
            focusBackground: '{surface.100}',
            color: '{surface.700}',
            focusColor: '{surface.950}',
            icon: {
              color: '{surface.500}',
              focusColor: '{surface.900}',
            },
          },
        },
        dark: {
          item: {
            focusBackground: '{zinc.800}',
            color: '{zinc.200}',
            focusColor: '#ffffff',
            icon: {
              color: '{zinc.400}',
              focusColor: '#ffffff',
            },
          },
        },
      },
    },
  },
});
