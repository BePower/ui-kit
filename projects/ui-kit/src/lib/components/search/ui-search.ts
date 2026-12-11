import type { ElementRef, OnInit } from '@angular/core';
import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  forwardRef,
  HostBinding,
  input,
  model,
  output,
  signal,
  viewChild,
  ViewEncapsulation,
} from '@angular/core';
import { type ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { UIIcon } from '../icon/ui-icon';

export type UISearchContext = 'entry' | 'search-page';

let nextId = 0;

@Component({
  selector: 'ui-search',
  standalone: true,
  imports: [UIIcon],
  template: `
    <div class="row">
      <div class="field">
        <div class="control">
          <ui-icon class="lens" name="lens" fill="no-fill" size="24"></ui-icon>
          <input
            #field
            type="search"
            enterkeyhint="search"
            autocomplete="off"
            [id]="inputId"
            [name]="name()"
            [value]="value()"
            [placeholder]="placeholder()"
            [disabled]="isDisabled()"
            [attr.aria-label]="ariaLabel()"
            [attr.aria-labelledby]="ariaLabelledby()"
            [attr.aria-describedby]="errorText() ? messageId : null"
            [attr.aria-invalid]="hasError() ? 'true' : null"
            (focus)="onFocus()"
            (blur)="onBlur($event)"
            (input)="onInput($event)"
            (keydown.enter)="onSearch()"
          />
          @if (showClear()) {
            <button
              class="clear"
              type="button"
              [attr.aria-label]="clearLabel()"
              (click)="onClear()"
            >
              <ui-icon name="close" fill="no-fill" size="16"></ui-icon>
            </button>
          }
        </div>

        @if (errorText()) {
          <div class="message" [id]="messageId" role="alert">{{ errorText() }}</div>
        }
      </div>

      @if (showClose()) {
        <button
          class="close"
          type="button"
          [attr.aria-label]="closeLabel()"
          (click)="closed.emit()"
        >
          <ui-icon name="close" fill="no-fill" size="24"></ui-icon>
        </button>
      }
    </div>
  `,
  styleUrl: 'ui-search.scss',
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => UISearch),
      multi: true,
    },
  ],
  encapsulation: ViewEncapsulation.ShadowDom,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UISearch implements ControlValueAccessor, OnInit {
  context = input<UISearchContext>('entry');
  placeholder = input('');
  errorText = input<string>();
  invalid = input(false, { transform: booleanAttribute });
  disabled = input(false, { transform: booleanAttribute });
  name = input('');
  ariaLabel = input<string>();
  ariaLabelledby = input<string>();
  /** Accessible name of the clear button; the button is rendered only when provided. */
  clearLabel = input<string>();
  /** Accessible name of the close button (`search-page` context); rendered only when provided. */
  closeLabel = input<string>();
  value = model('');
  searched = output<string>();
  cleared = output<void>();
  closed = output<void>();
  blurred = output<FocusEvent>();

  readonly inputId = `ui-search-${++nextId}`;
  readonly messageId = `${this.inputId}-message`;

  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');
  private readonly focused = signal(false);
  private readonly formDisabled = signal(false);
  private onChange: (value: string) => void = () => {};
  private onTouched: () => void = () => {};

  readonly isDisabled = computed(() => this.disabled() || this.formDisabled());
  readonly hasError = computed(() => this.invalid() || Boolean(this.errorText()));
  readonly showClear = computed(
    () => this.value().length > 0 && !this.isDisabled() && Boolean(this.clearLabel()?.trim()),
  );
  readonly showClose = computed(
    () => this.context() === 'search-page' && Boolean(this.closeLabel()?.trim()),
  );

  ngOnInit(): void {
    if (!this.ariaLabel()?.trim() && !this.ariaLabelledby()?.trim()) {
      throw new Error('[UISearch] ariaLabel or ariaLabelledby is required for an accessible name.');
    }
  }

  onFocus(): void {
    this.focused.set(true);
  }

  onBlur(event: FocusEvent): void {
    this.focused.set(false);
    this.onTouched();
    this.blurred.emit(event);
  }

  onInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.value.set(value);
    this.onChange(value);
  }

  onSearch(): void {
    this.searched.emit(this.value());
  }

  onClear(): void {
    this.value.set('');
    this.onChange('');
    this.cleared.emit();
    this.field().nativeElement.focus();
  }

  writeValue(value: unknown): void {
    this.value.set(value == null ? '' : String(value));
  }

  registerOnChange(callback: (value: string) => void): void {
    this.onChange = callback;
  }

  registerOnTouched(callback: () => void): void {
    this.onTouched = callback;
  }

  setDisabledState(disabled: boolean): void {
    this.formDisabled.set(disabled);
  }

  @HostBinding('class.search-page')
  get isSearchPage(): boolean {
    return this.context() === 'search-page';
  }

  @HostBinding('class.focused')
  get isFocused(): boolean {
    return this.focused();
  }

  @HostBinding('class.filled')
  get isFilled(): boolean {
    return this.value().length > 0;
  }

  @HostBinding('class.disabled')
  get hasDisabledState(): boolean {
    return this.isDisabled();
  }

  @HostBinding('class.error')
  get hasErrorState(): boolean {
    return this.hasError();
  }
}
