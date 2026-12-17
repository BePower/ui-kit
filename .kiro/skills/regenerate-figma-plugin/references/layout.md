# Adapter layout and states

## Layout regressions

- Unset `minWidth` with `null`; Figma rejects `0`. Enforce this in the test double.
- Rows: vertical, fixed/fill width, hug height across `gap/top/bottom`. `Columns` owns horizontal
  layout/wrapping. Vertical padding must not widen rows beyond Grid. Text inside a container fills
  the remaining width and hugs wrapped height; exercise narrow grids, one column, long copy and
  padding switches.
- Masters that hug content (such as text buttons) hug their label; expanded variants fill width.
  Center labels, reset legacy stretch/grow and prevent hidden custom slots from offsetting text.
- `layoutPositioning = 'ABSOLUTE'` only when the parent has auto layout (`layoutMode !== 'NONE'`):
  Set the parent's layout first. Under a `NONE` parent keep `AUTO` and use x/y. Use the
  `overlay()` helper. The mock rejects the same invalid call seen on an SVG node in Figma:
  `Can only set layoutPositioning = ABSOLUTE if the parent node has layoutMode !== NONE`.
- Never size a variant root with `counterAxisSizingMode = 'FIXED'` from a height read while the
  master is still empty: the root stays taller than its content, centered children drift and
  absolute overlays (such as focus rings) land outside their box. Use `AUTO` (hug)
  unless Figma fixes the height, and test overlay parent, `layoutPositioning` and x/y.

## Text fields

- Text inside a field (placeholder, value, typed text): auto layout, width FILL
  (`layoutGrow = 1`), height HUG (`layoutAlign = 'INHERIT'`, never vertical `STRETCH`,
  `textAutoResize = 'HEIGHT'`, `textAlignVertical = 'CENTER'`), and the parent field has
  `counterAxisAlignItems = 'CENTER'`. A FILL-height text sits at the top. Set layout/grow/align
  before `textAutoResize`. The test double asserts this for every field-like variant.

## Components and states

- Build the adapter from the real Figma set (axes, variant list, overlay nodes such as focus
  rings), not from the Angular API alone. Adding a state later inserts variants into the existing
  set; update counts and keep the rerun test (no new masters, no duplicated nodes).
- Focus rule (designer): a focus state is always an OUTER ring, 2px stroke, sticking out 4px per
  side of the tappable area (2px gap + 2px stroke). In the plugin the ring is an absolute child
  (area + 8, at -4,-4, radius = area radius + 4), hidden by default, bound to a boolean property,
  with one shared constant. In Angular: `outline: 2px solid; outline-offset: 2px` on the focusable
  element. Apply it to every focusable element of a component, not only the main one.
- Model states as independent axes (for example state × focus) rather than one list of mutually
  exclusive states, so combinations that Angular supports can be drawn. Do not invent a state the
  design does not have: report it as derived. When the repository fixes a size that differs from
  Figma, the repository wins; record the decision, do not re-report it as a deviation.
- Responsive components use a fill-width field and fixed-size controls that never grow, with
  absolute overlays using STRETCH constraints so they follow the width. Static drawings of native
  behavior (caret, typed text) are representations only: Angular uses the native behavior.
- A renamed state or axis is migrated in place through `component(id, name, legacyId)`; a removed
  state is deleted only when `getInstancesAsync()` is empty.
