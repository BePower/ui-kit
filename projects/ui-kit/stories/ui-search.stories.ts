import { type Meta, moduleMetadata, type StoryObj } from '@storybook/angular-vite';

import { UISearch } from '../src/lib/components/search/ui-search';

const meta = {
  title: 'Components/Search',
  component: UISearch,
  tags: ['autodocs'],
  decorators: [moduleMetadata({ imports: [UISearch] })],
  parameters: { layout: 'padded' },
  argTypes: {
    context: { control: 'select', options: ['entry', 'search-page'] },
  },
  args: {
    context: 'entry',
    placeholder: 'Dove vuoi ricaricare?',
    ariaLabel: 'Cerca una località',
    clearLabel: 'Cancella ricerca',
    closeLabel: 'Chiudi ricerca',
    disabled: false,
    invalid: false,
    value: '',
  },
  render: (args) => ({
    props: args,
    template: `
      <ui-search
        style="display: block; inline-size: 100%"
        [context]="context"
        [placeholder]="placeholder"
        [ariaLabel]="ariaLabel"
        [clearLabel]="clearLabel"
        [closeLabel]="closeLabel"
        [errorText]="errorText"
        [invalid]="invalid"
        [disabled]="disabled"
        [(value)]="value"
      ></ui-search>
    `,
  }),
} satisfies Meta<UISearch>;

export default meta;
type Story = StoryObj<UISearch>;

export const Entry: Story = {};

// Pressing (entry): press and hold the field. Same as Default, only the fill turns Background/Grey.
// It is the :active state, so it cannot be frozen in a static story. There is no hover state.
export const Pressing: Story = {
  parameters: {
    docs: { description: { story: 'Press and hold the field to see the Pressing fill.' } },
  },
};

export const Filled: Story = { args: { value: 'Milano' } };

export const Error: Story = {
  args: { value: 'Xyz', errorText: 'Inserisci una località valida.' },
};

export const Disabled: Story = { args: { disabled: true } };

export const DisabledWithValue: Story = { args: { disabled: true, value: 'Milano' } };

// Focus=On: moves focus into the field so the 2px ring shows, outside the field in both contexts.
const focusField: Story['play'] = ({ canvasElement }) => {
  canvasElement.querySelector('ui-search')?.shadowRoot?.querySelector('input')?.focus();
};

export const Focused: Story = { play: focusField };

export const SearchPageFocused: Story = { args: { context: 'search-page' }, play: focusField };

export const SearchPageDisabled: Story = { args: { context: 'search-page', disabled: true } };

export const SearchPage: Story = { args: { context: 'search-page' } };

// Typing: text in Default Grey, caret, and the clear button (filled disc with a white cross) inside the field.
export const SearchPageTyping: Story = {
  args: { context: 'search-page', value: 'Via' },
  play: focusField,
};

// Keyboard focus on the close button: 2px ring 4px outside the 48x48 tappable area (56x56).
export const SearchPageCloseFocused: Story = {
  args: { context: 'search-page' },
  play: ({ canvasElement }) => {
    canvasElement
      .querySelector('ui-search')
      ?.shadowRoot?.querySelector<HTMLButtonElement>('.close')
      ?.focus();
  },
};

// Keyboard focus on the clear button: 2px ring 4px outside its 24x24 tappable area (32x32).
export const SearchPageClearFocused: Story = {
  args: { context: 'search-page', value: 'Via' },
  play: ({ canvasElement }) => {
    canvasElement
      .querySelector('ui-search')
      ?.shadowRoot?.querySelector<HTMLButtonElement>('.clear')
      ?.focus();
  },
};
