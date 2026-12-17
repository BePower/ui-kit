import { readFileSync } from 'node:fs';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { configureComponent, render, setInputs, shadow } from '../../../../../../testing/helpers';
import { UISearch } from './ui-search';

@Component({
  imports: [ReactiveFormsModule, UISearch],
  template: `<ui-search ariaLabel="Cerca" [formControl]="control"></ui-search>`,
})
class FormHost {
  control = new FormControl('Milano');
}

function type(root: ShadowRoot, text: string): HTMLInputElement {
  const input = root.querySelector('input')!;
  input.value = text;
  input.dispatchEvent(new Event('input'));
  return input;
}

const sizes = readFileSync('projects/ui-kit/src/lib/foundations/sizes.scss', 'utf8');
const scss = readFileSync('projects/ui-kit/src/lib/components/search/ui-search.scss', 'utf8');

describe('UISearch', () => {
  it('renders a named native search input with placeholder', () => {
    const fixture = render(UISearch, { ariaLabel: 'Cerca', placeholder: 'Dove?', name: 'q' });
    const input = shadow(fixture).querySelector('input')!;
    expect(input.type).toBe('search');
    expect(input.getAttribute('aria-label')).toBe('Cerca');
    expect(input.placeholder).toBe('Dove?');
    expect(input.name).toBe('q');
    expect(shadow(fixture).querySelector('.clear')).toBeNull();
    expect(shadow(fixture).querySelector('.close')).toBeNull();
  });

  it('accepts ariaLabelledby and rejects missing or blank names', () => {
    const fixture = render(UISearch, { ariaLabelledby: 'ext' });
    expect(shadow(fixture).querySelector('input')!.getAttribute('aria-labelledby')).toBe('ext');

    const bad = TestBed.createComponent(UISearch);
    setInputs(bad, { ariaLabel: ' ', ariaLabelledby: ' ' });
    expect(() => bad.detectChanges()).toThrow('[UISearch] ariaLabel');
  });

  it('tracks value, focus and blur, and emits search on Enter', () => {
    const fixture = render(UISearch, { ariaLabel: 'Cerca' });
    const root = shadow(fixture);
    const searched = vi.fn();
    const blurred = vi.fn();
    fixture.componentInstance.searched.subscribe(searched);
    fixture.componentInstance.blurred.subscribe(blurred);

    const input = root.querySelector('input')!;
    input.dispatchEvent(new FocusEvent('focus'));
    fixture.detectChanges();
    expect(fixture.nativeElement.classList.contains('focused')).toBe(true);

    type(root, 'Roma');
    fixture.detectChanges();
    expect(fixture.componentInstance.value()).toBe('Roma');
    expect(fixture.nativeElement.classList.contains('filled')).toBe(true);

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(searched).toHaveBeenCalledWith('Roma');

    input.dispatchEvent(new FocusEvent('blur'));
    fixture.detectChanges();
    expect(blurred).toHaveBeenCalled();
    expect(fixture.nativeElement.classList.contains('focused')).toBe(false);
  });

  it('shows a labelled clear button only when filled and clears with focus return', () => {
    const fixture = render(UISearch, { ariaLabel: 'Cerca', clearLabel: 'Cancella' });
    const root = shadow(fixture);
    const cleared = vi.fn();
    fixture.componentInstance.cleared.subscribe(cleared);
    expect(root.querySelector('.clear')).toBeNull();

    type(root, 'Roma');
    fixture.detectChanges();
    const clear = root.querySelector<HTMLButtonElement>('.clear')!;
    expect(clear.getAttribute('aria-label')).toBe('Cancella');

    clear.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.value()).toBe('');
    expect(root.querySelector('input')!.value).toBe('');
    expect(cleared).toHaveBeenCalled();
    expect(root.querySelector('.clear')).toBeNull();
  });

  it('does not render the clear button without a label or when disabled', () => {
    const fixture = render(UISearch, { ariaLabel: 'Cerca', value: 'x' });
    expect(shadow(fixture).querySelector('.clear')).toBeNull();
    setInputs(fixture, { clearLabel: 'Cancella', disabled: '' });
    fixture.detectChanges();
    expect(shadow(fixture).querySelector('.clear')).toBeNull();
  });

  it('renders the close button only in the search-page context with a label', () => {
    const fixture = render(UISearch, { ariaLabel: 'Cerca', closeLabel: 'Chiudi' });
    expect(shadow(fixture).querySelector('.close')).toBeNull();

    setInputs(fixture, { context: 'search-page' });
    fixture.detectChanges();
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    const close = shadow(fixture).querySelector<HTMLButtonElement>('.close')!;
    expect(close.getAttribute('aria-label')).toBe('Chiudi');
    expect(fixture.nativeElement.classList.contains('search-page')).toBe(true);
    close.click();
    expect(closed).toHaveBeenCalled();

    setInputs(fixture, { closeLabel: undefined });
    fixture.detectChanges();
    expect(shadow(fixture).querySelector('.close')).toBeNull();
  });

  it('shows the clear button inside the field in search-page while typing, and keeps text in the input', () => {
    const fixture = render(UISearch, {
      ariaLabel: 'Cerca',
      context: 'search-page',
      clearLabel: 'Cancella',
      closeLabel: 'Chiudi',
    });
    const root = shadow(fixture);
    expect(root.querySelector('.clear')).toBeNull();

    const input = type(root, 'Via');
    fixture.detectChanges();
    const clear = root.querySelector<HTMLButtonElement>('.clear')!;
    expect(fixture.nativeElement.classList.contains('filled')).toBe(true);
    expect(root.querySelector('.control')!.contains(clear)).toBe(true);
    expect(root.querySelector('.control')!.contains(root.querySelector('.close'))).toBe(false);
    expect(clear.querySelector('.clear-disc')).not.toBeNull();
    expect(clear.querySelector('.clear-cross')).not.toBeNull();
    expect(input.value).toBe('Via');

    clear.click();
    fixture.detectChanges();
    expect(input.value).toBe('');
    expect(root.querySelector('.clear')).toBeNull();
  });

  it('uses the native caret while typing: no fake caret or "|" in the value or DOM', () => {
    const fixture = render(UISearch, {
      ariaLabel: 'Cerca',
      context: 'search-page',
      clearLabel: 'Cancella',
      closeLabel: 'Chiudi',
    });
    const root = shadow(fixture);
    const input = type(root, 'Via');
    fixture.detectChanges();
    expect(input.value).toBe('Via');
    expect(input.value).not.toContain('|');
    expect(fixture.componentInstance.value()).not.toContain('|');
    expect(root.textContent).not.toContain('|');
    expect(root.querySelector('.caret, [class*="caret"]')).toBeNull();
    expect(root.querySelector('input')!.type).toBe('search');
  });

  it('makes the field 48px high with its content centered and no vertical padding', () => {
    expect(scss).toMatch(
      /\.control\s*\{[^}]*align-items:\s*center;[^}]*block-size:\s*sizes\.\$size-480;[^}]*padding:\s*0 sizes\.\$size-160;/,
    );
    expect(sizes).toMatch(/\$size-480:\s*rem\(48\);/);
    expect(scss).toMatch(/\.row\s*\{[^}]*align-items:\s*center;/);
  });

  it('sizes the tappable areas (close 48x48, clear 24x24) and keeps the 24 icons centered', () => {
    expect(scss).toMatch(
      /\.close\s*\{[^}]*block-size:\s*sizes\.\$size-480;[^}]*inline-size:\s*sizes\.\$size-480;/,
    );
    expect(scss).toMatch(
      /\.clear\s*\{[^}]*block-size:\s*sizes\.\$size-240;[^}]*inline-size:\s*sizes\.\$size-240;/,
    );
    expect(scss).toMatch(/button\s*\{[^}]*display:\s*inline-flex;[^}]*justify-content:\s*center;/);
    const fixture = render(UISearch, {
      ariaLabel: 'Cerca',
      context: 'search-page',
      closeLabel: 'Chiudi',
      clearLabel: 'Cancella',
      value: 'Via',
    });
    const root = shadow(fixture);
    expect(root.querySelector('.close ui-icon')!.getAttribute('size')).toBe('24');
    expect(root.querySelector('.clear svg')!.getAttribute('width')).toBe('24');
  });

  it('draws the focus ring outside the tappable area, 4px per side (close 56x56, clear 32x32)', () => {
    // 2px gap (outline-offset) + 2px outline: the outer edge is 4px outside, like the field ring.
    expect(scss).toMatch(
      /button:focus-visible\s*\{[^}]*outline:\s*sizes\.\$size-20 solid[^}]*outline-offset:\s*\$ring-gap;/,
    );
    expect(scss).not.toMatch(/\.close:focus-visible\s*\{[^}]*outline-offset/);
    expect(scss).toMatch(/\$ring-gap:\s*sizes\.\$size-20;/);
    expect(scss).toMatch(/\.control:has\(input:focus\)\s*\{[^}]*outline-offset:\s*\$ring-gap;/);
    expect(scss).not.toMatch(/outline-offset:\s*-/);
  });

  it('has no hover style and an entry-only pressing fill', () => {
    expect(scss).not.toContain(':hover');
    expect(scss).toMatch(/:not\(\.search-page[^)]*\)\) \.control:active\s*\{[^}]*background-grey/);
  });

  it('lets the close and clear buttons take keyboard focus', () => {
    const fixture = render(UISearch, {
      ariaLabel: 'Cerca',
      context: 'search-page',
      clearLabel: 'Cancella',
      closeLabel: 'Chiudi',
      value: 'Via',
    });
    const root = shadow(fixture);
    for (const selector of ['.close', '.clear']) {
      const button = root.querySelector<HTMLButtonElement>(selector)!;
      expect(button.tabIndex).toBe(0);
      button.focus();
      expect(root.activeElement).toBe(button);
    }
  });

  it('exposes error text as a linked alert and invalid state', () => {
    const fixture = render(UISearch, { ariaLabel: 'Cerca', errorText: 'Località non valida' });
    const root = shadow(fixture);
    const input = root.querySelector('input')!;
    const message = root.querySelector('.message')!;
    expect(message.getAttribute('role')).toBe('alert');
    expect(input.getAttribute('aria-describedby')).toBe(message.id);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(fixture.nativeElement.classList.contains('error')).toBe(true);
  });

  it('supports invalid without a message and the disabled input', () => {
    const fixture = render(UISearch, { ariaLabel: 'Cerca', invalid: '', disabled: '' });
    const input = shadow(fixture).querySelector('input')!;
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.hasAttribute('aria-describedby')).toBe(false);
    expect(shadow(fixture).querySelector('.message')).toBeNull();
    expect(input.disabled).toBe(true);
    expect(fixture.nativeElement.classList.contains('disabled')).toBe(true);
  });

  it('disables the close button with the field in the search-page context', () => {
    const fixture = render(UISearch, {
      ariaLabel: 'Cerca',
      context: 'search-page',
      closeLabel: 'Chiudi',
    });
    const close = () => shadow(fixture).querySelector<HTMLButtonElement>('.close')!;
    expect(close().disabled).toBe(false);
    setInputs(fixture, { disabled: '' });
    fixture.detectChanges();
    expect(close().disabled).toBe(true);
  });

  it('integrates with Angular Forms', () => {
    configureComponent(FormHost);
    const fixture = TestBed.createComponent(FormHost);
    fixture.detectChanges();
    const host = fixture.nativeElement.querySelector('ui-search') as HTMLElement;
    const root = host.shadowRoot!;
    const input = root.querySelector('input')!;
    expect(input.value).toBe('Milano');

    type(root, 'Torino');
    expect(fixture.componentInstance.control.value).toBe('Torino');
    input.dispatchEvent(new FocusEvent('blur'));
    expect(fixture.componentInstance.control.touched).toBe(true);

    fixture.componentInstance.control.setValue(null);
    fixture.detectChanges();
    expect(input.value).toBe('');
    fixture.componentInstance.control.setValue(5 as never);
    fixture.detectChanges();
    expect(input.value).toBe('5');

    fixture.componentInstance.control.disable();
    fixture.detectChanges();
    expect(input.disabled).toBe(true);
  });

  it('keeps ids unique across instances', () => {
    const first = render(UISearch, { ariaLabel: 'A' });
    const second = TestBed.createComponent(UISearch);
    setInputs(second, { ariaLabel: 'B' });
    second.detectChanges();
    expect(first.componentInstance.inputId).not.toBe(second.componentInstance.inputId);
  });

  it('clears and notifies Angular Forms', () => {
    configureComponent(FormHost);
    const fixture = TestBed.createComponent(FormHost);
    fixture.detectChanges();
    const search = fixture.debugElement.children[0].componentInstance as UISearch;
    search.onClear();
    expect(fixture.componentInstance.control.value).toBe('');
  });

  it('updates host classes when signals change under OnPush', () => {
    const fixture = render(UISearch, { ariaLabel: 'Cerca' });
    const host = fixture.nativeElement as HTMLElement;
    const has = (name: string) => host.classList.contains(name);
    expect(['search-page', 'filled', 'disabled', 'error'].some(has)).toBe(false);

    fixture.componentInstance.value.set('Roma');
    setInputs(fixture, { context: 'search-page', disabled: true, errorText: 'Errore' });
    fixture.detectChanges();
    expect(['search-page', 'filled', 'disabled', 'error'].every(has)).toBe(true);

    fixture.componentInstance.value.set('');
    setInputs(fixture, { context: 'entry', disabled: false, errorText: undefined });
    fixture.detectChanges();
    expect(['search-page', 'filled', 'disabled', 'error'].some(has)).toBe(false);
  });
});
