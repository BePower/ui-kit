/* global figma, DATA */
// Visual adapters for exported Angular primitives. Runtime semantics stay in Angular/Ionic.
async function renderComponents({
  page,
  getComponentSet,
  component,
  variants,
  bindFill,
  bindStroke,
  textStyles,
  iconSets,
  buttonSet,
  checkpoint,
  exposeText: expose,
  exposeProperty,
}) {
  const n = DATA.numbers;
  const tag = 'bepower-source';
  const library = [];
  const width = n['size-360'] * 10; // Example viewport, not an application width contract.
  const height = n['size-320'] * 20;
  function values(id, name) {
    const input = DATA.components[id].inputs[name];
    const initial = input.default.replace(/['"]/g, '');
    return [...input.values].sort((a, b) => (a === initial ? -1 : b === initial ? 1 : 0));
  }
  function child(parent, role, type) {
    let node = parent.children.find((item) => item.getPluginData('bepower-role') === role);
    if (!node && type === 'TEXT' && role === 'Label') {
      node = parent.children
        .find((item) => item.getPluginData('bepower-role') === 'Button content')
        ?.children.find((item) => item.getPluginData('bepower-role') === role);
    }
    if (!node) {
      node = type === 'TEXT' ? figma.createText() : figma.createFrame();
      node.setPluginData('bepower-role', role);
      parent.appendChild(node);
    }
    node.name = role;
    return node;
  }
  function frame(parent, role, direction = 'VERTICAL') {
    const node = child(parent, role, 'FRAME');
    node.fills = [];
    node.layoutMode = direction;
    node.primaryAxisSizingMode = 'AUTO';
    node.counterAxisSizingMode = 'AUTO';
    node.itemSpacing = 0;
    return node;
  }
  // Figma only accepts layoutPositioning = 'ABSOLUTE' when the parent has auto layout. In a parent
  // with layoutMode NONE children already sit freely at x/y, so keep AUTO (and undo an ABSOLUTE
  // left by an earlier run). Set the parent's layoutMode BEFORE calling this.
  function overlay(node) {
    const target =
      node.parent?.layoutMode && node.parent.layoutMode !== 'NONE' ? 'ABSOLUTE' : 'AUTO';
    if (node.layoutPositioning !== target) node.layoutPositioning = target;
  }
  function fixed(node, w, h) {
    node.primaryAxisSizingMode = 'FIXED';
    node.counterAxisSizingMode = 'FIXED';
    node.resize(w, h);
  }
  function fullWidth(node, w = width) {
    node.counterAxisSizingMode = 'FIXED';
    node.resize(w, node.height);
    node.layoutAlign = 'STRETCH';
  }
  function moveRoles(parent, destination, roles) {
    for (const role of roles) {
      const node = parent.children.find((item) => item.getPluginData('bepower-role') === role);
      if (node) destination.appendChild(node);
    }
  }
  async function text(parent, role, value, style = 'p-m', w) {
    const node = child(parent, role, 'TEXT');
    const found = textStyles.find((item) => item.name === `BePower/${style.replaceAll('-', '/')}`);
    await node.setTextStyleIdAsync(found.id);
    node.characters = value;
    node.textAutoResize = w ? 'HEIGHT' : 'WIDTH_AND_HEIGHT';
    if (w) node.resize(w, node.height);
    bindFill(node, 'color-grey-default-grey');
    await checkpoint();
    return node;
  }
  function master(id, name, legacyId) {
    const node = component(id, name, legacyId);
    node.layoutMode = 'VERTICAL';
    node.primaryAxisSizingMode = 'AUTO';
    node.counterAxisSizingMode = 'AUTO';
    node.fills = [];
    node.itemSpacing = 0;
    return node;
  }
  function cssNumber(id, selector, property) {
    const value = DATA.styles[id].find(
      (rule) =>
        rule.selector.split(',').some((item) => item.trim() === selector) &&
        rule.declarations[property] !== undefined,
    )?.declarations[property];
    if (!value || !Number.isFinite(parseFloat(value))) {
      throw new Error(`Update ${id} Figma adapter: missing ${selector} / ${property}`);
    }
    return parseFloat(value) * (value.endsWith('rem') ? 16 : 1);
  }
  function register(id, title, nodes, note, dataId = id) {
    const set = variants(nodes, `components/${id}`, title, 0);
    set.description = `${DATA.components[dataId].source}\n${note}`;
    library.push({ id, title, set, note, dataId });
    return set;
  }
  function icon(parent, role, name, fill, size) {
    const set = iconSets.find((item) => item.name === `UIIcon / ${name}`);
    const sourceId = `icon/${name}/${fill}${size === 24 ? '' : `/${size}`}`;
    const source = set.children.find((item) => item.getPluginData(tag) === sourceId);
    let instance = parent.children.find((item) => item.getPluginData('bepower-role') === role);
    if (!instance) {
      instance = source.createInstance();
      instance.setPluginData('bepower-role', role);
      parent.appendChild(instance);
    }
    return instance;
  }
  async function slot(parent, role, w, h) {
    const body = frame(parent, role);
    fixed(body, w, h);
    // Do not recreate placeholder text inside slots that are already in use.
    if (body.type === 'SLOT')
      return {
        body,
        label: body.children.find(
          (node) => node.type === 'TEXT' && node.getPluginData('bepower-role') === 'Content',
        ),
      };
    const label = await text(
      body,
      'Content',
      w < n['size-800'] ? 'Slot' : 'Contenuto del consumer',
      'p-m',
      w,
    );
    return { body, label };
  }
  function footerButton(parent) {
    let instance = parent.children.find((item) => item.type === 'INSTANCE');
    if (!instance) {
      const source = buttonSet.children.find(
        (item) => item.getPluginData(tag) === 'button/primary/default',
      );
      instance = source.createInstance();
      parent.appendChild(instance);
    }
    // The CTA demonstrates `expand`; resize the instance, never its shared master.
    instance.primaryAxisSizingMode = 'FIXED';
    instance.counterAxisSizingMode = 'FIXED';
    instance.primaryAxisAlignItems = 'CENTER';
    instance.counterAxisAlignItems = 'CENTER';
    instance.resize(width - parent.paddingLeft - parent.paddingRight, DATA.button.height);
    instance.layoutAlign = 'STRETCH';
    instance.layoutGrow = 0;
    return instance;
  }
  function footer(parent, id, selector, visible, background) {
    const node = frame(parent, 'Footer slot');
    fullWidth(node);
    node.visible = visible;
    node.layoutGrow = 0;
    node.paddingLeft = cssNumber(id, selector, '--padding-start');
    node.paddingRight = cssNumber(id, selector, '--padding-end');
    node.paddingTop = cssNumber(id, selector, '--padding-top');
    node.paddingBottom = cssNumber(id, selector, '--padding-bottom');
    node.itemSpacing = n['size-160'];
    bindFill(node, background);
    footerButton(node);
    return node;
  }
  for (const size of DATA.components.button.inputs.size.values.filter(
    (value) => value !== 'default',
  )) {
    for (const variant of DATA.components.button.inputs.variant.values) {
      if (size === 'inline' && variant !== 'secondary') continue;
      for (const state of ['default', 'disabled']) {
        const node = master(
          `button/${variant}/${state}/${size}`,
          `variant=${variant}, state=${state}, size=${size}`,
        );
        node.layoutMode = 'HORIZONTAL';
        node.primaryAxisAlignItems = 'CENTER';
        node.counterAxisAlignItems = 'CENTER';
        node.opacity = state === 'disabled' ? DATA.button.disabledOpacity : 1;
        node.cornerRadius =
          size === 'icon'
            ? cssNumber('button', ':host(.icon) ion-button', '--border-radius')
            : size === 'inline'
              ? 0
              : DATA.button.radius;
        node.strokes = [];
        if (variant === 'primary') bindFill(node, 'color-primary-yellow-eni');
        if (variant === 'outlined') {
          const { a, ...rgb } = DATA.colors['color-grey-default-grey'];
          node.strokes = [{ type: 'SOLID', color: rgb, opacity: a }];
          node.strokeWeight = 1;
        }
        if (size === 'inline') {
          node.paddingLeft = node.paddingRight = node.paddingTop = node.paddingBottom = 0;
          const label = await text(node, 'Label', 'Scopri di più', 'button-text-link');
          expose(node, label, 'Label', 'Scopri di più');
        } else {
          const padding =
            size === 'icon' ? cssNumber('button', ':host(.icon) ion-button', '--padding-start') : 0;
          node.paddingLeft = node.paddingRight = node.paddingTop = node.paddingBottom = padding;
          icon(node, 'Icon slot', 'plus', 'no-fill', 24);
          if (size === 'icon') fixed(node, DATA.button.height, DATA.button.height);
        }
        if (node.parent !== buttonSet) buttonSet.appendChild(node);
      }
    }
  }
  const pictograms = [];
  const statusPictograms = new Set(['positive', 'negative', 'info']);
  for (const name of DATA.components.pictogram.inputs.name.values) {
    const svg = DATA.pictograms[name];
    if (!svg) throw new Error(`UIPictogram source missing: ${name}`);
    const family = statusPictograms.has(name) ? 'Status' : 'Contextual';
    const usage =
      family === 'Status'
        ? 'Esito o condizione oggettiva del sistema.'
        : 'Contenuto, funzionalità o contesto della schermata.';
    for (const size of values('pictogram', 'size')) {
      const renderedSize = cssNumber('pictogram', `img.size-${size}`, 'width');
      const node = master(`pictogram/${name}/${size}`, `name=${name}, size=${size}`);
      node.description = `${family} · ${usage} Decorativo: accompagna sempre un testo.`;
      node.layoutMode = 'NONE';
      fixed(node, renderedSize, renderedSize);
      const vector = figma.createNodeFromSvg(svg);
      vector.rescale(renderedSize / vector.width);
      vector.x = vector.y = 0;
      node.children.forEach((item) => item.remove());
      node.appendChild(vector);
      pictograms.push(node);
      await checkpoint();
    }
  }
  register(
    'pictogram',
    'UIPictogram',
    pictograms,
    'Pittogrammi decorativi. Contextual per il contesto della schermata; Status per esiti oggettivi. Feedback non disponibile. Guida completa nella pagina _Pictogram.',
  );

  const titles = [];
  for (const size of values('title', 'size')) {
    const node = master(`title/${size}`, `size=${size}`);
    const label = await text(node, 'Text', 'Titolo della sezione', `title-${size}`);
    expose(node, label, 'Text', 'Titolo della sezione');
    titles.push(node);
  }
  register(
    'title',
    'UITitle',
    titles,
    'size: xl/l/m/s → h1/h2/h3/h4. Colore modificabile tramite variabili. ariaLabel/ariaHidden restano responsabilità del prodotto.',
  );

  const texts = [];
  for (const variant of DATA.components.text.inputs.variant.values) {
    const type = variant === 'inherit' ? 'p-m' : variant.replace('body-', 'p-');
    const node = master(`text/${variant}`, `variant=${variant}`);
    const label = await text(node, 'Text', 'Testo di esempio', type);
    expose(node, label, 'Text', 'Testo di esempio');
    texts.push(node);
  }
  register(
    'text',
    'UIText',
    texts,
    'Tutte le varianti tipografiche. inherit è mostrato nel contesto p-m: Figma non eredita il font dal DOM. Colore tramite variabili.',
  );

  const paragraphs = [];
  for (const align of ['start', 'center', 'end']) {
    const node = master(`p/${align}`, `align=${align}`);
    const label = await text(
      node,
      'Text',
      'Un paragrafo per raccontare il prossimo viaggio.',
      'p-m',
      width,
    );
    label.textAlignHorizontal = { start: 'LEFT', center: 'CENTER', end: 'RIGHT' }[align];
    expose(node, label, 'Text', 'Un paragrafo per raccontare il prossimo viaggio.');
    paragraphs.push(node);
  }
  register(
    'p',
    'UIP',
    paragraphs,
    'Paragrafo p-m, align start/center/end. Start/end sono mostrati in direzione LTR; verificare RTL nell’app.',
  );

  const progressHeight = cssNumber('progress-bar', ':host ion-progress-bar', 'height');
  const progressRadius = cssNumber('progress-bar', ':host ion-progress-bar', 'border-radius');
  async function progress(parent, role, value, w) {
    const track = frame(parent, role);
    fixed(track, w, progressHeight);
    track.layoutMode = 'NONE';
    track.cornerRadius = progressRadius;
    const background = frame(track, 'Track');
    background.layoutMode = 'NONE';
    background.resize(w, progressHeight);
    background.x = background.y = 0;
    background.cornerRadius = progressRadius;
    background.constraints = { horizontal: 'STRETCH', vertical: 'MIN' };
    bindFill(background, 'color-primary-accessible-green');
    background.opacity = 0.2; // Ionic track approximation, documented in the catalog.
    const bar = frame(track, 'Value');
    bar.layoutMode = 'NONE';
    bar.visible = value > 0;
    bar.resize(Math.max(w * value, 0.01), progressHeight);
    bar.x = bar.y = 0;
    bar.cornerRadius = progressRadius;
    bar.constraints = { horizontal: 'SCALE', vertical: 'MIN' };
    bindFill(bar, 'color-primary-accessible-green');
    return track;
  }
  const bars = [];
  for (const value of [0, 0.25, 0.5, 0.75, 1]) {
    const node = master(`progress-bar/${value}`, `value=${value}`);
    await progress(node, 'Progress', value, width);
    bars.push(node);
  }
  register(
    'progress-bar',
    'UIProgressBar',
    bars,
    'Campioni statici 0/25/50/75/100%. In Angular value è continuo. Altezza/raggio da Sass, colore tertiary. Track al 20% come approssimazione Ionic. ariaLabel richiesto salvo ariaHidden.',
  );

  const horizontal = values('grid', 'horizontal');
  const grids = [];
  for (const fixedWidth of [false, true]) {
    for (const inset of horizontal) {
      const node = master(
        `grid/${fixedWidth}/${inset}`,
        `fixed=${fixedWidth}, horizontal=${inset}`,
      );
      const padding = n[`spacing-${inset}`];
      node.paddingLeft = node.paddingRight = padding;
      node.counterAxisSizingMode = 'FIXED';
      node.resize(width, node.height);
      await slot(node, 'Content slot', width - padding * 2, n['size-800']);
      grids.push(node);
    }
  }
  register(
    'grid',
    'UIGrid',
    grids,
    'Tutti gli inset horizontal e fixed true/false. Esempio largo 360px: fixed ha lo stesso aspetto su mobile. Breakpoint e CSS Ionic non vengono eseguiti in Figma. Il testo è contenuto consumer di esempio.',
  );
  const rows = [];
  for (const gap of values('row', 'gap')) {
    for (const top of values('row', 'top')) {
      for (const bottom of values('row', 'bottom')) {
        // Preserve existing masters and their instances for the original gap-only variants.
        const id =
          top === 'none' && bottom === 'none' ? `row/${gap}` : `row/${gap}/${top}/${bottom}`;
        const node = master(id, `gap=${gap}, top=${top}, bottom=${bottom}`);
        // Keep the same axes and width contract across variants. The Columns slot
        // owns the horizontal layout; row padding only contributes to its height.
        node.layoutMode = 'VERTICAL';
        node.primaryAxisSizingMode = 'AUTO';
        node.counterAxisSizingMode = 'FIXED';
        node.layoutAlign = 'STRETCH';
        node.layoutGrow = 0;
        node.minWidth = null;
        node.resize(width, node.height);
        node.itemSpacing = 0;
        node.paddingTop = n[`spacing-${top}`];
        node.paddingBottom = n[`spacing-${bottom}`];
        const columnWidth = (width - n[`spacing-${gap}`]) / 2;
        if (!node.children.some((child) => child.getPluginData('bepower-role') === 'Columns')) {
          await slot(node, 'Column 1', columnWidth, n['size-800']);
          await slot(node, 'Column 2', columnWidth, n['size-800']);
        }
        rows.push(node);
      }
    }
  }
  register(
    'row',
    'UIRow',
    rows,
    'Tutte le combinazioni gap/top/bottom dagli input Angular. Top e bottom applicano i token spacing come padding verticale. Figma usa auto layout come approssimazione visiva; Angular applica mezzi gutter e margini negativi, non CSS gap.',
  );
  const cols = [];
  for (const size of ['equal', 'auto', ...Array.from({ length: 12 }, (_, i) => String(i + 1))]) {
    const node = master(`col/${size}`, `size=${size}`);
    const w =
      size === 'equal' ? width / 2 : size === 'auto' ? width / 2 : (width * Number(size)) / 12;
    await slot(node, 'Content slot', w, n['size-800']);
    cols.push(node);
  }
  register(
    'col',
    'UICol',
    cols,
    'Span 1–12, equal (size omesso) e auto. Auto usa contenuto campione largo 180px. Allineamento, justify e inset sono modificabili con auto layout; dipendono dal contenitore. Non emula le percentuali CSS.',
  );

  const sheets = [];
  for (const close of [true, false]) {
    for (const hasFooter of [false, true]) {
      const node = master(
        `bottom-sheet/${close}/${hasFooter}`,
        `showCloseButton=${close}, hasFooter=${hasFooter}`,
      );
      fixed(node, width, height / 2);
      node.topLeftRadius = node.topRightRadius = n['size-240'];
      node.bottomLeftRadius = node.bottomRightRadius = 0;
      node.clipsContent = true;
      bindFill(node, 'color-background-white');
      const header = frame(node, 'Header', 'HORIZONTAL');
      header.primaryAxisAlignItems = 'MAX';
      header.counterAxisAlignItems = 'CENTER';
      header.paddingLeft = header.paddingRight = cssNumber(
        'bottom-sheet',
        '.header-toolbar',
        '--padding-start',
      );
      header.paddingTop = cssNumber('bottom-sheet', '.header-toolbar', '--padding-top');
      header.paddingBottom = 0;
      fixed(
        header,
        width,
        cssNumber('bottom-sheet', '.header-toolbar', '--min-height') + header.paddingTop,
      );
      header.layoutAlign = 'STRETCH';
      header.layoutGrow = 0;
      bindFill(header, 'color-background-white');
      const closeIcon = icon(header, 'Close', 'close', 'no-fill', 32);
      closeIcon.visible = close;
      for (const vector of closeIcon.findAll((item) => item.type === 'VECTOR')) {
        if (Array.isArray(vector.fills) && vector.fills.length)
          bindFill(vector, 'color-primary-e-mobility-green');
      }
      const body = await slot(node, 'Body slot', width, n['size-800'] * 2);
      body.body.layoutGrow = 1;
      body.body.layoutAlign = 'STRETCH';
      if (body.label) body.label.layoutAlign = 'STRETCH';
      if (body.label) expose(node, body.label, 'Content', 'Contenuto del consumer');
      footer(node, 'bottom-sheet', 'ion-footer ion-toolbar', hasFooter, 'color-background-white');
      sheets.push(node);
    }
  }
  register(
    'bottom-sheet',
    'UIBottomSheet',
    sheets,
    'Tutte le combinazioni showCloseButton/hasFooter. Shell statica 360×320 (metà viewport campione 640); in app l’altezza cresce fino alla safe area. Body e footer sono contenuto consumer. Close label, focus, scrolling, backdrop e dismiss sono gestiti dal servizio Ionic, non dal componente Figma.',
  );

  const backgrounds = {
    white: 'color-background-white',
    grey: 'color-background-grey',
    green: 'color-background-e-mobility-green-16',
    yellow: 'color-background-yellow-eni-8',
    'light-green': 'color-background-light-green-24',
  };
  const pages = [];
  for (const background of DATA.components.page.inputs.background.values) {
    for (const headerType of ['none', ...DATA.components.page.inputs.headerType.values]) {
      for (const hasFooter of [false, true]) {
        const node = master(
          `page/${background}/${headerType}/${hasFooter}`,
          `background=${background}, header=${headerType}, hasFooter=${hasFooter}`,
        );
        fixed(node, width, height);
        bindFill(node, backgrounds[background]);
        const header = frame(node, 'Header');
        header.visible = headerType !== 'none';
        fullWidth(header);
        header.layoutGrow = 0;
        header.paddingLeft = header.paddingRight = header.paddingTop = header.paddingBottom = 0;
        const toolbar = frame(header, 'Title toolbar');
        fullWidth(toolbar);
        // Migrate the existing title node so its instance property/overrides keep their IDs.
        moveRoles(header, toolbar, ['Title']);
        toolbar.paddingLeft = cssNumber('page', ':host ion-header ion-toolbar', '--padding-start');
        toolbar.paddingRight = cssNumber('page', ':host ion-header ion-toolbar', '--padding-end');
        toolbar.paddingTop = cssNumber('page', ':host ion-header ion-toolbar', '--padding-top');
        toolbar.paddingBottom = cssNumber(
          'page',
          ':host ion-header ion-toolbar',
          '--padding-bottom',
        );
        bindFill(
          toolbar,
          headerType === 'green' ? 'color-primary-e-mobility-green' : backgrounds[background],
        );
        const title = await text(
          toolbar,
          'Title',
          'Titolo pagina',
          'title-s',
          width - toolbar.paddingLeft - toolbar.paddingRight,
        );
        title.textAlignHorizontal = 'CENTER';
        title.layoutAlign = 'STRETCH';
        bindFill(
          title,
          headerType === 'green'
            ? 'color-grey-white'
            : headerType === 'tab'
              ? 'color-primary-e-mobility-green'
              : 'color-grey-default-grey',
        );
        expose(node, title, 'Title', 'Titolo pagina');
        if (headerType === 'step') {
          const step = frame(header, 'Step toolbar');
          fullWidth(step);
          moveRoles(header, step, ['Step progress', 'Step label']);
          const selector = 'ion-header ion-toolbar.header-step-toolbar';
          step.paddingLeft = cssNumber('page', selector, '--padding-start');
          step.paddingRight = cssNumber('page', selector, '--padding-end');
          step.paddingTop = cssNumber('page', selector, '--padding-top');
          step.paddingBottom = cssNumber('page', selector, '--padding-bottom');
          step.itemSpacing = n['size-80'];
          const available = width - step.paddingLeft - step.paddingRight;
          const track = await progress(step, 'Step progress', 0.5, available);
          track.layoutAlign = 'STRETCH';
          const label = await text(step, 'Step label', '2 di 4', 'label-l', available);
          label.textAlignHorizontal = 'RIGHT';
          label.layoutAlign = 'STRETCH';
        }
        const body = await slot(node, 'Body slot', width, n['size-800'] * 4);
        body.body.layoutGrow = 1;
        body.body.layoutAlign = 'STRETCH';
        if (body.label) body.label.layoutAlign = 'STRETCH';
        if (body.label) expose(node, body.label, 'Content', 'Contenuto del consumer');
        footer(node, 'page', ':host ion-footer ion-toolbar', hasFooter, backgrounds[background]);
        pages.push(node);
      }
    }
  }
  register(
    'page',
    'UIPage',
    pages,
    'Tutti i background × header none/white/green/tab/step × hasFooter. Viewport campione 360×640. header=none corrisponde a hasHeader=false; gli altri a hasHeader=true + headerType. Content e CTA sono slot consumer dimostrativi. Non simula condensedHeader, translucent, safe area, navigazione, azioni header o elevazione da scroll. Titolo accessibile richiesto nel codice.',
  );

  const radioButtonStates = [
    { id: 'simple-default', name: 'Simple / Default', presentation: 'simple' },
    { id: 'simple-selected', name: 'Simple / Selected', presentation: 'simple' },
    { id: 'simple-error', name: 'Simple / Error', presentation: 'simple' },
    { id: 'simple-disabled', name: 'Simple / Disabled', presentation: 'simple' },
    { id: 'simple-focus', name: 'Simple / Focus', presentation: 'simple' },
    { id: 'description-default', name: 'With description / Default', presentation: 'description' },
    {
      id: 'description-selected',
      name: 'With description / Selected',
      presentation: 'description',
    },
    { id: 'description-error', name: 'With description / Error', presentation: 'description' },
    {
      id: 'description-disabled',
      name: 'With description / Disabled',
      presentation: 'description',
    },
    { id: 'description-focus', name: 'With description / Focus', presentation: 'description' },
  ];
  const radioButtons = [];
  for (const state of radioButtonStates) {
    const hasDescription = state.presentation === 'description';
    const isError = state.id.endsWith('-error');
    const isDisabled = state.id.endsWith('-disabled');
    const isSelected = state.id.endsWith('-selected');
    const isFocus = state.id.endsWith('-focus');
    const node = master(`radio-button/${state.id}`, `Property 1=${state.name}`);
    const radioWidth = hasDescription ? 232 : 210;
    const radioHeight = hasDescription ? 60 : 24;
    fixed(node, radioWidth, radioHeight);
    node.layoutMode = 'HORIZONTAL';
    node.primaryAxisAlignItems = 'MIN';
    node.counterAxisAlignItems = hasDescription ? 'MIN' : 'CENTER';
    node.itemSpacing = n['size-80'];
    node.fills = [];
    node.strokes = [];

    const radioArea = frame(node, 'Radio', 'HORIZONTAL');
    fixed(radioArea, n['size-240'], n['size-240']);
    radioArea.primaryAxisAlignItems = 'CENTER';
    radioArea.counterAxisAlignItems = 'CENTER';

    const circle = frame(radioArea, 'Radio circle');
    fixed(circle, n['size-180'], n['size-180']);
    circle.layoutMode = 'NONE';
    circle.cornerRadius = n['size-180'] / 2;
    circle.strokeAlign = 'INSIDE';
    circle.strokeWeight = n['size-15'];
    circle.fills = [];
    bindFill(
      circle,
      isError
        ? 'color-error-lavender-blush'
        : isDisabled
          ? 'color-background-grey'
          : 'color-background-white',
    );
    bindStroke(
      circle,
      isSelected
        ? 'color-primary-e-mobility-green'
        : isError
          ? 'color-error-allert-red'
          : isDisabled
            ? 'color-grey-default-grey-72'
            : 'color-grey-default-grey',
    );

    const dot = frame(circle, 'Selected dot');
    fixed(dot, n['size-120'], n['size-120']);
    dot.layoutMode = 'NONE';
    dot.x = dot.y = (n['size-180'] - n['size-120']) / 2;
    dot.cornerRadius = n['size-120'] / 2;
    dot.visible = isSelected;
    bindFill(dot, 'color-primary-e-mobility-green');

    const copy = frame(node, 'Copy');
    const copyWidth = hasDescription ? 200 : 178;
    copy.primaryAxisSizingMode = 'FIXED';
    copy.counterAxisSizingMode = 'FIXED';
    copy.resize(copyWidth, radioHeight);
    copy.itemSpacing = 0;
    const label = await text(
      copy,
      hasDescription ? 'Title' : 'Label',
      hasDescription ? 'Titolo dell’opzione' : 'Etichetta dell’opzione',
      hasDescription ? 'label-l' : 'p-m',
      copyWidth,
    );
    label.layoutAlign = 'STRETCH';
    bindFill(
      label,
      isError
        ? 'color-error-ruby-red'
        : isDisabled
          ? 'color-grey-default-grey-72'
          : 'color-grey-default-grey',
    );
    let description;
    if (hasDescription) {
      description = await text(
        copy,
        'Description',
        'Una breve descrizione dell’opzione',
        'p-s',
        copyWidth,
      );
      description.layoutAlign = 'STRETCH';
      bindFill(description, 'color-grey-default-grey-72');
    }

    const focusRing = frame(node, 'Focus ring');
    fixed(focusRing, radioWidth + 8, radioHeight + 8);
    focusRing.layoutMode = 'NONE';
    overlay(focusRing);
    focusRing.x = focusRing.y = -n['size-40'];
    focusRing.cornerRadius = n['size-40'];
    focusRing.strokeAlign = 'INSIDE';
    focusRing.strokeWeight = n['size-20'];
    focusRing.fills = [];
    focusRing.visible = isFocus;
    bindStroke(focusRing, 'color-grey-default-grey');
    radioButtons.push(node);
  }
  const radioButtonSet = register(
    'radio-button',
    'UIRadioButton',
    radioButtons,
    'Varianti Simple e With description, ciascuna con stati Default/Selected/Error/Disabled/Focus. Il radio button non è una radio card: nessuna superficie, bordo, padding o radius. Focus ring con radius 4px e offset 4px. In Angular ion-radio-group gestisce selezione singola, frecce, Space e roving tabindex.',
  );
  for (const node of radioButtons) {
    const copy = child(node, 'Copy', 'FRAME');
    const title = copy.children.find((item) => item.getPluginData('bepower-role') === 'Title');
    const label = copy.children.find((item) => item.getPluginData('bepower-role') === 'Label');
    const description = copy.children.find(
      (item) => item.getPluginData('bepower-role') === 'Description',
    );
    expose(
      radioButtonSet,
      label || title,
      label ? 'Label' : 'Title',
      label ? 'Etichetta dell’opzione' : 'Titolo dell’opzione',
    );
    if (description)
      expose(radioButtonSet, description, 'Description', 'Una breve descrizione dell’opzione');
  }

  const radioCardContents = [
    { id: 'full', name: 'Title + Description', title: true, description: true },
    { id: 'title-only', name: 'Title only', title: true, description: false },
    { id: 'description-only', name: 'Description only', title: false, description: true },
  ];
  const radioCardStates = [
    { id: 'default', name: 'Default' },
    { id: 'selected', name: 'Selected' },
    { id: 'error', name: 'Error' },
    { id: 'disabled', name: 'Disabled' },
    { id: 'focus', name: 'Focus' },
  ];
  const radioCards = [];
  const radioCardTitleOnly = [];
  const radioCardDescriptionOnly = [];
  for (const content of radioCardContents) {
    for (const state of radioCardStates) {
      const fullContent = content.id === 'full';
      const cardHeight = fullContent ? 98 : content.title ? 58 : 68;
      const copyHeight = fullContent ? 66 : content.title ? 26 : 36;
      const sourceId = fullContent
        ? `radio-card/${state.id}`
        : `radio-card/${content.id}/${state.id}`;
      const node = master(
        sourceId,
        fullContent ? `State=${state.name}` : `Content=${content.name}, State=${state.name}`,
      );
      fixed(node, 327, cardHeight);
      node.layoutMode = 'HORIZONTAL';
      node.layoutAlign = 'STRETCH';
      node.minWidth = null;
      node.counterAxisSizingMode = 'AUTO';
      node.minHeight = cardHeight;
      node.primaryAxisAlignItems = 'MIN';
      node.counterAxisAlignItems = 'CENTER';
      node.paddingLeft = node.paddingRight = n['size-160'];
      node.paddingTop = node.paddingBottom = n['size-160'];
      node.itemSpacing = n['size-160'];
      node.cornerRadius = n['size-160'];
      node.strokeAlign = 'INSIDE';
      node.strokeWeight = ['selected', 'error'].includes(state.id) ? n['size-20'] : n['size-10'];
      bindFill(node, state.id === 'disabled' ? 'color-background-grey' : 'color-background-white');
      bindStroke(
        node,
        state.id === 'selected'
          ? 'color-primary-e-mobility-green'
          : state.id === 'error'
            ? 'color-error-allert-red'
            : 'color-grey-default-grey',
      );

      const radioArea = frame(node, 'Radio', 'HORIZONTAL');
      fixed(radioArea, n['size-240'], n['size-240']);
      radioArea.primaryAxisAlignItems = 'CENTER';
      radioArea.counterAxisAlignItems = 'CENTER';

      const circle = frame(radioArea, 'Radio circle');
      fixed(circle, n['size-180'], n['size-180']);
      circle.layoutMode = 'NONE';
      circle.cornerRadius = n['size-180'] / 2;
      circle.strokeAlign = 'INSIDE';
      circle.strokeWeight = n['size-15'];
      bindFill(
        circle,
        state.id === 'error'
          ? 'color-error-lavender-blush'
          : state.id === 'disabled'
            ? 'color-background-grey'
            : 'color-background-white',
      );
      bindStroke(
        circle,
        state.id === 'selected'
          ? 'color-primary-e-mobility-green'
          : state.id === 'error'
            ? 'color-error-allert-red'
            : state.id === 'disabled'
              ? 'color-grey-default-grey-72'
              : 'color-grey-default-grey',
      );

      const dot = frame(circle, 'Selected dot');
      fixed(dot, n['size-120'], n['size-120']);
      dot.layoutMode = 'NONE';
      dot.x = dot.y = (n['size-180'] - n['size-120']) / 2;
      dot.cornerRadius = n['size-120'] / 2;
      dot.visible = state.id === 'selected';
      bindFill(dot, 'color-primary-e-mobility-green');

      const copy = frame(node, 'Copy');
      copy.primaryAxisSizingMode = 'AUTO';
      copy.counterAxisSizingMode = 'FIXED';
      copy.layoutGrow = 1;
      copy.minWidth = null;
      copy.resize(255, copyHeight);
      copy.itemSpacing = n['size-40'];
      for (const [role, enabled, value, style] of [
        ['Title', content.title, "Titolo dell'opzione", 'title-s'],
        [
          'Description',
          content.description,
          'Una breve descrizione che spiega cosa comporta questa scelta',
          'p-s',
        ],
      ]) {
        if (!enabled) {
          // Remove hidden text left by older bundles of the single-content cards.
          copy.children.find((item) => item.getPluginData('bepower-role') === role)?.remove();
          continue;
        }
        const label = await text(copy, role, value, style, 255);
        label.visible = true;
        label.layoutAlign = 'STRETCH';
        bindFill(
          label,
          state.id === 'error'
            ? 'color-error-ruby-red'
            : role === 'Description' || state.id === 'disabled'
              ? 'color-grey-default-grey-72'
              : 'color-grey-default-grey',
        );
      }

      const focusRing = frame(node, 'Focus ring');
      fixed(focusRing, 335, cardHeight + 8);
      focusRing.layoutMode = 'NONE';
      overlay(focusRing);
      focusRing.x = focusRing.y = -n['size-40'];
      focusRing.cornerRadius = n['size-200'];
      focusRing.strokeAlign = 'INSIDE';
      focusRing.strokeWeight = n['size-20'];
      focusRing.fills = [];
      focusRing.visible = state.id === 'focus';
      bindStroke(focusRing, 'color-grey-default-grey');

      if (fullContent) radioCards.push(node);
      else if (content.title) radioCardTitleOnly.push(node);
      else radioCardDescriptionOnly.push(node);
    }
  }
  // Update existing variants in place. Extracting all children would empty and
  // invalidate their component sets, losing the owner of their property bindings.
  // The catalog moves each complete set to its destination page afterwards.
  const radioCardNote =
    'Varianti Title + Description, Title only e Description only con stati Default/Selected/Error/Disabled/Focus. In Angular focus, selezione ed errore sono dimensioni indipendenti; ion-radio-group gestisce selezione singola, frecce, Space e roving tabindex.';
  const radioCardSet = register('radio-card', 'UIRadioCard', radioCards, radioCardNote);
  const radioCardTitleOnlySet = register(
    'radio-card/title-only',
    'UIRadioCard / Title only',
    radioCardTitleOnly,
    'Varianti Title only della Radio Card. Il titolo è il nome accessibile; la superficie e gli stati restano quelli della Radio Card.',
    'radio-card',
  );
  const radioCardDescriptionOnlySet = register(
    'radio-card/description-only',
    'UIRadioCard / Description only',
    radioCardDescriptionOnly,
    'Varianti Description only della Radio Card. La descrizione diventa il nome accessibile; la superficie e gli stati restano quelli della Radio Card.',
    'radio-card',
  );
  function exposeRadioCardText(set, nodes) {
    for (const node of nodes) {
      const copy = child(node, 'Copy', 'FRAME');
      const title = copy.children.find((item) => item.name === 'Title');
      const description = copy.children.find((item) => item.name === 'Description');
      if (title) expose(set, title, 'Title', "Titolo dell'opzione");
      if (description)
        expose(
          set,
          description,
          'Description',
          'Una breve descrizione che spiega cosa comporta questa scelta',
        );
    }
  }
  exposeRadioCardText(radioCardSet, radioCards);
  exposeRadioCardText(radioCardTitleOnlySet, radioCardTitleOnly);
  exposeRadioCardText(radioCardDescriptionOnlySet, radioCardDescriptionOnly);

  const fieldHeight = 48; // Search and Input field height (was 42); icons/text centered in it.
  const inputStates = [
    { id: 'default', name: 'Default', value: 'Placeholder text' },
    { id: 'typing', name: 'Typing', value: '|' },
    { id: 'filled', name: 'Compilato', value: 'Filled' },
    { id: 'disabled', name: 'Disabled', value: 'Placeholder text' },
    { id: 'error', name: 'Error', value: 'Filled' },
  ];
  const inputFields = [];
  for (const state of inputStates) {
    const node = master(`input-field/${state.id}`, `state=${state.name}`);
    node.counterAxisSizingMode = 'FIXED';
    node.resize(327, node.height);
    // Height hugs Label + 48px Field + Bottom text; never keep the height of an empty master.
    node.primaryAxisSizingMode = 'AUTO';
    node.itemSpacing = n['size-80'];

    const label = await text(node, 'Label', 'Label', 'label-m', 327);
    label.layoutAlign = 'STRETCH';
    bindFill(
      label,
      state.id === 'error'
        ? 'color-error-ruby-red'
        : state.id === 'disabled'
          ? 'color-grey-default-grey-72'
          : 'color-grey-default-grey',
    );

    const field = frame(node, 'Field', 'HORIZONTAL');
    fixed(field, 327, fieldHeight);
    field.layoutAlign = 'STRETCH';
    field.primaryAxisAlignItems = 'MIN';
    field.counterAxisAlignItems = 'CENTER';
    field.paddingLeft = field.paddingRight = n['size-160'];
    field.paddingTop = field.paddingBottom = 0; // centered by counterAxisAlignItems, not by padding
    field.itemSpacing = n['size-80'];
    field.cornerRadius = n['size-80'];
    field.strokeWeight = state.id === 'typing' ? n['size-20'] : n['size-10'];
    bindFill(
      field,
      state.id === 'error'
        ? 'color-error-lavender-blush'
        : state.id === 'disabled'
          ? 'color-grey-light-grey'
          : 'color-background-white',
    );
    bindStroke(
      field,
      state.id === 'error'
        ? 'color-error-allert-red'
        : state.id === 'disabled'
          ? 'color-grey-default-grey-72'
          : 'color-grey-default-grey',
    );

    const left = icon(field, 'Left icon', 'heart', 'no-fill', 24);
    left.visible = false;
    const value = await text(field, 'Text', state.value, 'p-m');
    // Width FILL, height HUG: STRETCH on the vertical axis would make the text as tall as the
    // Field and pin it to the top. Order: parent layout, then grow/align, then autoResize.
    value.layoutAlign = 'INHERIT';
    value.layoutGrow = 1;
    value.textAutoResize = 'HEIGHT';
    value.textAlignVertical = 'CENTER';
    bindFill(
      value,
      state.id === 'error'
        ? 'color-error-ruby-red'
        : state.id === 'disabled' || state.id === 'default'
          ? 'color-grey-default-grey-72'
          : 'color-grey-default-grey',
    );
    const right = icon(field, 'Right icon', 'heart', 'no-fill', 24);
    right.visible = false;

    const bottom = await text(node, 'Bottom text', 'Bottom text here', 'p-s', 327);
    bottom.layoutAlign = 'STRETCH';
    bottom.visible = false;
    bindFill(bottom, state.id === 'error' ? 'color-error-ruby-red' : 'color-grey-default-grey-72');
    node.minWidth =
      field.paddingLeft +
      field.paddingRight +
      left.width +
      right.width +
      field.itemSpacing * 2 +
      n['size-10'];
    inputFields.push(node);
  }
  const inputSet = register(
    'input-field',
    'UIInputField',
    inputFields,
    'Stati Default/Typing/Compilato/Disabled/Error dal riferimento Foundation. Campo alto 48, icone e testo centrati. Nel consumer Angular focus e contenuto determinano Typing/Compilato; disabled ed errorText/invalid determinano gli altri stati. Label, testo inferiore e icone sono configurabili; il codice usa un input nativo e supporta Angular Forms.',
  );
  for (let index = 0; index < inputFields.length; index++) {
    const node = inputFields[index];
    const state = inputStates[index];
    const label = child(node, 'Label', 'TEXT');
    const field = child(node, 'Field', 'FRAME');
    const value = child(field, 'Text', 'TEXT');
    const bottom = child(node, 'Bottom text', 'TEXT');
    const left = field.children.find((item) => item.getPluginData('bepower-role') === 'Left icon');
    const right = field.children.find(
      (item) => item.getPluginData('bepower-role') === 'Right icon',
    );
    expose(inputSet, label, 'Label', 'Label');
    expose(
      inputSet,
      value,
      ['default', 'disabled'].includes(state.id) ? 'Placeholder' : 'Value',
      value.characters,
    );
    expose(inputSet, bottom, 'Bottom text value', 'Bottom text here');
    exposeProperty(inputSet, label, 'Title', 'BOOLEAN', true, 'visible');
    exposeProperty(inputSet, value, 'Placeholder text', 'BOOLEAN', true, 'visible');
    exposeProperty(inputSet, bottom, 'Bottom text', 'BOOLEAN', false, 'visible');
    exposeProperty(inputSet, left, 'Left icon', 'BOOLEAN', false, 'visible');
    exposeProperty(inputSet, right, 'Right icon', 'BOOLEAN', false, 'visible');
    const leftMaster = await left.getMainComponentAsync();
    const rightMaster = await right.getMainComponentAsync();
    exposeProperty(
      inputSet,
      left,
      'Left icon choice',
      'INSTANCE_SWAP',
      leftMaster.id,
      'mainComponent',
    );
    exposeProperty(
      inputSet,
      right,
      'Right icon choice',
      'INSTANCE_SWAP',
      rightMaster.id,
      'mainComponent',
    );
  }

  const searchStates = [
    { id: 'default', name: 'Default' },
    { id: 'pressing', name: 'Pressing' },
    { id: 'error', name: 'Error' },
    { id: 'disabled', name: 'Disabled' },
    { id: 'typing', name: 'Typing' },
  ];
  const searches = [];
  for (const context of DATA.components.search.inputs.context.values) {
    for (const state of searchStates) {
      // Typing exists only in search-page (Foundation: Typing Off/On).
      if (state.id === 'typing' && context !== 'search-page') continue;
      // Pressing exists only in entry; search-page has no hover/pressing state.
      if (state.id === 'pressing' && context !== 'entry') continue;
      for (const focused of [false, true]) {
        // A disabled field cannot take focus: Figma has no Disabled + Focus=On variant.
        if (state.id === 'disabled' && focused) continue;
        const node = master(
          `search/${context}/${state.id}/${focused ? 'on' : 'off'}`,
          `Context=${context}, State=${state.name}, Field focus=${focused ? 'On' : 'Off'}`,
          // Migration from c278761: State=Hover became Pressing, same node.
          state.id === 'pressing' ? `search/${context}/hover/${focused ? 'on' : 'off'}` : undefined,
        );
        node.layoutMode = 'HORIZONTAL';
        node.counterAxisAlignItems = 'CENTER';
        node.itemSpacing = n['size-80'];
        // The width is only the example width of the variant: the row is resizable (the Field
        // fills the remaining space, the Close box keeps its 48x48).
        node.primaryAxisSizingMode = 'FIXED';
        node.resize(327, node.height);
        // Height hugs the 48px Field (Figma: 48 in every context). Leaving it FIXED at
        // the height of the empty master (490c22b) made the root taller than the Field, the
        // centered Field drifted down and the Focus ring (absolute, root coordinates) sat above it.
        node.counterAxisSizingMode = 'AUTO';
        // The rings sit outside the root bounds: they must not be clipped.
        node.clipsContent = false;
        const isError = state.id === 'error';
        const isDisabled = state.id === 'disabled';
        const isTyping = state.id === 'typing';
        const isPage = context === 'search-page';

        // Focus rule: every ring sticks out 4px per side of its area (2px gap + 2px stroke): field,
        // Close and Clear share this one constant.
        const ringOffset = n['size-40'];
        const closeSize = fieldHeight; // "Close search" tappable area: as high as the Field (48), icon 24 centered.
        const field = frame(node, 'Field', 'HORIZONTAL');
        // Initial size only: the Field is FILL (layoutGrow) in the row, 48 high.
        fixed(field, isPage ? 327 - n['size-80'] - closeSize : 327, fieldHeight);
        field.layoutGrow = 1;
        field.layoutAlign = 'INHERIT';
        field.primaryAxisAlignItems = 'MIN';
        field.counterAxisAlignItems = 'CENTER';
        field.paddingLeft = field.paddingRight = n['size-160'];
        field.paddingTop = field.paddingBottom = 0; // centered by counterAxisAlignItems, not by padding
        field.itemSpacing = n['size-80'];
        field.cornerRadius = n['size-80'];
        field.strokeAlign = 'INSIDE';
        // Only Typing thickens the border; Pressing and Focus keep 1px (Focus adds the ring below).
        field.strokeWeight = isTyping ? n['size-20'] : n['size-10'];
        bindFill(
          field,
          isError
            ? 'color-error-lavender-blush'
            : isDisabled
              ? 'color-grey-light-grey'
              : state.id === 'pressing'
                ? 'color-background-grey'
                : 'color-grey-white',
        );
        bindStroke(
          field,
          isError
            ? 'color-error-allert-red'
            : isDisabled
              ? 'color-grey-default-grey-72'
              : 'color-grey-default-grey',
        );

        icon(field, 'Lens', 'lens', 'no-fill', 24);
        if (isTyping) {
          // Typing: text in Default Grey (not placeholder) + 1x16 caret, then the clear icon
          // (filled disc with a white cross) inside the field, on the right.
          const searchText = frame(field, 'Search text', 'HORIZONTAL');
          searchText.layoutAlign = 'INHERIT'; // height HUG, centered by the Field
          searchText.layoutGrow = 1;
          searchText.primaryAxisSizingMode = 'AUTO';
          searchText.counterAxisSizingMode = 'AUTO';
          searchText.counterAxisAlignItems = 'CENTER';
          const typed = await text(searchText, 'Search page value', 'Via', 'p-m');
          typed.layoutAlign = 'INHERIT';
          typed.layoutGrow = 0;
          typed.textAutoResize = 'WIDTH_AND_HEIGHT';
          typed.textAlignVertical = 'CENTER';
          bindFill(typed, 'color-grey-default-grey');
          const caret = frame(searchText, 'Text caret');
          fixed(caret, 1, 16);
          bindFill(caret, 'color-grey-default-grey');
          let clear = field.children.find(
            (item) => item.getPluginData('bepower-role') === 'Clear search',
          );
          if (!clear) {
            clear = figma.createNodeFromSvg(
              '<svg width="24" height="24" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">' +
                '<circle cx="12" cy="12" r="9" fill="#6C6C6C"/>' +
                '<path d="M8.5 8.5l7 7m0-7l-7 7" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/>' +
                '</svg>',
            );
            clear.setPluginData('bepower-role', 'Clear search');
            field.appendChild(clear);
          }
          clear.name = 'Clear search';
          // Disc: Grey/Default Grey 72; cross: Grey/White (palette from the Angular component).
          const [disc, cross] = clear.children;
          if (disc) bindFill(disc, 'color-grey-default-grey-72');
          if (cross) bindStroke(cross, 'color-grey-white');
          // Focus of the clear button (not modeled in Foundation). Rule: the ring is OUTSIDE the
          // tappable area (the 24x24 "Clear search" node) and sticks out 4px per side: 32x32 at
          // -4,-4, 2px stroke, radius 8 (area radius 4 + 4). Absolute child, hidden by default, driven by "Clear focus".
          clear.clipsContent = false;
          const clearRing = frame(clear, 'Clear focus ring');
          fixed(clearRing, 24 + 2 * ringOffset, 24 + 2 * ringOffset);
          clearRing.layoutMode = 'NONE';
          overlay(clearRing);
          clearRing.x = clearRing.y = -ringOffset;
          clearRing.constraints = { horizontal: 'STRETCH', vertical: 'STRETCH' };
          clearRing.cornerRadius = n['size-40'] + ringOffset;
          clearRing.strokeAlign = 'INSIDE';
          clearRing.strokeWeight = n['size-20'];
          clearRing.fills = [];
          clearRing.visible = false;
          bindStroke(clearRing, 'color-grey-default-grey');
        } else {
          const value = await text(field, 'Placeholder', 'Cerca', 'p-m');
          // Width FILL, height HUG (see input-field): the Field centers it.
          value.layoutAlign = 'INHERIT';
          value.layoutGrow = 1;
          value.textAutoResize = 'HEIGHT';
          value.textAlignVertical = 'CENTER';
          bindFill(value, isError ? 'color-error-ruby-red' : 'color-grey-default-grey-72');
        }

        // Close: "Close search" 48x48 box with the 24 icon centered. Fixed size, never
        // grows: the Field takes the remaining width. Existing Close icon/ring nodes are moved in.
        const closeBox = frame(node, 'Close search', 'HORIZONTAL');
        for (const role of ['Close', 'Close focus ring']) {
          const legacy = node.children.find((item) => item.getPluginData('bepower-role') === role);
          if (legacy) closeBox.appendChild(legacy);
        }
        node.insertChild(1, closeBox);
        fixed(closeBox, closeSize, closeSize);
        closeBox.primaryAxisAlignItems = closeBox.counterAxisAlignItems = 'CENTER';
        closeBox.layoutGrow = 0;
        closeBox.layoutAlign = 'INHERIT';
        closeBox.clipsContent = false;
        closeBox.visible = isPage;
        const close = icon(closeBox, 'Close', 'close', 'no-fill', 24);
        close.visible = true;

        // Focus ring (Figma Focus=On): 2px, always OUTSIDE the Field, 4px from its edge, in both
        // contexts (Figma draws the search-page ring 4px inside; the designer asked for outside).
        // It is the Field plus 4px per side. STRETCH constraints keep those margins when the
        // variant is resized, so it follows the Field width instead of a fixed 351x50 / 335x34.
        const fieldWidth = isPage ? 327 - n['size-80'] - closeSize : 327;
        const focusRing = frame(node, 'Focus ring');
        fixed(focusRing, fieldWidth + 2 * ringOffset, fieldHeight + 2 * ringOffset);
        focusRing.layoutMode = 'NONE';
        overlay(focusRing);
        focusRing.x = focusRing.y = -ringOffset;
        focusRing.constraints = { horizontal: 'STRETCH', vertical: 'STRETCH' };
        focusRing.cornerRadius = n['size-80'] + ringOffset;
        focusRing.strokeAlign = 'INSIDE';
        focusRing.strokeWeight = n['size-20'];
        focusRing.fills = [];
        focusRing.visible = focused;
        bindStroke(focusRing, 'color-grey-default-grey');

        if (isPage) {
          // Focus of the close button (not modeled in Foundation). Rule: the ring is OUTSIDE the
          // tappable area (the 48x48 "Close search" box) and sticks out 4px per side: 56x56 at
          // -4,-4, 2px stroke (INSIDE the 56x56 frame), radius 12 (area radius 8 + 4).
          // Absolute, STRETCH, hidden by default, driven by the "Close focus" boolean property.
          const closeRing = frame(closeBox, 'Close focus ring');
          fixed(closeRing, closeSize + 2 * ringOffset, closeSize + 2 * ringOffset);
          closeRing.layoutMode = 'NONE';
          overlay(closeRing);
          closeRing.x = closeRing.y = -ringOffset;
          closeRing.constraints = { horizontal: 'STRETCH', vertical: 'STRETCH' };
          closeRing.cornerRadius = n['size-80'] + ringOffset;
          closeRing.strokeAlign = 'INSIDE';
          closeRing.strokeWeight = n['size-20'];
          closeRing.fills = [];
          closeRing.visible = false;
          bindStroke(closeRing, 'color-grey-default-grey');
        }
        searches.push(node);
      }
    }
  }
  const searchSet = register(
    'search',
    'UISearch',
    searches,
    'Context entry/search-page × State Default/Error/Disabled × Field focus Off/On, più State Pressing (solo entry: come Default, cambia solo il fill del campo in Background Grey) e State Typing (solo search-page) dal riferimento Foundation. Nessuno stato Hover. Disabled solo Field focus Off: un campo disabilitato non prende il focus; in Foundation esiste solo per entry, per search-page è derivato. Riga responsive: il campo è alto 48 e riempie la larghezza, icone e testo centrati, Close search resta 48x48. Field focus: bordo invariato più anello 2px Default Grey sempre esterno al campo (offset 4px, radius 12px) in entrambi i contesti, con vincoli STRETCH: segue la larghezza del campo. Typing: testo Default Grey (proprietà Search page value), cursore 1x16 (solo rappresentazione: in Angular è il cursore nativo dell’input) e icona cancella (disco pieno con X bianca) dentro il campo. Regola focus: anello sempre esterno all’area tappabile, 4px per lato (2px di vuoto + tratto 2px), come l’anello del campo. Il focus di chiudi e cancella non è in Foundation: Close focus ring 56x56 a -4,-4 (radius 12) attorno a Close search 48x48, Clear focus ring 32x32 a -4,-4 (radius 8) attorno a Clear search 24x24 (solo Typing), tratto 2px, nascosti, attivabili con le proprietà Close focus e Clear focus. Filled (entry) e il comportamento del pulsante cancella (clearLabel) sono gestiti dal codice Angular: filled mostra il testo al posto del placeholder. Il pulsante chiudi è visibile solo in search-page.',
  );
  // search-page has no Hover state any more. Remove its old variants only when nothing uses them;
  // a variant with instances stays (renamed to the new axis) so no instance is broken.
  for (const old of searchSet.children) {
    if (!/^search\/search-page\/hover\//.test(old.getPluginData(tag))) continue;
    if ((await old.getInstancesAsync()).length === 0) old.remove();
    else old.name = old.name.replace(', Focus=', ', Field focus=');
  }
  for (const node of searches) {
    const field = child(node, 'Field', 'FRAME');
    if (field.children.some((item) => item.getPluginData('bepower-role') === 'Search text')) {
      const searchText = child(field, 'Search text', 'FRAME');
      expose(searchSet, child(searchText, 'Search page value', 'TEXT'), 'Search page value', 'Via');
    } else {
      expose(searchSet, child(field, 'Placeholder', 'TEXT'), 'Placeholder', 'Cerca');
    }
    const closeRing = node
      .findAll((item) => item.getPluginData('bepower-role') === 'Close focus ring')
      .at(0);
    if (closeRing) exposeProperty(searchSet, closeRing, 'Close focus', 'BOOLEAN', false, 'visible');
    const clearRing = node
      .findAll((item) => item.getPluginData('bepower-role') === 'Clear focus ring')
      .at(0);
    if (clearRing) exposeProperty(searchSet, clearRing, 'Clear focus', 'BOOLEAN', false, 'visible');
  }

  const covered = new Set(['button', 'icon', ...library.map((item) => item.id)]);
  for (const id of Object.keys(DATA.components)) {
    if (!covered.has(id)) throw new Error(`Exported component has no Figma adapter: ${id}`);
  }
  return library;
}
