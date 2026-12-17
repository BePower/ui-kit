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

- Visual states follow Figma "Search" (Foundation, node `4621:356`):
  - Pressing (entry, while the field is pressed): same as Default (1px border), only the fill turns
    `background-grey`. There is no hover state in either context.
  - Typing exists only in search page (text present): 2px border. The caret is the native one of the
    input; the component never draws a fake caret or adds a `|` to the value.
  - Field height is 48px (`size-480`) in every context and state. Lens, text and clear are centered
    vertically with `align-items: center`, no vertical padding; horizontal padding 16px, gap 8px.
    The close button (48x48) is centered in the 48px row.
  - Focus keeps the border width and adds a 2px `grey-default-grey` ring, always outside the field
    in both contexts (4px out, 2px gap, radius 12px). It is the field's outline, so it follows the
    field width.
  - Focus rule for buttons: the ring is a 2px outline OUTSIDE the tappable area and sticks out 4px
    per side (`outline: 2px`, `outline-offset: 2px`: 2px gap + 2px stroke, like the field ring).
    - Close: 48x48 tappable area, icon 24 centered, ring 56x56 (radius 12px).
    - Clear: 24x24 tappable area (size of the Figma "Clear search" node), icon 24, ring 32x32 (radius 8px).
  - Typing (search page, text present): text in `grey-default-grey`, caret, and the clear button
    inside the field on the right (filled `grey-default-grey-72` disc with a white cross).
  - Error uses the error tokens (`error-lavender-blush` fill, `error-allert-red` border).
  - Disabled: `grey-light-grey` fill, 1px `grey-default-grey-72` border, `grey-default-grey-72` text,
    no clear button, native `disabled` on the input and on the close button. Figma defines it only
    for `entry`; `search-page` is derived from it.
- Uses `ViewEncapsulation.ShadowDom`.
