# `ui-search`

Consumer-facing documentation for the `ui-search` component.

## Import

`ui-search` is a standalone Angular component.

```ts
import { Component } from '@angular/core';
import { UISearch } from '@bepower/ui-kit';

@Component({
  selector: 'app-example',
  standalone: true,
  imports: [UISearch],
  template: `<ui-search ariaLabel="Cerca una località" placeholder="Dove vuoi ricaricare?" />`,
})
export class ExampleComponent {}
```

## Basic usage

```html
<ui-search
  ariaLabel="Cerca una località"
  placeholder="Dove vuoi ricaricare?"
  clearLabel="Cancella ricerca"
  [(value)]="query"
  (searched)="search($event)"
></ui-search>
```

The component renders a native `<input type="search">` with a leading lens icon inside its Shadow
DOM. It implements `ControlValueAccessor`, so it works standalone and inside Angular forms.

## Contexts

| `context`       | Rendering                                                                      |
| --------------- | ------------------------------------------------------------------------------ |
| `'entry'`       | Field with optional error message below it (default).                          |
| `'search-page'` | Field plus a close button on its side, for a full search screen (e.g. header). |

## Accessible name

Provide `ariaLabel` or `ariaLabelledby`; otherwise the component throws at init. The clear and
close buttons are rendered only when `clearLabel` / `closeLabel` are provided, so they always have
an accessible name. The library does not embed any copy.

## Inputs

| Input            | Type                       | Default   | Notes                                                     |
| ---------------- | -------------------------- | --------- | --------------------------------------------------------- |
| `context`        | `'entry' \| 'search-page'` | `'entry'` | Layout context.                                           |
| `placeholder`    | `string`                   | `''`      | Placeholder text.                                         |
| `ariaLabel`      | `string \| undefined`      | -         | Accessible name (one of `ariaLabel`/`ariaLabelledby`).    |
| `ariaLabelledby` | `string \| undefined`      | -         | Id of an external labelling element.                      |
| `clearLabel`     | `string \| undefined`      | -         | Name of the clear button; shown only when filled.         |
| `closeLabel`     | `string \| undefined`      | -         | Name of the close button (`search-page` context only).    |
| `errorText`      | `string \| undefined`      | -         | Error message; sets error state, `role="alert"`, linked.  |
| `invalid`        | `boolean`                  | `false`   | Error styling without a message.                          |
| `disabled`       | `boolean`                  | `false`   | Disables the field (merged with the form disabled state). |
| `name`           | `string`                   | `''`      | Native input `name`.                                      |

## Model and outputs

| Name       | Type                 | Fires                                        |
| ---------- | -------------------- | -------------------------------------------- |
| `value`    | `model<string>`      | Two-way bound text; also set through forms.  |
| `searched` | `output<string>`     | User presses Enter; emits the current value. |
| `cleared`  | `output<void>`       | User activates the clear button.             |
| `closed`   | `output<void>`       | User activates the close button.             |
| `blurred`  | `output<FocusEvent>` | The input loses focus.                       |

Clearing returns focus to the input.

## Host state classes

`focused`, `filled`, `disabled`, `error`, `search-page`.

## Notes

- Visual states follow Figma "Search": hover thickens the border, focus adds a ring, error uses the
  error tokens, disabled uses the light grey background.
- Uses `ViewEncapsulation.ShadowDom`.
