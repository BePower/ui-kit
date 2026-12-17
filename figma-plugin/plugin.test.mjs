import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { JSDOM } from 'jsdom';

const root = new URL('../', import.meta.url);
execFileSync(process.execPath, ['scripts/build-figma-plugin.mjs'], { cwd: root });
const source = readFileSync(new URL('dist/code.js', import.meta.url), 'utf8');
const data = JSON.parse(readFileSync(new URL('dist/tokens.json', import.meta.url), 'utf8'));
const { buildId } = JSON.parse(
  readFileSync(new URL('dist/build-info.json', import.meta.url), 'utf8'),
);

// Small in-memory Plugin API double. It checks lifecycle/identity, not Figma rendering.
function environment({ nativeSlots = true } = {}) {
  let pluginRunning = false;
  let sequence = 0;
  const stats = { findOneCalls: 0, yields: 0, slotDefinitionEdits: 0 };
  const makeId = () => `test:${++sequence}`;
  const allInstances = [];
  class Node {
    constructor(type) {
      this.id = makeId();
      this.type = type;
      this._children = [];
      this.parent = null;
      this.width = 100;
      this.height = 100;
      this.x = 0;
      this.y = 0;
      this.data = {};
      this._componentPropertyDefinitions = {};
      this._componentPropertyReferences = null;
      if (!nativeSlots && type === 'COMPONENT') this.createSlot = undefined;
      this.fills = type === 'VECTOR' ? [{ type: 'SOLID', color: { r: 1, g: 0, b: 0 } }] : [];
    }
    get layoutMode() {
      return this._layoutMode ?? (['FRAME', 'COMPONENT'].includes(this.type) ? 'NONE' : undefined);
    }
    set layoutMode(value) {
      this._layoutMode = value;
    }
    get layoutPositioning() {
      return this._layoutPositioning ?? 'AUTO';
    }
    set layoutPositioning(value) {
      // Real Figma API restriction (build 40a1430c246f failed on it).
      if (value === 'ABSOLUTE' && (!this.parent?.layoutMode || this.parent.layoutMode === 'NONE')) {
        throw new Error(
          'in set_layoutPositioning: Can only set layoutPositioning = ABSOLUTE if the parent node has layoutMode !== NONE',
        );
      }
      this._layoutPositioning = value;
    }
    get minWidth() {
      return this._minWidth ?? null;
    }
    set minWidth(value) {
      assert.ok(
        value === null || (typeof value === 'number' && Number.isFinite(value) && value > 0),
        'minWidth must be positive or null to unset',
      );
      this._minWidth = value;
    }
    get children() {
      return [...this._children];
    }
    get mainComponent() {
      if (pluginRunning) {
        throw new Error(
          'Cannot call mainComponent with documentAccess: dynamic-page. Use getMainComponentAsync.',
        );
      }
      return this._mainComponent;
    }
    set mainComponent(component) {
      this._mainComponent = component;
    }
    get componentPropertyReferences() {
      return this._componentPropertyReferences;
    }
    set componentPropertyReferences(refs) {
      assert.ok(
        refs !== null && typeof refs === 'object' && !Array.isArray(refs),
        'Expected object, received null',
      );
      for (let parent = this.parent; parent; parent = parent.parent) {
        if (parent.type === 'SLOT')
          throw new Error('Cannot set component property references on slot sublayer');
        if (parent.type === 'COMPONENT') break;
      }
      if (refs?.slotContentId) {
        assert.ok(['FRAME', 'SLOT'].includes(this.type), 'slot properties attach to frames only');
        let parent = this.parent;
        while (parent && !['COMPONENT', 'INSTANCE'].includes(parent.type)) parent = parent.parent;
        assert.ok(parent, 'slots must belong to a component or instance');
        const master = parent.type === 'INSTANCE' ? parent._mainComponent : parent;
        const owner = master.parent?.type === 'COMPONENT_SET' ? master.parent : master;
        assert.equal(owner.componentPropertyDefinitions[refs.slotContentId]?.type, 'SLOT');
        this.type = 'SLOT';
      }
      this._componentPropertyReferences = refs;
    }
    get componentPropertyDefinitions() {
      if (this.type === 'COMPONENT' && this.parent?.type === 'COMPONENT_SET') {
        throw new Error(
          'Can only get component property definitions of a component set or non-variant component',
        );
      }
      return this._componentPropertyDefinitions;
    }
    promoteProperties(child) {
      if (this.type === 'COMPONENT_SET' && child.type === 'COMPONENT') {
        Object.assign(this._componentPropertyDefinitions, child._componentPropertyDefinitions);
      }
    }
    appendChild(child) {
      assert.ok(!this.removed && !child.removed, 'cannot append a removed node');
      assert.ok(!(this.type === 'INSTANCE' && this.locked), 'cannot insert outside a native slot');
      child.detachForMove(this);
      this._children.push(child);
      child.parent = this;
      this.promoteProperties(child);
    }
    insertChild(index, child) {
      assert.ok(!this.removed && !child.removed, 'cannot insert into a removed node');
      assert.ok(!(this.type === 'INSTANCE' && this.locked), 'cannot insert outside a native slot');
      child.detachForMove(this);
      this._children.splice(index, 0, child);
      child.parent = this;
      this.promoteProperties(child);
    }
    detachForMove(destination) {
      const previous = this.parent;
      this.remove();
      // Figma does not support an empty component set. Moving its last variant
      // out invalidates the old set; reordering within the same set does not.
      if (
        previous?.type === 'COMPONENT_SET' &&
        previous !== destination &&
        !previous.children.length
      ) {
        previous.removed = true;
        previous.remove();
      }
    }
    remove() {
      if (this.parent) {
        this.parent._children = this.parent._children.filter((child) => child !== this);
        this.parent = null;
      }
    }
    findAll(predicate) {
      return this.children.flatMap((child) => [
        ...(predicate(child) ? [child] : []),
        ...child.findAll(predicate),
      ]);
    }
    findOne(predicate) {
      stats.findOneCalls++;
      return this.findAll(predicate)[0] || null;
    }
    setPluginData(key, value) {
      this.data[key] = value;
    }
    getPluginData(key) {
      return this.data[key] || '';
    }
    resize(width, height) {
      assert.ok(width > 0 && height > 0);
      this.width = width;
      this.height = height;
    }
    rescale(scale) {
      this.resize(this.width * scale, this.height * scale);
      for (const node of this.children) node.rescale(scale);
    }
    async setTextStyleIdAsync(id) {
      assert.ok(
        styles.some((style) => style.id === id),
        'sample links to an existing style',
      );
      this.textStyleId = id;
    }
    addComponentProperty(name, type, defaultValue) {
      if (this.type === 'COMPONENT' && this.parent?.type === 'COMPONENT_SET') {
        throw new Error('Can only add properties on a component set or non-variant component');
      }
      const id = `${name}#${makeId()}`;
      this.componentPropertyDefinitions[id] = { type, defaultValue };
      return id;
    }
    editComponentProperty(key, patch) {
      const definition = this.componentPropertyDefinitions[key];
      assert.ok(definition);
      if (definition.type === 'SLOT') {
        stats.slotDefinitionEdits++;
        assert.ok(!('defaultValue' in patch));
      }
      Object.assign(definition, patch);
      return key;
    }
    createSlot() {
      assert.equal(this.type, 'COMPONENT');
      const owner = this.parent?.type === 'COMPONENT_SET' ? this.parent : this;
      const slot = new Node('FRAME');
      this.appendChild(slot);
      slot.componentPropertyReferences = {
        slotContentId: owner.addComponentProperty('Slot', 'SLOT', ''),
      };
      return slot;
    }
    async getInstancesAsync() {
      return allInstances.filter((item) => item._mainComponent === this && !item.removed);
    }
    createInstance() {
      assert.equal(this.type, 'COMPONENT');
      const instance = new Node('INSTANCE');
      allInstances.push(instance);
      instance._mainComponent = this;
      instance.width = this.width;
      instance.height = this.height;
      instance.layoutMode = this.layoutMode;
      function copy(source, parent) {
        const clone =
          source.type === 'INSTANCE'
            ? source._mainComponent.createInstance()
            : new Node(source.type);
        clone.name = source.name;
        clone.data = { ...source.data };
        clone.width = source.width;
        clone.height = source.height;
        clone.visible = source.visible;
        clone.layoutMode = source.layoutMode;
        clone.characters = source.characters;
        parent.appendChild(clone);
        if (source.componentPropertyReferences) {
          // Inheritance during native instantiation is not a plugin setter operation.
          clone._componentPropertyReferences = { ...source.componentPropertyReferences };
        }
        if (source.type !== 'INSTANCE') for (const child of source.children) copy(child, clone);
      }
      for (const slot of this.children.filter((node) => node.type === 'SLOT')) copy(slot, instance);
      instance.locked = true;
      return instance;
    }
    async getMainComponentAsync() {
      assert.equal(this.type, 'INSTANCE');
      return this._mainComponent;
    }
    swapComponent(component) {
      assert.equal(this.type, 'INSTANCE');
      assert.equal(component.type, 'COMPONENT');
      this._mainComponent = component;
      this.layoutMode = component.layoutMode;
    }
    get componentProperties() {
      assert.equal(this.type, 'INSTANCE');
      const source = this._mainComponent;
      const owner = source.parent?.type === 'COMPONENT_SET' ? source.parent : source;
      return Object.fromEntries(
        Object.entries(owner.componentPropertyDefinitions).map(([key, definition]) => [
          key,
          { type: definition.type, value: this.overrides?.[key] ?? definition.defaultValue },
        ]),
      );
    }
    setProperties(properties) {
      assert.equal(this.type, 'INSTANCE');
      for (const [key, value] of Object.entries(properties)) {
        assert.ok(this.componentProperties[key], `unknown property ${key}`);
        assert.notEqual(this.componentProperties[key].type, 'SLOT', 'cannotSetSlotProperty');
        this.overrides = { ...this.overrides, [key]: value };
      }
    }
  }
  const document = new Node('DOCUMENT');
  const styles = [];
  const collections = [];
  const variables = [];
  const notices = [];
  const panels = [];
  const messages = [];
  const closes = [];
  const initial = new Node('PAGE');
  document.appendChild(initial);
  const figma = {
    root: document,
    currentPage: initial,
    loadFontAsync: async () => {},
    loadAllPagesAsync: async () => {},
    getLocalTextStylesAsync: async () => [...styles],
    setCurrentPageAsync: async (page) => {
      figma.currentPage = page;
    },
    createTextStyle: () => {
      const style = { id: makeId() };
      styles.push(style);
      return style;
    },
    variables: {
      getLocalVariableCollectionsAsync: async () => [...collections],
      getLocalVariablesAsync: async () => [...variables],
      createVariableCollection: (name) => {
        const collection = { id: makeId(), name, defaultModeId: 'default' };
        collections.push(collection);
        return collection;
      },
      createVariable: (name, collection, type) => {
        const variable = {
          id: makeId(),
          name,
          variableCollectionId: collection.id,
          type,
          setValueForMode(mode, value) {
            this.value = value;
          },
        };
        variables.push(variable);
        return variable;
      },
      setBoundVariableForPaint: (paint, field, variable) => ({
        ...paint,
        boundVariables: { [field]: { type: 'VARIABLE_ALIAS', id: variable.id } },
      }),
    },
    createPage: () => {
      const page = new Node('PAGE');
      document.appendChild(page);
      return page;
    },
    createNodeFromSvg: (svg) => {
      assert.match(svg, /<svg/);
      const frame = new Node('FRAME');
      frame.resize(
        parseFloat(svg.match(/<svg[^>]*\bwidth="([^"]+)"/)?.[1] || '24'),
        parseFloat(svg.match(/<svg[^>]*\bheight="([^"]+)"/)?.[1] || '24'),
      );
      frame.appendChild(new Node('VECTOR'));
      const outline = new Node('VECTOR');
      outline.name = 'Unfilled path';
      outline.fills = [];
      frame.appendChild(outline);
      return frame;
    },
    combineAsVariants: (nodes, page) => {
      const set = new Node('COMPONENT_SET');
      page.appendChild(set);
      nodes.forEach((node) => set.appendChild(node));
      return set;
    },
    viewport: { scrollAndZoomIntoView: () => {} },
    notify: (message) => notices.push(message),
    ui: { onmessage: null, postMessage: () => {} },
    showUI: (html, options) => {
      panels.push({ html, options });
      Promise.resolve().then(() => figma.ui.onmessage({ type: 'ready' }));
    },
  };
  for (const [method, type] of [
    ['createFrame', 'FRAME'],
    ['createComponent', 'COMPONENT'],
    ['createText', 'TEXT'],
    ['createRectangle', 'RECTANGLE'],
  ]) {
    figma[method] = () => {
      const node = new Node(type);
      figma.currentPage.appendChild(node);
      return node;
    };
  }
  async function run() {
    return new Promise((resolve, reject) => {
      pluginRunning = true;
      figma.closePlugin = (message) => {
        pluginRunning = false;
        closes.push(message);
        reject(new Error('Plugin closed before persistent status was delivered'));
      };
      figma.ui.postMessage = (message) => {
        messages.push(message);
        if (message.state === 'complete') {
          pluginRunning = false;
          resolve(`BePower ${message.buildId} · ${message.message}`);
        }
        if (message.state === 'error') {
          pluginRunning = false;
          reject(new Error(message.message));
        }
      };
      vm.runInNewContext(
        source,
        {
          figma,
          setTimeout: (callback, delay) =>
            setTimeout(() => {
              stats.yields++;
              callback();
            }, delay),
        },
        { timeout: 10000 },
      );
    });
  }
  return { figma, run, document, styles, variables, collections, panels, messages, closes, stats };
}

test('generated data retains repository mappings', () => {
  assert.match(buildId, /^[0-9a-f]{12}$/);
  assert.ok(source.startsWith(`const BUILD_ID = "${buildId}";`));
  assert.equal(data.fontFamily, 'Source Sans 3');
  assert.equal(data.button.height, 48);
  assert.equal(data.button.paddingX, 88);
  assert.equal(data.numbers['spacing-s'], 32);
  assert.equal(Object.keys(data.typography).length, 13);
  const svgs = readdirSync(new URL('../icons', import.meta.url)).filter((file) =>
    file.endsWith('.svg'),
  );
  assert.equal(
    Object.values(data.icons).reduce((sum, fills) => sum + Object.keys(fills).length, 0),
    svgs.length,
  );
  assert.deepEqual(
    Object.keys(data.icons).sort(),
    [...data.components.icon.inputs.name.values].sort(),
  );
  const pictogramSvgs = readdirSync(new URL('../pictograms', import.meta.url)).filter((file) =>
    file.endsWith('.svg'),
  );
  assert.equal(Object.keys(data.pictograms).length, pictogramSvgs.length);
  assert.deepEqual(
    Object.keys(data.pictograms).sort(),
    [...data.components.pictogram.inputs.name.values].sort(),
  );
  assert.ok(Object.values(data.pictograms).every((svg) => /<svg/.test(svg)));
  assert.equal(Object.keys(data.components).length, 16);
  assert.deepEqual(data.components.pictogram.inputs.size.values, ['s', 'm', 'l']);
  assert.equal(data.components.pictogram.inputs.size.default, "'m'");
  assert.equal(data.components.row.inputs.gap.default, "'none'");
  assert.equal(data.components.title.inputs.size.default, "'l'");
  assert.deepEqual(data.components.icon.inputs.size.values, ['16', '24', '32', '36', '40', '48']);
});

test('catalog generation preserves master IDs, properties and external content on rerun', async () => {
  const env = environment();
  await env.run();
  const tagged = (id) =>
    env.document.findOne((node) => node.getPluginData('bepower-source') === id);
  const masters = env.document.findAll((node) => node.type === 'COMPONENT');
  const iconCount =
    Object.values(data.icons).reduce((sum, fills) => sum + Object.keys(fills).length, 0) * 6;
  assert.equal(
    masters.filter((node) => node.getPluginData('bepower-source').startsWith('icon/')).length,
    iconCount,
  );
  for (const [name, fills] of Object.entries(data.icons)) {
    for (const fill of Object.keys(fills)) {
      for (const size of data.components.icon.inputs.size.values.map(Number)) {
        const master = tagged(`icon/${name}/${fill}${size === 24 ? '' : `/${size}`}`);
        assert.ok(master, `${name} / ${fill} / ${size}`);
        assert.equal(master.width, size);
        assert.equal(master.height, size);
        assert.equal(master.children[0].width, size);
        const outline = master.findOne((node) => node.name === 'Unfilled path');
        assert.equal(outline.fills.length, 0, 'preserves fill=none');
        const filled = master.findOne(
          (node) => node.type === 'VECTOR' && node.name !== 'Unfilled path',
        );
        assert.ok(filled.fills[0].boundVariables.color.id, 'binds filled paths to color variables');
      }
    }
  }
  const pictogramSizes = { s: 40, m: 80, l: 160 };
  for (const [name, svg] of Object.entries(data.pictograms)) {
    for (const [size, renderedSize] of Object.entries(pictogramSizes)) {
      const master = tagged(`pictogram/${name}/${size}`);
      assert.ok(master, `${name} / ${size}`);
      assert.equal(master.width, renderedSize);
      assert.equal(master.height, renderedSize);
      assert.equal(master.children[0].width, renderedSize);
      assert.equal(master.children[0].height, renderedSize);
      const filled = master.findOne((node) => node.type === 'VECTOR' && node.fills.length);
      assert.ok(filled, `${name} / ${size} retains authored fills`);
      assert.equal(filled.fills[0].boundVariables, undefined);
    }
    assert.match(svg, /(?:fill|stroke)="#[0-9A-Fa-f]{6}"/);
  }
  for (const id of Object.keys(data.components).filter((id) => !['button', 'icon'].includes(id))) {
    assert.ok(tagged(`components/${id}`), `exports native master set for ${id}`);
    if (id !== 'radio-card') assert.ok(tagged(`catalog/${id}`), `documents ${id}`);
  }
  assert.equal(tagged('buttons').children.length, 20);
  assert.equal(tagged('components/page').children.length, 50);
  assert.equal(tagged('components/bottom-sheet').children.length, 4);
  assert.equal(tagged('components/text').children.length, 7);
  assert.equal(tagged('components/title').children.length, 4);
  assert.equal(tagged('components/grid').children.length, 12);
  const rowInputs = data.components.row.inputs;
  const rowCount =
    rowInputs.gap.values.length * rowInputs.top.values.length * rowInputs.bottom.values.length;
  assert.equal(tagged('components/row').children.length, rowCount);
  for (const gap of rowInputs.gap.values) {
    for (const top of rowInputs.top.values) {
      for (const bottom of rowInputs.bottom.values) {
        const id =
          top === 'none' && bottom === 'none' ? `row/${gap}` : `row/${gap}/${top}/${bottom}`;
        const row = tagged(id);
        assert.ok(row, id);
        assert.equal(row.name, `gap=${gap}, top=${top}, bottom=${bottom}`);
        assert.equal(row.paddingTop, data.numbers[`spacing-${top}`]);
        assert.equal(row.paddingBottom, data.numbers[`spacing-${bottom}`]);
        assert.equal(row.layoutMode, 'VERTICAL');
        assert.equal(row.primaryAxisSizingMode, 'AUTO', 'row height hugs content plus padding');
        assert.equal(row.counterAxisSizingMode, 'FIXED');
        assert.equal(row.layoutAlign, 'STRETCH', 'every variant fills the grid width');
        assert.equal(row.layoutGrow, 0);
        assert.equal(row.width, data.numbers['size-360'] * 10);
        assert.equal(row.minWidth, null);
        const columns = row.children.find((node) => node.name === 'Columns');
        assert.equal(columns.type, 'SLOT');
        assert.equal(columns.itemSpacing, data.numbers[`spacing-${gap}`]);
        assert.equal(columns.layoutAlign, 'STRETCH');
        assert.equal(columns.width, row.width);
        assert.equal(columns.primaryAxisSizingMode, 'FIXED');
        assert.equal(columns.counterAxisSizingMode, 'AUTO');
        assert.equal(columns.layoutGrow, 0);
      }
    }
  }
  assert.equal(tagged('components/col').children.length, 14);
  assert.equal(tagged('components/p').children.length, 3);
  assert.equal(tagged('components/progress-bar').children.length, 5);
  const radioCardSet = tagged('components/radio-card');
  assert.equal(radioCardSet.children.length, 5);
  assert.deepEqual(
    radioCardSet.children.map((node) => node.getPluginData('bepower-source')),
    [
      'radio-card/default',
      'radio-card/selected',
      'radio-card/error',
      'radio-card/disabled',
      'radio-card/focus',
    ],
  );
  assert.equal(tagged('components/radio-card/title-only').children.length, 5);
  assert.equal(tagged('components/radio-card/description-only').children.length, 5);
  const radioDefault = tagged('radio-card/default');
  const radioSelected = tagged('radio-card/selected');
  const radioFocus = tagged('radio-card/focus');
  assert.equal(radioDefault.width, 327);
  assert.equal(radioDefault.height, 98);
  assert.equal(radioDefault.layoutAlign, 'STRETCH');
  assert.equal(radioDefault.counterAxisSizingMode, 'AUTO');
  const radioCopy = radioDefault.children.find((node) => node.name === 'Copy');
  assert.equal(radioCopy.layoutGrow, 1, 'copy shrinks to the available column width');
  assert.equal(radioCopy.minWidth, null);
  assert.equal(radioCopy.primaryAxisSizingMode, 'AUTO', 'wrapped text grows the card height');
  assert.equal(radioDefault.cornerRadius, 16);
  assert.equal(radioDefault.paddingLeft, 16);
  assert.equal(radioDefault.itemSpacing, 16);
  assert.equal(radioDefault.strokeWeight, 1);
  assert.equal(radioSelected.strokeWeight, 2);
  const radioCircle = radioDefault.findOne(
    (node) => node.getPluginData('bepower-role') === 'Radio circle',
  );
  assert.equal(radioCircle.width, 18);
  assert.equal(radioCircle.height, 18);
  assert.equal(radioCircle.strokeWeight, 1.5);
  const selectedDot = radioSelected.findOne(
    (node) => node.getPluginData('bepower-role') === 'Selected dot',
  );
  assert.equal(selectedDot.visible, true);
  assert.equal(selectedDot.width, 12);
  const focusRing = radioFocus.findOne(
    (node) => node.getPluginData('bepower-role') === 'Focus ring',
  );
  assert.equal(focusRing.visible, true);
  assert.equal(focusRing.width, 335);
  assert.equal(focusRing.height, 106);
  assert.equal(focusRing.x, -4);
  const radioTitleOnly = tagged('radio-card/title-only/default');
  const radioDescriptionOnly = tagged('radio-card/description-only/default');
  assert.equal(radioTitleOnly.height, 58);
  assert.equal(radioDescriptionOnly.height, 68);
  assert.ok(radioTitleOnly.findOne((node) => node.name === 'Title'));
  assert.ok(
    radioTitleOnly.findOne((node) => node.name === 'Description') === null,
    'title-only card has no description',
  );
  assert.ok(
    radioDescriptionOnly.findOne((node) => node.name === 'Title') === null,
    'description-only card has no title',
  );
  assert.ok(radioDescriptionOnly.findOne((node) => node.name === 'Description'));
  const radioButtonSet = tagged('components/radio-button');
  assert.equal(radioButtonSet.children.length, 10);
  const radioButtonSimple = tagged('radio-button/simple-default');
  const radioButtonDescription = tagged('radio-button/description-default');
  const radioButtonSelected = tagged('radio-button/simple-selected');
  const radioButtonFocus = tagged('radio-button/description-focus');
  assert.equal(radioButtonSimple.width, 210);
  assert.equal(radioButtonSimple.height, 24);
  assert.equal(radioButtonDescription.width, 232);
  assert.equal(radioButtonDescription.height, 60);
  assert.equal(radioButtonSimple.itemSpacing, 8);
  assert.equal(
    radioButtonSelected.findOne((node) => node.getPluginData('bepower-role') === 'Selected dot')
      .visible,
    true,
  );
  const radioButtonRing = radioButtonFocus.findOne(
    (node) => node.getPluginData('bepower-role') === 'Focus ring',
  );
  assert.equal(radioButtonRing.width, 240);
  assert.equal(radioButtonRing.height, 68);
  assert.equal(radioButtonRing.x, -4);
  assert.equal(radioButtonRing.cornerRadius, 4);
  const radioButtonSimpleCopy = radioButtonSimple.findOne(
    (node) => node.getPluginData('bepower-role') === 'Copy',
  );
  const radioButtonDescriptionCopy = radioButtonDescription.findOne(
    (node) => node.getPluginData('bepower-role') === 'Copy',
  );
  assert.equal(radioButtonSimpleCopy.width, 178);
  assert.equal(radioButtonSimpleCopy.height, 24);
  assert.equal(radioButtonSimpleCopy.findAll((node) => node.type === 'TEXT').length, 1);
  assert.equal(radioButtonDescriptionCopy.width, 200);
  assert.equal(radioButtonDescriptionCopy.height, 60);
  assert.equal(radioButtonDescriptionCopy.findAll((node) => node.type === 'TEXT').length, 2);
  assert.ok(radioButtonSimple.findOne((node) => node.type === 'TEXT' && node.name === 'Label'));
  assert.ok(
    radioButtonDescription.findOne((node) => node.type === 'TEXT' && node.name === 'Title'),
  );
  assert.ok(
    radioButtonDescription.findOne((node) => node.type === 'TEXT' && node.name === 'Description'),
  );
  assert.ok(
    Object.keys(radioButtonSet.componentPropertyDefinitions).some((name) =>
      name.startsWith('Label#'),
    ),
  );
  assert.ok(
    Object.keys(radioButtonSet.componentPropertyDefinitions).some((name) =>
      name.startsWith('Description#'),
    ),
  );
  const pictogramSet = tagged('components/pictogram');
  assert.equal(pictogramSet.children.length, 66);
  assert.match(pictogramSet.description, /Contextual per il contesto/);
  assert.match(pictogramSet.description, /Status per esiti oggettivi/);
  assert.match(pictogramSet.description, /Guida completa nella pagina _Pictogram/);
  assert.ok(pictogramSet.description.length < 260, 'set description stays scannable in Details');
  assert.match(tagged('pictogram/positive/m').description, /^Status ·/);
  assert.match(tagged('pictogram/wallet/m').description, /^Contextual ·/);
  assert.match(tagged('pictogram/wallet/m').description, /Decorativo: accompagna sempre un testo/);
  const pictogramCatalog = tagged('catalog/pictogram');
  const guidelineCards = pictogramCatalog.findAll((node) => node.name?.startsWith('Guideline / '));
  assert.deepEqual(
    guidelineCards.map((node) => node.name),
    ['Guideline / Contextual', 'Guideline / Status', 'Guideline / Feedback · non disponibile'],
  );
  assert.equal(
    guidelineCards.filter((node) => node.findOne((child) => child.type === 'INSTANCE')).length,
    2,
  );
  const pictogramDocumentation = pictogramCatalog
    .findAll((node) => node.type === 'TEXT')
    .map((node) => node.characters);
  for (const expected of [
    'Di cosa parla questa schermata?',
    'Cosa è successo?',
    'Come valuta l’utente l’esperienza?',
    'DO · Accompagna sempre il pittogramma con un testo: il componente è decorativo.',
    'DON’T · Non usare volti Happy, Neutral o Sad per rappresentare automaticamente successi o errori tecnici.',
  ]) {
    assert.ok(pictogramDocumentation.includes(expected), `documents guideline: ${expected}`);
  }
  const searchSet = tagged('components/search');
  // 2 contexts × (Default, Error × Field focus Off/On + Disabled Off) + entry Pressing + search-page
  // Typing, both × Off/On = 14 variants. No Hover anywhere.
  assert.equal(searchSet.children.length, 14);
  assert.deepEqual(
    [...new Set(searchSet.children.map((node) => node.getPluginData('bepower-source')))].length,
    14,
  );
  assert.ok(
    searchSet.children.every((node) => /, Field focus=(On|Off)$/.test(node.name)),
    'axis is Field focus',
  );
  assert.ok(!searchSet.children.some((node) => /Hover|, Focus=/.test(node.name)));
  assert.ok(!searchSet.children.some((node) => node.name.includes('search-page, State=Pressing')));
  assert.ok(!tagged('search/search-page/hover/off'));
  assert.ok(!tagged('search/entry/typing/off'), 'Typing only in search-page');
  assert.deepEqual(
    searchSet.children
      .filter((node) => node.name.startsWith('Context=entry'))
      .map((node) => node.name.match(/State=(\w+)/)[1])
      .filter((name, index, all) => all.indexOf(name) === index),
    ['Default', 'Pressing', 'Error', 'Disabled'],
  );
  for (const context of ['entry', 'search-page']) {
    assert.ok(tagged(`search/${context}/disabled/off`), `${context} has a Disabled variant`);
  }
  const searchEntry = tagged('search/entry/default/off');
  const searchPage = tagged('search/search-page/error/on');
  const closeBoxOf = (node) =>
    node.children.find((child) => child.getPluginData('bepower-role') === 'Close search');
  const closeOf = (node) =>
    closeBoxOf(node).children.find((child) => child.getPluginData('bepower-role') === 'Close');
  assert.equal(closeBoxOf(searchEntry).visible, false);
  assert.equal(closeBoxOf(searchPage).visible, true);
  // Close search: 48x48 box, icon 24 centered, fixed size (never grows).
  for (const node of [searchEntry, searchPage]) {
    const box = closeBoxOf(node);
    assert.equal(box.width, 48);
    assert.equal(box.height, 48);
    assert.equal(box.layoutGrow, 0);
    assert.equal(box.primaryAxisAlignItems, 'CENTER');
    assert.equal(box.counterAxisAlignItems, 'CENTER');
    assert.equal(closeOf(node).parent, box);
    assert.equal(node.children.indexOf(box), 1);
  }
  // Responsive row: root keeps a fixed example width, the Field fills, no width read from a master.
  const pageField = searchPage.children.find(
    (child) => child.getPluginData('bepower-role') === 'Field',
  );
  assert.equal(pageField.layoutGrow, 1);
  assert.equal(closeBoxOf(searchPage).layoutGrow, 0);
  assert.equal(searchPage.counterAxisSizingMode, 'AUTO');
  assert.equal(searchEntry.width, 327);
  const ringOf = (node) =>
    node.children.find((child) => child.getPluginData('bepower-role') === 'Focus ring');
  const fieldOf = (node) =>
    node.children.find((child) => child.getPluginData('bepower-role') === 'Field');
  const entryFocused = tagged('search/entry/default/on');
  assert.equal(ringOf(searchEntry).visible, false);
  assert.equal(ringOf(entryFocused).visible, true);
  assert.equal(ringOf(entryFocused).strokeWeight, 2);
  assert.equal(ringOf(entryFocused).x, -4);
  assert.equal(ringOf(entryFocused).cornerRadius, 12);
  assert.equal(ringOf(searchPage).x, -4);
  assert.equal(ringOf(searchPage).cornerRadius, 12);
  // The ring is a child of the variant root, absolute, always 4px OUTSIDE the Field, and follows
  // the Field width (STRETCH constraints, no fixed 351x50 / 335x34). The root height must hug the
  // 48px Field: a taller root centers the Field below the ring.
  for (const [node, width] of [
    [entryFocused, 327 + 8],
    [searchPage, 327 - 8 - 48 + 8],
  ]) {
    const ring = ringOf(node);
    assert.equal(ring.parent, node);
    assert.equal(ring.layoutPositioning, 'ABSOLUTE');
    assert.equal(ring.x, -4);
    assert.equal(ring.y, -4);
    assert.equal(ring.width, width);
    assert.equal(ring.height, 48 + 8);
    assert.equal(fieldOf(node).height, 48);
    assert.equal(ring.constraints.horizontal, 'STRETCH');
    assert.equal(ring.constraints.vertical, 'STRETCH');
    assert.equal(node.clipsContent, false);
    assert.equal(ring.strokeAlign, 'INSIDE');
    assert.equal(node.counterAxisSizingMode, 'AUTO');
    assert.equal(node.layoutMode, 'HORIZONTAL');
    assert.equal(
      node.children.filter((child) => child.getPluginData('bepower-role') === 'Focus ring').length,
      1,
    );
  }
  // Every Search variant: Field 48 high, vertical padding 0, content centered, root hugs the Field,
  // the 48x48 Close box fills the 48 row, the Focus ring follows (48 + 2 * 4 at -4).
  const allSearch = env.document.findAll((node) =>
    /^search\/(entry|search-page)\//.test(node.getPluginData('bepower-source') || ''),
  );
  for (const node of allSearch) {
    const field = fieldOf(node);
    assert.equal(field.height, 48, node.name);
    assert.equal(field.paddingTop, 0);
    assert.equal(field.paddingBottom, 0);
    assert.equal(field.counterAxisAlignItems, 'CENTER');
    assert.equal(node.counterAxisAlignItems, 'CENTER');
    assert.equal(node.counterAxisSizingMode, 'AUTO');
    assert.equal(closeBoxOf(node).height, 48);
    assert.equal(ringOf(node).height, 56, node.name);
    assert.equal(ringOf(node).y, -4);
  }
  assert.ok(allSearch.length >= 12);
  // Close focus (search-page only): hidden ring around the 48x48 box, bound to a property.
  const closeRingOf = (node) =>
    node.findAll((child) => child.getPluginData('bepower-role') === 'Close focus ring').at(0);
  assert.equal(closeRingOf(searchEntry), undefined);
  const closeRing = closeRingOf(searchPage);
  assert.equal(closeRing.visible, false);
  assert.equal(closeRing.layoutPositioning, 'ABSOLUTE');
  assert.equal(closeRing.parent, closeBoxOf(searchPage));
  // Focus rule: ring OUTSIDE the 48x48 tappable area, 4px per side -> 56x56 at -4,-4, radius 12.
  assert.equal(closeBoxOf(searchPage).width, 48);
  assert.equal(closeBoxOf(searchPage).height, 48);
  assert.equal(closeBoxOf(searchPage).clipsContent, false);
  assert.equal(closeRing.width, 56);
  assert.equal(closeRing.height, 56);
  assert.equal(closeRing.x, -4);
  assert.equal(closeRing.y, -4);
  assert.equal(closeRing.cornerRadius, 12);
  assert.equal(closeRing.strokeWeight, 2);
  assert.equal(closeRing.constraints.horizontal, 'STRETCH');
  assert.ok(closeRing.componentPropertyReferences.visible.startsWith('Close focus#'));
  // Typing (search-page): typed text in Default Grey, caret and the clear icon inside the Field.
  for (const focus of ['off', 'on']) {
    const typing = tagged(`search/search-page/typing/${focus}`);
    assert.ok(typing, `typing ${focus} variant`);
    assert.equal(ringOf(typing).visible, focus === 'on');
    const typingField = fieldOf(typing);
    assert.equal(typingField.strokeWeight, 2);
    const roles = typingField.children.map((item) => item.getPluginData('bepower-role'));
    assert.deepEqual(roles, ['Lens', 'Search text', 'Clear search']);
    assert.ok(!roles.includes('Placeholder'));
    const searchText = typingField.children[1];
    assert.deepEqual(
      searchText.children.map((item) => item.getPluginData('bepower-role')),
      ['Search page value', 'Text caret'],
    );
    assert.equal(searchText.children[0].characters, 'Via');
    assert.equal(searchText.children[1].width, 1);
    assert.equal(searchText.children[1].height, 16);
    assert.ok(searchText.children[0].fills[0].boundVariables, 'typed text bound to a color');
    assert.equal(typingField.children[2].width, 24);
    // Clear focus: ring OUTSIDE the 24x24 area, 4px per side -> 32x32 at -4,-4, radius 8, hidden by default.
    const clearArea = typingField.children[2];
    const clearRing = clearArea.children.find(
      (item) => item.getPluginData('bepower-role') === 'Clear focus ring',
    );
    assert.ok(clearRing, 'clear focus ring');
    assert.equal(clearArea.height, 24);
    assert.equal(clearArea.clipsContent, false);
    // The clear icon (from SVG) has no auto layout: Figma rejects ABSOLUTE there; x/y place the ring.
    assert.equal(clearArea.layoutMode, 'NONE');
    assert.equal(clearRing.layoutPositioning, 'AUTO');
    assert.equal(clearRing.width, 32);
    assert.equal(clearRing.height, 32);
    assert.equal(clearRing.x, -4);
    assert.equal(clearRing.y, -4);
    assert.equal(clearRing.cornerRadius, 8);
    assert.equal(clearRing.strokeWeight, 2);
    assert.equal(clearRing.visible, false);
    assert.ok(clearRing.componentPropertyReferences.visible.startsWith('Clear focus#'));
  }
  assert.equal(tagged('search/entry/default/off').children.length, 3);
  assert.ok(
    Object.keys(searchSet.componentPropertyDefinitions).some((name) =>
      name.startsWith('Search page value#'),
    ),
  );
  // Focus and Pressing keep the 1px border; only Typing thickens it. Pressing changes only the fill.
  assert.equal(fieldOf(entryFocused).strokeWeight, 1);
  const pressing = fieldOf(tagged('search/entry/pressing/off'));
  const entryDefault = fieldOf(searchEntry);
  assert.equal(pressing.strokeWeight, 1);
  assert.deepEqual({ ...pressing.strokes[0].color }, { ...entryDefault.strokes[0].color });
  assert.notDeepEqual({ ...pressing.fills[0].color }, { ...entryDefault.fills[0].color });
  assert.deepEqual(
    { ...pressing.fills[0].color },
    { r: 244 / 255, g: 244 / 255, b: 244 / 255 },
    'Background/Grey #F4F4F4',
  );
  assert.equal(fieldOf(tagged('search/entry/disabled/off')).strokeWeight, 1);
  assert.ok(
    Object.keys(searchSet.componentPropertyDefinitions).some((name) =>
      name.startsWith('Placeholder#'),
    ),
  );
  const inputSet = tagged('components/input-field');
  assert.equal(inputSet.children.length, 5);
  assert.deepEqual(
    inputSet.children.map((node) => node.getPluginData('bepower-source')),
    [
      'input-field/default',
      'input-field/typing',
      'input-field/filled',
      'input-field/disabled',
      'input-field/error',
    ],
  );
  const inputDefault = tagged('input-field/default');
  const inputLabel = inputDefault.children.find(
    (node) => node.getPluginData('bepower-role') === 'Label',
  );
  const inputField = inputDefault.children.find(
    (node) => node.getPluginData('bepower-role') === 'Field',
  );
  const inputBottom = inputDefault.children.find(
    (node) => node.getPluginData('bepower-role') === 'Bottom text',
  );
  assert.equal(inputDefault.width, 327);
  assert.equal(inputDefault.counterAxisSizingMode, 'FIXED');
  assert.equal(inputDefault.minWidth, 97);
  assert.equal(inputLabel.layoutAlign, 'STRETCH');
  assert.equal(inputField.width, 327);
  assert.equal(inputField.layoutAlign, 'STRETCH');
  assert.equal(inputBottom.layoutAlign, 'STRETCH');
  assert.equal(inputField.height, 48);
  assert.equal(inputField.cornerRadius, 8);
  assert.equal(inputField.strokeWeight, 1);
  assert.ok(inputField.fills[0].boundVariables.color.id);
  assert.ok(inputField.strokes[0].boundVariables.color.id);
  const inputPropertyTypes = Object.entries(inputSet.componentPropertyDefinitions).map(
    ([name, definition]) => [name.split('#')[0], definition.type],
  );
  for (const expected of [
    ['Label', 'TEXT'],
    ['Placeholder', 'TEXT'],
    ['Value', 'TEXT'],
    ['Bottom text value', 'TEXT'],
    ['Title', 'BOOLEAN'],
    ['Placeholder text', 'BOOLEAN'],
    ['Bottom text', 'BOOLEAN'],
    ['Left icon', 'BOOLEAN'],
    ['Right icon', 'BOOLEAN'],
    ['Left icon choice', 'INSTANCE_SWAP'],
    ['Right icon choice', 'INSTANCE_SWAP'],
  ]) {
    assert.ok(
      inputPropertyTypes.some(([name, type]) => name === expected[0] && type === expected[1]),
      `input exposes ${expected[0]} as ${expected[1]}`,
    );
  }
  for (const [setId, defaultId] of [
    ['icons', 'icon/arrow/fill'],
    ['components/title', 'title/l'],
    ['components/row', 'row/none'],
    ['components/grid', 'grid/false/xs'],
    ['components/pictogram', `pictogram/${data.components.pictogram.inputs.name.values[0]}/m`],
  ]) {
    assert.equal(tagged(setId).children[0].getPluginData('bepower-source'), defaultId);
  }
  assert.equal(
    masters.length,
    iconCount + 206 + rowCount + radioButtonSet.children.length + searchSet.children.length,
  );
  const masterIds = masters.map((node) => node.id);
  const radioSets = ['radio-card', 'radio-card/title-only', 'radio-card/description-only'].map(
    (id) => tagged(`components/${id}`),
  );
  const radioSetIds = radioSets.map((set) => set.id);
  const radioPropertyKeys = radioSets.map((set) =>
    Object.keys(set.componentPropertyDefinitions).sort(),
  );
  const button = tagged('button/primary/default');
  assert.equal(button.primaryAxisSizingMode, 'AUTO');
  assert.equal(button.minWidth, button.children.find((node) => node.name === 'Label').width + 176);
  assert.ok(button.width >= button.minWidth);
  const label = button.findOne((node) => node.type === 'TEXT');
  const property = label.componentPropertyReferences.characters;
  const board = tagged('foundations-board');
  const catalog = tagged('component-catalog');
  assert.ok(board && catalog);
  assert.equal(catalog.findAll((node) => node.type === 'INSTANCE').length, 20);
  assert.equal(
    tagged('icons-board').findAll((node) => node.type === 'INSTANCE').length,
    iconCount / 6,
  );
  const expectedPages = [
    '---- 👑 FOUNDATIONS ----',
    '_Color & Accessibility',
    '_Typography',
    '_Borders & Radius',
    '_Grids & Spacing',
    '_Icons',
    '_Shadow',
    '_Logo',
    '---- 🧩 COMPONENTS ----',
    '_Bottomsheet',
    '_Button',
    '_Col',
    '_Grid',
    '_InputField',
    '_P',
    '_Page',
    '_Pictogram',
    '_ProgressBar',
    '_RadioButton',
    '_RadioCard',
    '_Row',
    '_Search',
    '_Text',
    '_Title',
    '_Composition',
  ];
  assert.deepEqual(
    env.document.children.slice(0, expectedPages.length).map((node) => node.name),
    expectedPages,
  );
  const texts = env.document.findAll((node) => node.type === 'TEXT');
  for (const name of Object.keys(data.colors)) {
    assert.ok(
      texts.some((node) => node.characters === name),
      `documents ${name}`,
    );
  }
  for (const [name, value] of Object.entries(data.numbers)) {
    assert.ok(
      texts.some((node) => node.characters === `${name} · ${value}px`),
      `documents ${name}`,
    );
  }
  assert.equal(
    texts.filter((node) => node.characters === 'Energia per ogni nuovo viaggio').length,
    Object.keys(data.typography).length,
  );
  const custom = env.figma.createFrame();
  custom.name = 'Note personali';
  const originalButton = tagged('button/primary/default');
  const external = originalButton.createInstance();
  env.figma.currentPage.appendChild(external);
  const counts = [env.variables.length, env.styles.length, env.collections.length];
  // Recreate the previous pilot's icon location to exercise the migration path.
  tagged('pilot-page').appendChild(tagged('icons'));
  tagged('pilot-page').name = 'BePower · Repository pilot';
  tagged('foundations-page').name = 'BePower · Foundations';
  // Older bundles created both text layers, hiding the excluded one.
  const legacyText = [
    [radioTitleOnly, 'Description'],
    [radioDescriptionOnly, 'Title'],
  ].map(([card, role]) => {
    const label = env.figma.createText();
    label.name = role;
    label.setPluginData('bepower-role', role);
    label.visible = false;
    card.findOne((node) => node.name === 'Copy').appendChild(label);
    return label;
  });
  await env.run();
  assert.ok(
    legacyText.every((node) => node.parent === null),
    'removes legacy hidden text',
  );
  assert.ok(!radioTitleOnly.findOne((node) => node.name === 'Description'));
  assert.ok(!radioDescriptionOnly.findOne((node) => node.name === 'Title'));
  assert.deepEqual(
    ['radio-card', 'radio-card/title-only', 'radio-card/description-only'].map(
      (id) => tagged(`components/${id}`).id,
    ),
    radioSetIds,
    'radio card sets retain their IDs across updates from their catalog page',
  );
  assert.ok(radioSets.every((set) => !set.removed));
  assert.deepEqual(
    radioSets.map((set) => Object.keys(set.componentPropertyDefinitions).sort()),
    radioPropertyKeys,
  );
  assert.deepEqual(
    env.document
      .findAll((node) => node.type === 'COMPONENT')
      .map((node) => node.id)
      .sort(),
    [...masterIds].sort(),
  );
  assert.equal(tagged('foundations-board').id, board.id);
  assert.equal(tagged('component-catalog').id, catalog.id);
  assert.equal(
    tagged('button/primary/default').findOne((node) => node.type === 'TEXT').id,
    label.id,
  );
  assert.equal(label.componentPropertyReferences.characters, property);
  assert.ok(custom.parent);
  assert.ok(external.parent);
  assert.equal(external.mainComponent.id, originalButton.id);
  assert.deepEqual([env.variables.length, env.styles.length, env.collections.length], counts);
  assert.equal(env.document.children.length, expectedPages.length + 1);
  assert.equal(tagged('component-catalog').findAll((node) => node.type === 'INSTANCE').length, 20);
  assert.equal(tagged('icons').parent.name, '_Icons');
  assert.equal(tagged('buttons').parent.name, '_Button');
  for (const id of ['radio-card', 'radio-card/title-only', 'radio-card/description-only']) {
    assert.equal(tagged(`components/${id}`).parent.name, '_RadioCard');
  }
  assert.deepEqual(
    env.document.children.slice(0, expectedPages.length).map((node) => node.name),
    expectedPages,
  );
});

test('migrates the original six buttons and two arrow masters without replacing them', async () => {
  const env = environment();
  const { figma } = env;
  const pilot = figma.currentPage;
  pilot.name = 'BePower · Repository pilot';
  pilot.setPluginData('bepower-source', 'pilot-page');
  const originals = [];
  const buttons = [];
  for (const variant of ['primary', 'secondary', 'outlined']) {
    for (const state of ['default', 'disabled']) {
      const node = figma.createComponent();
      node.setPluginData('bepower-source', `button/${variant}/${state}`);
      node.name = `variant=${variant}, state=${state}`;
      const label = figma.createText();
      node.appendChild(label);
      label.name = 'Label';
      label.characters = 'Continua';
      const property = node.addComponentProperty('Label', 'TEXT', 'Continua');
      label.componentPropertyReferences = { characters: property };
      originals.push({ node, id: node.id, label, labelId: label.id, property });
      buttons.push(node);
    }
  }
  const buttonSet = figma.combineAsVariants(buttons, pilot);
  buttonSet.setPluginData('bepower-source', 'buttons');
  const arrows = [];
  for (const fill of ['fill', 'no-fill']) {
    const node = figma.createComponent();
    node.setPluginData('bepower-source', `icon/arrow/${fill}`);
    node.name = `fill=${fill}`;
    originals.push({ node, id: node.id });
    arrows.push(node);
  }
  const arrowSet = figma.combineAsVariants(arrows, pilot);
  arrowSet.setPluginData('bepower-source', 'icons');
  const work = figma.createPage();
  work.name = 'My work';
  const buttonInstance = buttons[0].createInstance();
  const arrowInstance = arrows[0].createInstance();
  work.appendChild(buttonInstance);
  work.appendChild(arrowInstance);
  await env.run();
  await env.run();
  for (const original of originals) {
    assert.equal(original.node.id, original.id);
    assert.ok(original.node.parent, 'legacy master is still attached');
    if (original.label) {
      assert.equal(
        original.node.findAll((node) => node.type === 'TEXT' && node.name === 'Label')[0].id,
        original.labelId,
      );
      assert.ok(original.node.parent.componentPropertyDefinitions[original.property]);
    }
  }
  assert.equal(buttonInstance.mainComponent, buttons[0]);
  assert.equal(arrowInstance.mainComponent, arrows[0]);
  assert.equal(buttonInstance.parent, work);
  assert.equal(arrowInstance.parent, work);
  assert.equal(buttonSet.parent.name, '_Button');
  assert.equal(arrowSet.parent.name, '_Icons');
  assert.equal(buttonSet.children.length, 20);
  assert.equal(arrowSet.children.length, 12);
});

test('unavailable repository font fails before modifying the document', async () => {
  const env = environment();
  env.figma.loadFontAsync = async () => {
    throw new Error('Source Sans 3 is unavailable');
  };
  await assert.rejects(env.run(), /Source Sans 3 is unavailable/);
  assert.equal(env.document.children.length, 1);
  assert.equal(env.document.children[0].children.length, 0);
  assert.equal(env.variables.length, 0);
  assert.equal(env.styles.length, 0);
  assert.equal(env.document.getPluginData('bepower-last-build'), '');
});

test('run reports distinguish creation from updates and identify the executed bundle', async () => {
  const env = environment();
  const first = await env.run();
  assert.ok(first.includes(buildId));
  const masterCount = env.document.findAll((node) => node.type === 'COMPONENT').length;
  assert.ok(first.includes(`0 master aggiornati · ${masterCount} creati`));
  assert.match(first, /nuovo bundle/);
  const ids = env.document
    .findAll((node) => node.type === 'COMPONENT')
    .map((node) => node.id)
    .sort();
  const second = await env.run();
  assert.ok(second.includes(buildId));
  assert.ok(second.includes(`${masterCount} master aggiornati · 0 creati`));
  assert.match(second, /stesso bundle/);
  assert.equal(env.document.getPluginData('bepower-last-build'), buildId);
  assert.deepEqual(JSON.parse(env.document.getPluginData('bepower-last-report')), {
    buildId,
    created: 0,
    updated: masterCount,
  });
  assert.deepEqual(
    env.document
      .findAll((node) => node.type === 'COMPONENT')
      .map((node) => node.id)
      .sort(),
    ids,
  );
});

test('shell toolbars fill the viewport and preserve title/footer IDs when upgrading old layouts', async () => {
  const env = environment();
  await env.run();
  const role = (node, name) =>
    node.children.find((child) => child.getPluginData('bepower-role') === name);
  const tagged = (id) =>
    env.document.findOne((node) => node.getPluginData('bepower-source') === id);
  const buttonWidth = tagged('button/primary/default').width;
  const shells = env.document.findAll(
    (node) =>
      node.type === 'COMPONENT' &&
      /^(page|bottom-sheet)\//.test(node.getPluginData('bepower-source')),
  );
  assert.equal(shells.length, 54);
  function checkShells() {
    for (const shell of shells) {
      const id = shell.getPluginData('bepower-source');
      const isPage = id.startsWith('page/');
      const header = role(shell, 'Header');
      const footer = role(shell, 'Footer slot');
      const cta = footer.children.find((node) => node.type === 'INSTANCE');
      assert.equal(header.width, shell.width, `${id}: full-width header`);
      assert.equal(header.layoutAlign, 'STRETCH');
      assert.equal(header.counterAxisSizingMode, 'FIXED');
      assert.equal(footer.width, shell.width, `${id}: full-width footer background`);
      assert.equal(footer.layoutAlign, 'STRETCH');
      assert.equal(footer.counterAxisSizingMode, 'FIXED');
      assert.equal(footer.primaryAxisSizingMode, 'AUTO', 'footer hugs height, not width');
      assert.equal(footer.visible, id.endsWith('/true'));
      assert.equal(footer.paddingLeft, 24);
      assert.equal(footer.paddingRight, 24);
      assert.equal(footer.paddingTop, 16);
      assert.equal(footer.paddingBottom, isPage ? 0 : 16);
      assert.equal(cta.width, shell.width - 48);
      assert.equal(cta.primaryAxisSizingMode, 'FIXED');
      assert.equal(cta.primaryAxisAlignItems, 'CENTER');
      assert.equal(cta.counterAxisAlignItems, 'CENTER');
      assert.equal(cta.layoutAlign, 'STRETCH');
      assert.ok(footer.fills[0].boundVariables.color.id);
      const body = role(shell, 'Body slot');
      assert.equal(body.layoutGrow, 1, 'body occupies remaining vertical space');
      assert.equal(body.layoutAlign, 'STRETCH');
      if (isPage) {
        const toolbar = role(header, 'Title toolbar');
        const title = role(toolbar, 'Title');
        assert.equal(header.paddingLeft, 0, 'padding belongs to the individual toolbars');
        assert.equal(toolbar.width, shell.width);
        assert.equal(toolbar.paddingLeft, 16);
        assert.equal(toolbar.paddingRight, 16);
        assert.equal(toolbar.paddingTop, 8);
        assert.equal(toolbar.paddingBottom, 16);
        assert.equal(title.textAlignHorizontal, 'CENTER');
        assert.equal(title.width, shell.width - 32);
        assert.equal(title.layoutAlign, 'STRETCH');
        assert.equal(
          header.children.filter((node) => node.getPluginData('bepower-role') === 'Title').length,
          0,
          'no duplicate title',
        );
        if (id.includes('/step/')) {
          const step = role(header, 'Step toolbar');
          assert.equal(step.width, shell.width);
          assert.equal(step.paddingLeft, 24);
          assert.equal(step.paddingRight, 24);
          assert.equal(step.paddingTop, 0);
          assert.equal(step.paddingBottom, 16);
          assert.equal(step.itemSpacing, 8);
          assert.equal(role(step, 'Step progress').width, shell.width - 48);
          assert.equal(role(step, 'Step label').textAlignHorizontal, 'RIGHT');
        }
      } else {
        assert.equal(header.primaryAxisAlignItems, 'MAX', 'close stays at the trailing edge');
        assert.equal(header.counterAxisAlignItems, 'CENTER');
        assert.equal(header.paddingLeft, 24);
        assert.equal(header.paddingRight, 24);
        assert.equal(header.paddingTop, 24);
        assert.equal(header.height, 64);
      }
    }
  }
  checkShells();
  const page = tagged('page/white/step/true');
  const header = role(page, 'Header');
  const toolbar = role(header, 'Title toolbar');
  const title = role(toolbar, 'Title');
  const references = title.componentPropertyReferences.characters;
  const footer = role(page, 'Footer slot');
  const cta = footer.children[0];
  const identities = [title.id, footer.id, cta.id];
  // Previous bundle placed title and step content directly in a padded header.
  header.appendChild(title);
  toolbar.remove();
  const step = role(header, 'Step toolbar');
  for (const child of step.children) header.appendChild(child);
  step.remove();
  header.paddingLeft = header.paddingRight = 16;
  footer.counterAxisSizingMode = 'AUTO';
  footer.resize(292, footer.height);
  cta.primaryAxisSizingMode = 'AUTO';
  cta.primaryAxisAlignItems = 'MIN';
  cta.counterAxisAlignItems = 'MIN';
  cta.resize(244, cta.height);
  await env.run();
  checkShells();
  assert.deepEqual(
    [role(role(header, 'Title toolbar'), 'Title').id, footer.id, cta.id],
    identities,
  );
  assert.equal(
    role(role(header, 'Title toolbar'), 'Title').componentPropertyReferences.characters,
    references,
  );
  assert.equal(
    tagged('button/primary/default').width,
    buttonWidth,
    'CTA resizing never changes the shared master',
  );
});

test('button labels stay centered and recover legacy stretching without replacing nodes', async () => {
  const env = environment();
  await env.run();
  const buttons = env.document.findAll(
    (node) =>
      node.type === 'COMPONENT' && node.getPluginData('bepower-source').startsWith('button/'),
  );
  const labels = buttons.flatMap((button) =>
    button.children.filter((node) => node.type === 'TEXT' && node.name === 'Label'),
  );
  assert.equal(labels.length, 8, 'default and inline text buttons');
  const original = labels.map((label) => [label.id, label.componentPropertyReferences.characters]);
  function check() {
    for (const label of labels) {
      assert.equal(label.parent.primaryAxisSizingMode, 'AUTO', 'text buttons hug longer labels');
      assert.equal(label.textAlignHorizontal, 'CENTER');
      assert.equal(label.textAlignVertical, 'CENTER');
      assert.equal(label.textAutoResize, 'WIDTH_AND_HEIGHT');
      assert.equal(label.layoutGrow, 0);
      assert.equal(label.layoutAlign, 'INHERIT');
      const content = label.parent.children.find((node) => node.name === 'Content');
      assert.equal(content.visible, false, 'empty custom content does not offset the label');
      assert.equal(content.layoutGrow, 0);
      assert.equal(content.primaryAxisAlignItems, 'CENTER');
    }
  }
  check();
  for (const label of labels) {
    label.textAlignHorizontal = 'LEFT';
    label.textAlignVertical = 'TOP';
    label.textAutoResize = 'HEIGHT';
    label.layoutGrow = 1;
    label.layoutAlign = 'STRETCH';
  }
  await env.run();
  check();
  assert.deepEqual(
    labels.map((label) => [label.id, label.componentPropertyReferences.characters]),
    original,
  );
});

test('compatible bundle and persistent panel safely render diagnostic messages', () => {
  const parsed = ts.createSourceFile(
    'code.js',
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JS,
  );
  function inspect(node) {
    assert.ok(!ts.isOptionalChain(node), 'optional chains must be transpiled');
    assert.ok(!ts.isSpreadAssignment(node), 'object spread must be transpiled');
    ts.forEachChild(node, inspect);
  }
  inspect(parsed);
  const html = parsed.statements
    .filter(ts.isVariableStatement)
    .flatMap((node) => node.declarationList.declarations)
    .find((node) => node.name.getText(parsed) === 'STATUS_HTML').initializer.text;
  // figcd reads both manifest paths unconditionally when uploading the bundle.
  const bundleDirectory = new URL('dist/', import.meta.url);
  const manifest = JSON.parse(readFileSync(new URL('manifest.json', bundleDirectory), 'utf8'));
  assert.equal(typeof manifest.main, 'string', 'publisher requires a main file');
  assert.equal(typeof manifest.ui, 'string', 'publisher requires a UI file');
  assert.equal(readFileSync(new URL(manifest.main, bundleDirectory), 'utf8'), source);
  assert.equal(readFileSync(new URL(manifest.ui, bundleDirectory), 'utf8'), html);
  const dom = new JSDOM(html, { runScripts: 'dangerously' });
  dom.window.dispatchEvent(
    new dom.window.MessageEvent('message', {
      source: null,
      data: {
        pluginMessage: { type: 'status', buildId, state: 'error', message: '<invalid> API error' },
      },
    }),
  );
  const status = dom.window.document.getElementById('status');
  assert.equal(status.textContent, `Build: ${buildId}\n\n<invalid> API error`);
  assert.equal(status.children.length, 0);
  assert.equal(status.dataset.state, 'error');
  dom.window.dispatchEvent(
    new dom.window.MessageEvent('message', {
      source: null,
      data: { pluginMessage: { type: 'status', buildId, state: 'unknown', message: 'ignored' } },
    }),
  );
  assert.equal(status.dataset.state, 'error', 'rejects malformed bridge payloads');
  dom.window.close();
});

test('panel stays open on success and reports the failing phase on API errors', async () => {
  const env = environment();
  await env.run();
  assert.equal(
    env.stats.findOneCalls,
    0,
    'master lookup uses one index, not repeated tree searches',
  );
  assert.ok(env.stats.yields > 1, 'large updates yield actual event-loop turns');
  assert.equal(env.panels.length, 1);
  assert.ok(env.messages.some((message) => message.message.includes('Source Sans 3')));
  assert.equal(env.messages.at(-1).state, 'complete');
  assert.equal(env.messages.at(-1).buildId, buildId);
  assert.equal(env.closes.length, 0);
  const failed = environment();
  failed.figma.loadAllPagesAsync = async () => {
    throw new Error('Page loading failed');
  };
  await assert.rejects(failed.run(), /Page loading failed/);
  assert.equal(failed.messages.at(-1).state, 'error');
  assert.match(failed.messages.at(-1).message, /Caricamento delle pagine Figma/);
  assert.equal(failed.document.getPluginData('bepower-last-build'), '');
  assert.equal(failed.closes.length, 0);
});

test('document updates wait for a delayed UI handshake', async () => {
  const env = environment();
  env.figma.showUI = () => {};
  const pending = env.run();
  await new Promise(setImmediate);
  assert.equal(env.messages.length, 0);
  assert.equal(env.document.children.length, 1);
  assert.equal(env.document.children[0].children.length, 0);
  assert.equal(env.variables.length, 0, 'no mutation before UI connection');
  env.figma.ui.onmessage({ type: 'ready' });
  await pending;
  assert.equal(env.messages.at(-1).state, 'complete');
});

test('UI retries a lost ready message and accepts a proxied status response', () => {
  const parsed = ts.createSourceFile(
    'code.js',
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JS,
  );
  const html = parsed.statements
    .filter(ts.isVariableStatement)
    .flatMap((node) => node.declarationList.declarations)
    .find((node) => node.name.getText(parsed) === 'STATUS_HTML').initializer.text;
  const requests = [];
  const cleared = [];
  let retry;
  let timeout;
  const dom = new JSDOM(html, {
    runScripts: 'dangerously',
    beforeParse(window) {
      window.postMessage = (message) => requests.push(message);
      window.setInterval = (callback) => {
        retry = callback;
        return 1;
      };
      window.clearInterval = (id) => cleared.push(id);
      window.setTimeout = (callback) => {
        timeout = callback;
        return 2;
      };
      window.clearTimeout = (id) => cleared.push(id);
    },
  });
  assert.equal(requests.length, 1);
  retry();
  assert.equal(requests.length, 2, 'retries if the original ready message was lost');
  timeout();
  assert.match(dom.window.document.getElementById('status').textContent, /non riceve lo stato/);
  dom.window.dispatchEvent(
    new dom.window.MessageEvent('message', {
      source: null,
      data: {
        pluginMessage: { type: 'status', state: 'complete', buildId, message: 'Completato' },
      },
    }),
  );
  assert.deepEqual(cleared, [1, 2]);
  assert.match(dom.window.document.getElementById('status').textContent, /Completato/);
  dom.window.close();
});

test('variant text properties are owned by the set and keep legacy reference IDs', async () => {
  const env = environment();
  const { figma } = env;
  const components = [];
  const labels = [];
  for (const variant of ['primary', 'secondary']) {
    const component = figma.createComponent();
    component.setPluginData('bepower-source', `button/${variant}/default`);
    const label = figma.createText();
    label.name = 'Label';
    component.appendChild(label);
    components.push(component);
    labels.push(label);
  }
  const set = figma.combineAsVariants(components, figma.currentPage);
  set.setPluginData('bepower-source', 'buttons');
  const boolean = set.addComponentProperty('Label', 'BOOLEAN', false);
  const canonical = set.addComponentProperty('Label', 'TEXT', 'Continua');
  const legacy = set.addComponentProperty('Label', 'TEXT', 'Continua');
  labels[0].componentPropertyReferences = { characters: legacy };
  assert.throws(() => components[0].componentPropertyDefinitions, /component set or non-variant/);
  assert.throws(
    () => components[0].addComponentProperty('Wrong', 'TEXT', ''),
    /component set or non-variant/,
  );
  await env.run();
  assert.equal(
    labels[0].componentPropertyReferences.characters,
    legacy,
    'retains a noncanonical legacy ID',
  );
  assert.equal(
    labels[1].componentPropertyReferences.characters,
    canonical,
    'fallback selects TEXT, not BOOLEAN',
  );
  assert.notEqual(labels[1].componentPropertyReferences.characters, boolean);
  const propertyKeys = Object.keys(set.componentPropertyDefinitions).sort();
  await env.run();
  assert.equal(labels[0].componentPropertyReferences.characters, legacy);
  assert.equal(labels[1].componentPropertyReferences.characters, canonical);
  assert.deepEqual(
    Object.keys(set.componentPropertyDefinitions).sort(),
    propertyKeys,
    'does not add duplicate properties',
  );
});

test('all exposed text references remain valid at the property owner across repeated runs', async () => {
  const env = environment();
  function snapshot() {
    const references = [];
    const definitions = [];
    for (const master of env.document.findAll((node) => node.type === 'COMPONENT')) {
      const owner = master.parent.type === 'COMPONENT_SET' ? master.parent : master;
      const ownText = [];
      function collect(parent) {
        for (const child of parent.children) {
          if (child.type === 'INSTANCE') continue;
          if (child.type === 'TEXT') ownText.push(child);
          else collect(child);
        }
      }
      collect(master);
      for (const node of ownText) {
        const property = node.componentPropertyReferences?.characters;
        if (!property) continue;
        assert.equal(owner.componentPropertyDefinitions[property]?.type, 'TEXT');
        references.push(`${master.id}:${node.id}:${property}`);
      }
    }
    for (const set of env.document.findAll((node) => node.type === 'COMPONENT_SET')) {
      definitions.push(
        `${set.id}:${Object.keys(set.componentPropertyDefinitions).sort().join(',')}`,
      );
    }
    return { references: references.sort(), definitions: definitions.sort() };
  }
  await env.run();
  const original = snapshot();
  assert.ok(original.references.length > 100);
  await env.run();
  assert.deepEqual(snapshot(), original);
});

test('containers expose open native slots; only icon choices use instance swaps', async () => {
  const env = environment();
  await env.run();
  const tagged = (id) =>
    env.document.findOne((node) => node.getPluginData('bepower-source') === id);
  const role = (node, name) =>
    node.children.find((child) => child.getPluginData('bepower-role') === name);
  const owner = (node) => (node.parent.type === 'COMPONENT_SET' ? node.parent : node);
  const assertSlot = (master, slot) => {
    assert.equal(slot.type, 'SLOT');
    const definition =
      owner(master).componentPropertyDefinitions[slot.componentPropertyReferences.slotContentId];
    assert.equal(definition.type, 'SLOT');
    assert.equal(definition.slotSettings.maxChildren, null);
    assert.equal(definition.slotSettings.minChildren, 0);
    assert.equal(definition.slotSettings.allowPreferredValuesOnly, false);
  };
  const assertSwap = (master, instance, targetId) => {
    assert.equal(instance.type, 'INSTANCE');
    assert.equal(instance.mainComponent, tagged(targetId));
    const property = instance.componentPropertyReferences.mainComponent;
    assert.equal(owner(master).componentPropertyDefinitions[property].type, 'INSTANCE_SWAP');
    assert.equal(
      owner(master).componentPropertyDefinitions[property].defaultValue,
      tagged(targetId).id,
    );
    return property;
  };
  for (const id of ['page/white/white/true', 'bottom-sheet/true/true']) {
    const master = tagged(id);
    const body = role(master, 'Body slot');
    assertSlot(master, body);
    assert.equal(role(body, 'Projected component').mainComponent, tagged('grid/false/xs'));
    assert.equal(role(body, 'Content').visible, false);
    assertSlot(master, role(master, 'Footer slot'));
  }
  const grid = tagged('grid/false/xs');
  assertSlot(grid, role(grid, 'Content slot'));
  const row = tagged('row/xxs');
  assertSlot(row, role(row, 'Columns'));
  assert.equal(role(row, 'Columns').children.filter((node) => node.type === 'INSTANCE').length, 2);
  const col = tagged('col/equal');
  const colSlot = role(col, 'Content slot');
  assertSlot(col, colSlot);
  const button = tagged('button/primary/default');
  assertSlot(button, role(button, 'Button content'));
  for (const name of ['Leading icon', 'Trailing icon']) {
    const icon = role(button, name);
    assertSwap(button, icon, 'icon/plus/no-fill');
    assert.equal(icon.visible, false);
    assert.equal(
      owner(button).componentPropertyDefinitions[icon.componentPropertyReferences.visible].type,
      'BOOLEAN',
    );
  }
  assertSwap(
    tagged('button/primary/default/icon'),
    role(tagged('button/primary/default/icon'), 'Icon slot'),
    'icon/plus/no-fill',
  );
  const userPage = env.figma.createPage();
  userPage.name = 'Personal compositions';
  const userCol = col.createInstance();
  userPage.appendChild(userCol);
  const userSlot = role(userCol, 'Content slot');
  const property = userSlot.componentPropertyReferences.slotContentId;
  assert.throws(() => userCol.setProperties({ [property]: 'wrong' }), /cannotSetSlotProperty/);
  const custom = tagged('composition/content').createInstance();
  userSlot.appendChild(custom);
  const originalId = colSlot.id;
  await env.run();
  assert.equal(role(col, 'Content slot').id, originalId);
  assert.equal(custom.parent, userSlot);
});

test('row updates preserve renamed slot bindings, authored defaults and intentionally empty slots', async () => {
  const env = environment();
  await env.run();
  const tagged = (id) =>
    env.document.findOne((node) => node.getPluginData('bepower-source') === id);
  const row = tagged('row/xxs');
  const columns = row.children.find((node) => node.name === 'Columns');
  const definitions = row.parent.componentPropertyDefinitions;
  const oldKey = columns.componentPropertyReferences.slotContentId;
  const newKey = oldKey.replace(/^Columns#/, 'My columns#');
  definitions[newKey] = definitions[oldKey];
  delete definitions[oldKey];
  for (const master of row.parent.children) {
    const slot = master.children.find((node) => node.name === 'Columns');
    if (slot.componentPropertyReferences.slotContentId === oldKey) {
      slot.componentPropertyReferences = { slotContentId: newKey };
    }
  }
  const authored = columns.children[0];
  authored.swapComponent(tagged('col/6'));
  authored.resize(123, 91);
  columns.children[1].remove();
  const gridSlot = tagged('grid/true/xxs').children.find((node) => node.type === 'SLOT');
  gridSlot.children.forEach((node) => node.remove());
  const keys = Object.keys(definitions).sort();
  const edits = env.stats.slotDefinitionEdits;
  // Reproduce the old gap-only library before top/bottom variants were added.
  for (const master of row.parent.children) {
    const parts = master.getPluginData('bepower-source').split('/');
    if (parts.length > 2) master.remove();
    else master.name = `gap=${parts[1]}`;
  }
  const ids = [row.id, columns.id, authored.id];
  await env.run();
  assert.deepEqual([row.id, columns.id, authored.id], ids);
  assert.equal(columns.componentPropertyReferences.slotContentId, newKey);
  assert.deepEqual(Object.keys(definitions).sort(), keys);
  assert.deepEqual(
    columns.children.map((node) => node.id),
    [authored.id],
  );
  assert.equal(authored.mainComponent.id, tagged('col/6').id);
  assert.equal(authored.width, 123);
  assert.equal(authored.height, 91);
  assert.equal(gridSlot.children.length, 0, 'empty slot stays empty');
  assert.equal(
    env.stats.slotDefinitionEdits,
    edits,
    'unchanged slot definitions are not rewritten',
  );
});

test('instances accept many rows, columns and page sections without detaching', async () => {
  const env = environment();
  await env.run();
  const tagged = (id) =>
    env.document.findOne((node) => node.getPluginData('bepower-source') === id);
  const role = (node, name) =>
    node.children.find((child) => child.getPluginData('bepower-role') === name);
  const page = tagged('page/white/white/true').createInstance();
  env.figma.currentPage.appendChild(page);
  assert.throws(
    () => page.appendChild(tagged('p/start').createInstance()),
    /outside a native slot/,
  );
  const body = role(page, 'Body slot');
  const grid = body.children.find((node) => node.type === 'INSTANCE');
  const rows = role(grid, 'Content slot');
  for (let index = 0; index < 4; index++) rows.appendChild(tagged('row/xxs').createInstance());
  assert.equal(rows.children.filter((node) => node.type === 'INSTANCE').length, 5);
  const firstRow = rows.children.find((node) => node.type === 'INSTANCE');
  const columns = role(firstRow, 'Columns');
  for (let index = 0; index < 5; index++) columns.appendChild(tagged('col/equal').createInstance());
  assert.equal(columns.children.length, 7);
  body.appendChild(tagged('title/m').createInstance());
  body.appendChild(tagged('grid/false/xs').createInstance());
  const footer = role(page, 'Footer slot');
  footer.appendChild(tagged('button/primary/default').createInstance());
  footer.appendChild(tagged('p/start').createInstance());
  assert.equal(footer.children.length, 3);
  columns.insertChild(0, columns.children.at(-1));
  rows.children.at(-1).remove();
  assert.equal(rows.children.filter((node) => node.type === 'INSTANCE').length, 4);
  const customIds = columns.children.map((node) => node.id);
  await env.run();
  assert.equal(page.type, 'INSTANCE');
  assert.deepEqual(
    columns.children.map((node) => node.id),
    customIds,
  );
  assert.equal(footer.children.length, 3);
});

test('legacy swap cleanup writes an object and preserves unrelated references', async () => {
  const env = environment();
  await env.run();
  const tagged = (id) =>
    env.document.findOne((node) => node.getPluginData('bepower-source') === id);
  const role = (node, name) =>
    node.children.find((child) => child.getPluginData('bepower-role') === name);
  const page = tagged('page/white/white/true');
  const projection = role(role(page, 'Body slot'), 'Projected component');
  assert.throws(() => {
    projection.componentPropertyReferences = null;
  }, /Expected object/);
  const owner = page.parent;
  const oldSwap = owner.addComponentProperty(
    'Old Body swap',
    'INSTANCE_SWAP',
    projection.mainComponent.id,
  );
  const visible = owner.addComponentProperty('Keep visibility', 'BOOLEAN', true);
  const originalParent = projection.parent;
  const originalIndex = originalParent.children.indexOf(projection);
  assert.throws(() => {
    projection.componentPropertyReferences = {};
  }, /slot sublayer/);
  page.appendChild(projection);
  projection.componentPropertyReferences = { mainComponent: oldSwap, visible };
  originalParent.insertChild(originalIndex, projection);
  const col = tagged('col/equal');
  const textProjection = role(role(col, 'Content slot'), 'Projected component');
  const oldContentSwap = col.parent.addComponentProperty(
    'Old Content swap',
    'INSTANCE_SWAP',
    textProjection.mainComponent.id,
  );
  const colParent = textProjection.parent;
  const colIndex = colParent.children.indexOf(textProjection);
  col.appendChild(textProjection);
  textProjection.componentPropertyReferences = { mainComponent: oldContentSwap };
  colParent.insertChild(colIndex, textProjection);
  const ids = [projection.id, textProjection.id];
  await env.run();
  assert.equal(projection.componentPropertyReferences.visible, visible);
  assert.equal(Object.keys(projection.componentPropertyReferences).length, 1);
  assert.equal(Object.keys(textProjection.componentPropertyReferences).length, 0);
  assert.deepEqual([projection.id, textProjection.id], ids);
  assert.ok(
    owner.componentPropertyDefinitions[oldSwap],
    'legacy property definitions are not deleted',
  );
});

test('unsupported native Slots runtime reports an error rather than a fixed swap fallback', async () => {
  const env = environment({ nativeSlots: false });
  await assert.rejects(env.run(), /non supporta gli slot nativi/);
  assert.equal(env.document.getPluginData('bepower-last-build'), '');
});

test('a partial-run button label is recovered from its slot without writing sublayer references', async () => {
  const env = environment();
  await env.run();
  const tagged = (id) =>
    env.document.findOne((node) => node.getPluginData('bepower-source') === id);
  const role = (node, name) =>
    node.children.find((child) => child.getPluginData('bepower-role') === name);
  const button = tagged('button/primary/default');
  const label = button.children.find((node) => node.type === 'TEXT' && node.name === 'Label');
  const labelId = label.id;
  const reference = label.componentPropertyReferences.characters;
  const content = role(button, 'Button content');
  assert.equal(label.visible, true);
  assert.equal(content.visible, false, 'custom content is opt-in; basic label stays compatible');
  content.appendChild(label); // Reproduce the previous bundle's partial migration.
  assert.throws(() => {
    label.componentPropertyReferences = { characters: reference };
  }, /slot sublayer/);
  const user = button.createInstance();
  env.figma.currentPage.appendChild(user);
  user.setProperties({ [reference]: 'Personal label' });
  const userSlot = role(user, 'Button content');
  const custom = env.figma.createText();
  custom.characters = 'Personal slot content';
  userSlot.appendChild(custom);
  await env.run();
  assert.equal(label.parent, button);
  assert.equal(label.id, labelId);
  assert.equal(label.componentPropertyReferences.characters, reference);
  assert.equal(user.componentProperties[reference].value, 'Personal label');
  assert.equal(custom.parent, userSlot);
});

test('generated hierarchy has no component dependency cycles', async () => {
  const env = environment();
  await env.run();
  const masters = env.document.findAll((node) => node.type === 'COMPONENT');
  const checked = new Set();
  const active = new Set();
  function inspect(master) {
    assert.ok(!active.has(master.id), `recursive dependency in ${master.name}`);
    if (checked.has(master.id)) return;
    active.add(master.id);
    for (const instance of master.findAll((node) => node.type === 'INSTANCE')) {
      inspect(instance.mainComponent);
    }
    active.delete(master.id);
    checked.add(master.id);
  }
  masters.forEach(inspect);
  assert.equal(checked.size, masters.length);
});

test('search variants left with a fixed tall root by 490c22b are updated in place', async () => {
  const env = environment();
  await env.run();
  const tagged = (id) =>
    env.document.findOne((node) => node.getPluginData('bepower-source') === id);
  const ids = [
    'search/entry/default/on',
    'search/search-page/default/on',
    'search/search-page/typing/on',
  ];
  const before = ids.map((id) => {
    const node = tagged(id);
    node.counterAxisSizingMode = 'FIXED'; // legacy: fixed at the empty master's height
    node.resize(327, 100);
    return [node.id, node.children.map((child) => child.id)];
  });
  const rings = () =>
    env.document.findAll((node) => node.getPluginData('bepower-role') === 'Focus ring').length;
  const count = rings();
  const roleCount = (role) =>
    env.document.findAll((node) => node.getPluginData('bepower-role') === role).length;
  const extras = ['Close focus ring', 'Clear search', 'Clear focus ring', 'Text caret'].map(
    roleCount,
  );
  assert.ok(extras.every((value) => value > 0));
  await env.run();
  assert.equal(rings(), count, 'rerun creates no second ring');
  assert.deepEqual(
    ['Close focus ring', 'Clear search', 'Clear focus ring', 'Text caret'].map(roleCount),
    extras,
    'rerun duplicates no close ring, clear icon or caret',
  );
  ids.forEach((id, index) => {
    const node = tagged(id);
    assert.equal(node.id, before[index][0]);
    assert.deepEqual(
      node.children.map((child) => child.id),
      before[index][1],
    );
    assert.equal(node.counterAxisSizingMode, 'AUTO');
  });
});

test('search state from c278761 migrates in place: Hover -> Pressing, Focus -> Field focus', async () => {
  const env = environment();
  await env.run();
  const tagged = (id) =>
    env.document.findOne((node) => node.getPluginData('bepower-source') === id);
  const all = () =>
    env.document.findAll((node) => node.getPluginData('bepower-source').startsWith('search/'));
  const set = tagged('components/search');
  const roleCount = (role) =>
    env.document.findAll((node) => node.getPluginData('bepower-role') === role).length;

  // Rebuild the c278761 shape: Hover in entry, the old axis name, a loose Close icon and ring.
  const pressingIds = ['off', 'on'].map((focus) => tagged(`search/entry/pressing/${focus}`).id);
  for (const node of all()) {
    node.name = node.name.replace(', Field focus=', ', Focus=');
    if (node.getPluginData('bepower-source').includes('/pressing/')) {
      node.setPluginData(
        'bepower-source',
        node.getPluginData('bepower-source').replace('pressing', 'hover'),
      );
      node.name = node.name.replace('Pressing', 'Hover');
    }
  }
  const page = tagged('search/search-page/default/on');
  const box = page.children.find((item) => item.getPluginData('bepower-role') === 'Close search');
  const closeIcon = box.children.find((item) => item.getPluginData('bepower-role') === 'Close');
  const closeRing = box.children.find(
    (item) => item.getPluginData('bepower-role') === 'Close focus ring',
  );
  page.appendChild(closeIcon);
  page.appendChild(closeRing);
  box.remove();
  const legacyHover = ['off', 'on'].map((focus) => {
    const node = env.figma.createComponent();
    node.setPluginData('bepower-source', `search/search-page/hover/${focus}`);
    node.name = `Context=search-page, State=Hover, Focus=${focus === 'on' ? 'On' : 'Off'}`;
    set.appendChild(node);
    return node;
  });
  const used = legacyHover[1].createInstance();
  env.figma.currentPage.appendChild(used);
  const before = { masters: all().length, ring: roleCount('Focus ring'), sets: set.id };
  const closeIds = [closeIcon.id, closeRing.id];

  await env.run();

  assert.equal(tagged('components/search').id, before.sets, 'same set');
  assert.deepEqual(
    ['off', 'on'].map((focus) => tagged(`search/entry/pressing/${focus}`).id),
    pressingIds,
    'Hover nodes became Pressing in place',
  );
  assert.ok(!tagged('search/entry/hover/off') && !tagged('search/entry/hover/on'));
  assert.ok(
    all()
      .filter((node) => !node.getPluginData('bepower-source').includes('/hover/'))
      .every((node) => /, Field focus=(On|Off)$/.test(node.name) && !/Hover/.test(node.name)),
  );
  assert.ok(!tagged('search/search-page/hover/off'), 'unused Hover variant removed');
  const kept = tagged('search/search-page/hover/on');
  assert.ok(kept, 'Hover variant with an instance is kept');
  assert.equal(kept.id, legacyHover[1].id);
  assert.match(kept.name, /, Field focus=On$/);
  assert.equal(kept.parent, set);
  assert.equal(
    all().length,
    before.masters - 1,
    'only the unused legacy Hover is gone; no duplicates',
  );
  assert.equal(roleCount('Focus ring'), before.ring);
  const migrated = tagged('search/search-page/default/on');
  const newBox = migrated.children.find(
    (item) => item.getPluginData('bepower-role') === 'Close search',
  );
  assert.deepEqual(
    [
      newBox.children.find((item) => item.getPluginData('bepower-role') === 'Close').id,
      newBox.children.find((item) => item.getPluginData('bepower-role') === 'Close focus ring').id,
    ],
    closeIds,
    'Close icon and ring moved into Close search with the same ids',
  );
  assert.equal(newBox.width, 48);
});

test('search from 009985b: close ring grows to 56x56 in place and the clear ring is added once', async () => {
  const env = environment();
  await env.run();
  const byRole = (role) =>
    env.document.findAll((node) => node.getPluginData('bepower-role') === role);
  const set = env.document.findOne(
    (node) => node.getPluginData('bepower-source') === 'components/search',
  );
  // Rebuild the 009985b shape: close ring 42x42 at 0,0 (coincident), no clear ring.
  const closeIds = byRole('Close focus ring').map((node) => node.id);
  for (const ring of byRole('Close focus ring')) {
    ring.resize(42, 42);
    ring.x = ring.y = 0;
  }
  for (const ring of byRole('Clear focus ring')) ring.remove();
  const masters = env.document.findAll((node) =>
    node.getPluginData('bepower-source').startsWith('search/'),
  ).length;
  const properties = Object.keys(set.componentPropertyDefinitions).length;
  assert.equal(byRole('Clear focus ring').length, 0);

  await env.run();
  await env.run();

  assert.deepEqual(
    byRole('Close focus ring').map((node) => node.id),
    closeIds,
    'same close ring nodes',
  );
  for (const ring of byRole('Close focus ring')) {
    assert.deepEqual([ring.width, ring.height, ring.x, ring.y], [56, 56, -4, -4]);
  }
  assert.equal(byRole('Clear focus ring').length, 2, 'one clear ring per Typing variant');
  assert.equal(
    env.document.findAll((node) => node.getPluginData('bepower-source').startsWith('search/'))
      .length,
    masters,
    'no new masters',
  );
  const names = Object.keys(set.componentPropertyDefinitions);
  assert.equal(names.length, properties, 'rerun adds no property');
  assert.equal(names.filter((name) => name.startsWith('Clear focus#')).length, 1);
  assert.equal(names.filter((name) => name.startsWith('Close focus#')).length, 1);
  assert.equal(
    set.componentPropertyDefinitions[names.find((name) => name.startsWith('Clear focus#'))]
      .defaultValue,
    false,
  );
});

test('the test double rejects layoutPositioning ABSOLUTE under a parent without auto layout', async () => {
  const env = environment();
  await env.run();
  const clear = env.document
    .findAll((node) => node.getPluginData('bepower-role') === 'Clear search')
    .at(0);
  const ring = clear.children.find(
    (node) => node.getPluginData('bepower-role') === 'Clear focus ring',
  );
  assert.equal(clear.layoutMode, 'NONE');
  assert.throws(() => {
    ring.layoutPositioning = 'ABSOLUTE';
  }, /Can only set layoutPositioning = ABSOLUTE if the parent node has layoutMode !== NONE/);
  // Every generated ABSOLUTE node sits under an auto layout parent.
  for (const node of env.document.findAll((item) => item.layoutPositioning === 'ABSOLUTE')) {
    assert.notEqual(node.parent.layoutMode, 'NONE', `${node.name} parent has auto layout`);
  }
});

test('search rerun from the partial state left by the failed 40a1430c246f run', async () => {
  const env = environment();
  await env.run();
  const byRole = (role) =>
    env.document.findAll((node) => node.getPluginData('bepower-role') === role);
  const set = env.document.findOne(
    (node) => node.getPluginData('bepower-source') === 'components/search',
  );
  // The failed run stopped right after creating "Clear focus ring": still auto layout, wrong
  // size and position, no stroke, visible; no property yet. "Close search" lost its layout.
  const clearIds = byRole('Clear focus ring').map((node) => node.id);
  for (const ring of byRole('Clear focus ring')) {
    ring.layoutMode = 'HORIZONTAL';
    ring.resize(100, 100);
    ring.x = ring.y = 0;
    ring.strokeWeight = 0;
    ring.visible = true;
    ring.componentPropertyReferences = {};
  }
  const closeIds = byRole('Close focus ring').map((node) => node.id);
  for (const box of byRole('Close search')) box.layoutMode = 'NONE';
  const masters = env.document.findAll((node) =>
    node.getPluginData('bepower-source').startsWith('search/'),
  ).length;

  await env.run();
  await env.run();

  assert.deepEqual(
    byRole('Clear focus ring').map((node) => node.id),
    clearIds,
    'no duplicate clear ring',
  );
  assert.deepEqual(
    byRole('Close focus ring').map((node) => node.id),
    closeIds,
    'no duplicate close ring',
  );
  for (const ring of byRole('Clear focus ring')) {
    assert.deepEqual([ring.width, ring.height, ring.x, ring.y], [32, 32, -4, -4]);
    assert.equal(ring.layoutMode, 'NONE');
    assert.equal(ring.layoutPositioning, 'AUTO');
    assert.equal(ring.strokeWeight, 2);
    assert.equal(ring.visible, false);
    assert.ok(ring.componentPropertyReferences.visible.startsWith('Clear focus#'));
  }
  for (const ring of byRole('Close focus ring')) {
    assert.equal(ring.layoutPositioning, 'ABSOLUTE');
    assert.equal(ring.parent.layoutMode, 'HORIZONTAL');
    assert.deepEqual([ring.width, ring.height, ring.x, ring.y], [56, 56, -4, -4]);
  }
  assert.equal(
    env.document.findAll((node) => node.getPluginData('bepower-source').startsWith('search/'))
      .length,
    masters,
    'no new masters',
  );
  const names = Object.keys(set.componentPropertyDefinitions);
  assert.equal(names.filter((name) => name.startsWith('Clear focus#')).length, 1);
});

test('search from 1c694a9: 42px fields become 48px in place, rings follow, rerun adds nothing', async () => {
  const env = environment();
  await env.run();
  const byRole = (role) =>
    env.document.findAll((node) => node.getPluginData('bepower-role') === role);
  const searchMasters = () =>
    env.document.findAll((node) => node.getPluginData('bepower-source').startsWith('search/'));
  const searchFields = () =>
    byRole('Field').filter((node) =>
      node.parent.getPluginData('bepower-source').startsWith('search/'),
    );
  const searchRings = () =>
    byRole('Focus ring').filter((node) =>
      node.parent.getPluginData('bepower-source').startsWith('search/'),
    );
  // Rebuild the 1c694a9 shape: Field 42 with 8px vertical padding, Focus ring 50 high.
  const fieldIds = searchFields().map((node) => node.id);
  const ringIds = searchRings().map((node) => node.id);
  for (const field of searchFields()) {
    field.resize(field.width, 42);
    field.paddingTop = field.paddingBottom = 8;
  }
  for (const ring of searchRings()) ring.resize(ring.width, 50);
  const count = searchMasters().length;

  await env.run();
  await env.run();

  assert.equal(searchMasters().length, count);
  assert.deepEqual(
    searchFields().map((node) => node.id),
    fieldIds,
  );
  assert.deepEqual(
    searchRings().map((node) => node.id),
    ringIds,
  );
  for (const field of searchFields()) {
    assert.deepEqual([field.height, field.paddingTop, field.paddingBottom], [48, 0, 0]);
  }
  for (const ring of searchRings()) assert.deepEqual([ring.height, ring.y], [56, -4]);
  for (const box of byRole('Close search')) assert.deepEqual([box.width, box.height], [48, 48]);
});

test('input-field from 74418d3: 42px fields become 48px in place, rerun adds nothing', async () => {
  const env = environment();
  await env.run();
  const inputMasters = () =>
    env.document.findAll((node) => node.getPluginData('bepower-source').startsWith('input-field/'));
  const inputFields = () =>
    env.document
      .findAll((node) => node.getPluginData('bepower-role') === 'Field')
      .filter((node) => node.parent.getPluginData('bepower-source').startsWith('input-field/'));
  // Rebuild the 74418d3 shape: Field 42 with 8px vertical padding.
  const fieldIds = inputFields().map((node) => node.id);
  for (const field of inputFields()) {
    field.resize(field.width, 42);
    field.paddingTop = field.paddingBottom = 8;
  }
  const count = inputMasters().length;
  const masters = env.document.findAll((node) => node.type === 'COMPONENT').length;

  await env.run();
  await env.run();

  assert.equal(inputMasters().length, count);
  assert.equal(env.document.findAll((node) => node.type === 'COMPONENT').length, masters);
  assert.deepEqual(
    inputFields().map((node) => node.id),
    fieldIds,
  );
  assert.equal(fieldIds.length, 5);
  for (const field of inputFields()) {
    assert.deepEqual([field.height, field.paddingTop, field.paddingBottom], [48, 0, 0]);
    assert.equal(field.counterAxisAlignItems, 'CENTER');
    assert.equal(field.parent.primaryAxisSizingMode, 'AUTO');
  }
});

test('search from 520de80: close 42x42 and ring 46x46 become 48x48 and 56x56 in place, rerun adds nothing', async () => {
  const env = environment();
  await env.run();
  const byRole = (role) =>
    env.document.findAll((node) => node.getPluginData('bepower-role') === role);
  const searchMasters = () =>
    env.document.findAll((node) => node.getPluginData('bepower-source').startsWith('search/'));
  // Rebuild the 520de80 shape: Close search 42x42, Close focus ring 46x46 at -2,-2.
  const boxIds = byRole('Close search').map((node) => node.id);
  const ringIds = byRole('Close focus ring').map((node) => node.id);
  const iconIds = byRole('Close search').map(
    (box) => box.children.find((item) => item.getPluginData('bepower-role') === 'Close').id,
  );
  for (const box of byRole('Close search')) box.resize(42, 42);
  for (const ring of byRole('Close focus ring')) {
    ring.resize(46, 46);
    ring.x = ring.y = -2;
  }
  const count = searchMasters().length;

  await env.run();
  await env.run();

  assert.equal(searchMasters().length, count, 'no new masters');
  assert.deepEqual(
    byRole('Close search').map((node) => node.id),
    boxIds,
  );
  assert.deepEqual(
    byRole('Close focus ring').map((node) => node.id),
    ringIds,
    'same ring nodes, none duplicated',
  );
  assert.deepEqual(
    byRole('Close search').map(
      (box) => box.children.find((item) => item.getPluginData('bepower-role') === 'Close').id,
    ),
    iconIds,
  );
  for (const box of byRole('Close search')) {
    assert.deepEqual([box.width, box.height], [48, 48]);
    assert.equal(box.clipsContent, false);
  }
  for (const ring of byRole('Close focus ring')) {
    assert.deepEqual([ring.width, ring.height, ring.x, ring.y], [56, 56, -4, -4]);
    assert.equal(ring.layoutPositioning, 'ABSOLUTE');
    assert.equal(ring.parent.getPluginData('bepower-role'), 'Close search');
  }
  for (const box of byRole('Close search')) {
    const icon = box.children.find((item) => item.getPluginData('bepower-role') === 'Close');
    assert.deepEqual([icon.width, icon.height], [24, 24]);
  }
});

// A text with FILL height (vertical STRETCH) is as tall as its parent and sits at the top, so it is
// not centered even when the parent has counterAxisAlignItems CENTER. Model that rule here.
function assertTextCentered(text) {
  const parent = text.parent;
  const where = `${text.getPluginData('bepower-role')} in ${parent.getPluginData('bepower-role')}`;
  assert.notEqual(text.layoutAlign, 'STRETCH', `${where}: height must be HUG, not FILL`);
  assert.ok(['HEIGHT', 'WIDTH_AND_HEIGHT'].includes(text.textAutoResize), `${where}: autoResize`);
  assert.equal(text.textAlignVertical, 'CENTER', where);
  assert.equal(parent.layoutMode, 'HORIZONTAL', where);
  assert.equal(parent.counterAxisAlignItems, 'CENTER', `${where}: parent centers`);
}

function fieldTexts(env, prefix) {
  const roles = ['Placeholder', 'Text', 'Search page value'];
  const owner = (node) => {
    for (let item = node; item; item = item.parent) {
      if (item.getPluginData('bepower-source')) return item.getPluginData('bepower-source');
    }
    return '';
  };
  return env.document.findAll(
    (node) =>
      node.type === 'TEXT' &&
      roles.includes(node.getPluginData('bepower-role')) &&
      ['Field', 'Search text'].includes(node.parent.getPluginData('bepower-role')) &&
      owner(node).startsWith(prefix),
  );
}

test('text inside search and input-field fields hugs its height and is centered by the parent', async () => {
  const env = environment();
  await env.run();
  const search = fieldTexts(env, 'search/');
  const input = fieldTexts(env, 'input-field/');
  assert.ok(search.length > 0 && input.length > 0);
  for (const text of [...search, ...input]) assertTextCentered(text);
  for (const box of env.document.findAll(
    (node) => node.getPluginData('bepower-role') === 'Search text',
  )) {
    assert.notEqual(box.layoutAlign, 'STRETCH');
    assert.equal(box.counterAxisSizingMode, 'AUTO');
    assert.equal(box.counterAxisAlignItems, 'CENTER');
    const caret = box.children.find((item) => item.getPluginData('bepower-role') === 'Text caret');
    assert.deepEqual([caret.width, caret.height], [1, 16]);
  }
});

test('text from 166981c (FILL height, top-aligned) is fixed in place, rerun adds nothing', async () => {
  const env = environment();
  await env.run();
  const texts = [...fieldTexts(env, 'search/'), ...fieldTexts(env, 'input-field/')];
  const ids = texts.map((node) => node.id);
  const masters = env.document.findAll((node) => node.type === 'COMPONENT').length;
  const count = env.document.findAll(() => true).length;
  for (const text of texts) {
    text.layoutAlign = 'STRETCH';
    text.layoutGrow = 1;
    text.textAlignVertical = 'TOP';
    text.textAutoResize = 'NONE';
  }
  await env.run();
  await env.run();
  const after = [...fieldTexts(env, 'search/'), ...fieldTexts(env, 'input-field/')];
  assert.deepEqual(
    after.map((node) => node.id),
    ids,
  );
  assert.equal(env.document.findAll((node) => node.type === 'COMPONENT').length, masters);
  assert.equal(env.document.findAll(() => true).length, count);
  for (const text of after) assertTextCentered(text);
});
