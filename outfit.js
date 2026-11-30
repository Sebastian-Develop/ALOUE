import { matchOutfit, outfitSignature } from './outfit-match.js?v=match-available';
import { initOutfitSize } from './outfit-size.js?v=size-advice-scroll';
import { productUrl } from './product-link.js';

const slots = {
  jacket: { label: 'Jacke oder Weste', categories: ['jacken', 'wendewesten'] },
  shirt: { label: 'Oberteil', categories: ['t-shirts-longsleeves'] },
  trousers: { label: 'Hose', categories: ['hosen-shorts'] },
};

const presets = {
  espresso: {
    jacket: 'wool-blend-jacket-espresso',
    shirt: 'men-cotton-t-shirt-black',
    trousers: 'men-trousers-l32-dark-grey',
  },
  kit: {
    jacket: 'men-jacket-reversible-beige-kit',
    shirt: 'men-cotton-t-shirt-kit',
    trousers: 'men-trousers-l32-beige',
  },
  contrast: {
    jacket: 'men-jacket-reversible-teal-blue-falcon',
    shirt: 'men-cotton-t-shirt-kit',
    trousers: 'men-trousers-l32-falcon',
  },
};

function element(tag, className, text = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function normalize(value) {
  return value.toLocaleLowerCase('de')
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .replace(/ß/g, 'ss')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\bt\s*shirts?\b/g, 'tshirt')
    .replace(/\blong\s*sleeves?\b/g, 'longsleeve')
    .trim();
}

function previewKind(slot, product) {
  if (slot === 'trousers') return product.id.includes('-l34-') ? 'trousers-l34' : 'trousers-l32';
  if (slot === 'shirt') return product.id.includes('-long-sleeves-') ? 'longsleeve' : 't-shirt';
  if (product.collections.includes('wendewesten')) return 'gilet';
  if (product.collections.includes('wendejacken')) return 'reversible-jacket';
  if (product.collections.includes('kapuzenjacken')) return 'parka';
  return 'wool-jacket';
}

function initOutfitBuilder(root, catalog, curatedLooks) {
  const inventory = catalog.map(product => ({
    ...product,
    photo: new URL(product.image, import.meta.url).href,
    search: normalize(`${product.name} ${product.tone} ${product.id}`),
  }));
  const products = new Map(inventory.map(product => [product.id, product]));
  const groups = Object.fromEntries(Object.entries(slots).map(([key, { categories }]) => [
    key,
    inventory.filter(product => product.collections.some(collection => categories.includes(collection))),
  ]));
  const modelButtons = [...root.querySelectorAll('[data-outfit-model]')];
  const models = new Map(modelButtons.map(button => [button.dataset.outfitModel, button]));
  const slotButtons = [...root.querySelectorAll('[data-outfit-slot]')];
  const presetButtons = [...root.querySelectorAll('[data-outfit-preset]')];
  const list = root.querySelector('[data-outfit-list]');
  const search = root.querySelector('[data-outfit-search]');
  const count = root.querySelector('[data-outfit-count]');
  const summary = root.querySelector('[data-outfit-summary]');
  const match = root.querySelector('[data-outfit-match]');
  const matchLabel = match.querySelector('[data-outfit-match-label]');
  const matchNote = root.querySelector('[data-outfit-match-note]');
  const matchReset = root.querySelector('[data-outfit-match-reset]');
  const layerButton = root.querySelector('[data-outfit-layer]');
  const feedback = root.querySelector('[data-outfit-feedback]');
  const canvas = root.querySelector('[data-outfit-canvas]');
  const poster = root.querySelector('[data-outfit-poster]');
  const expand = root.querySelector('[data-outfit-expand]');
  const photo = root.querySelector('[data-outfit-photo]');
  const controls = root.querySelector('[data-outfit-controls]');
  const panelButtons = [...root.querySelectorAll('[data-outfit-panel-toggle]')];
  const stage = root.querySelector('.outfit-stage');
  const mobileStudio = window.matchMedia('(max-width: 790px)');
  const state = {
    model: models.has('espresso') ? 'espresso' : modelButtons[0].dataset.outfitModel,
    slot: 'jacket',
    items: Object.fromEntries(Object.keys(slots).map(slot => [
      slot, products.has(presets.espresso[slot]) ? presets.espresso[slot] : groups[slot][0]?.id || null,
    ])),
    pinned: new Set(),
    seenLooks: new Set(),
    matchMessage: '',
    restartSuggestions: false,
    showJacket: true,
  };
  let previewVersion = 0;
  let previewActive = false;
  let previewModule;

  const selected = slot => products.get(state.items[slot]);
  const updateSizeAdvice = initOutfitSize(root.querySelector('[data-outfit-size]'), () =>
    Object.entries(slots).map(([slot, { label }]) => ({ slot, label, product: selected(slot) })));

  function resetSuggestions() {
    state.seenLooks.clear();
    state.matchMessage = '';
    state.restartSuggestions = false;
  }

  function canRecommend() {
    const current = outfitSignature(state.items);
    return Object.keys(slots).some(slot => !state.pinned.has(slot)
      && (slot !== 'jacket' || state.items.jacket !== null)
      && groups[slot].some(({ id }) => outfitSignature({ ...state.items, [slot]: id }) !== current));
  }

  function renderMatch() {
    const available = canRecommend();
    match.disabled = !available;
    matchReset.hidden = available || !state.pinned.size;
    matchLabel.textContent = state.restartSuggestions ? 'Vorschläge neu starten'
      : state.seenLooks.size ? 'Weiterer Vorschlag' : 'Passend kombinieren';
    matchNote.textContent = state.matchMessage || (!available && state.pinned.size
      ? 'Gib ein Teil frei, um neue Vorschläge zu sehen.'
      : state.pinned.size === 1 ? 'Das fest gewählte Teil bleibt im Look.'
      : state.pinned.size > 1 ? 'Deine fest gewählten Teile bleiben im Look.' : '');
    matchNote.hidden = !matchNote.textContent;
  }

  function setMobilePanel(panel) {
    if (panel) root.dataset.editorPanel = panel;
    else delete root.dataset.editorPanel;
    for (const button of panelButtons) {
      button.setAttribute('aria-expanded', button.dataset.outfitPanelToggle === panel);
    }
  }

  function returnToLook() {
    const previous = root.dataset.editorPanel;
    setMobilePanel();
    panelButtons.find(button => button.dataset.outfitPanelToggle === previous)?.focus({ preventScroll: true });
    stage.scrollIntoView({ block: 'start' });
  }

  window.addEventListener('hashchange', () => {
    if (window.location.hash !== '#styling') setMobilePanel();
  });

  function renderChoices() {
    slotButtons.forEach(button => button.setAttribute('aria-pressed', button.dataset.outfitSlot === state.slot));
    const query = normalize(search.value);
    const terms = query ? query.split(' ') : [];
    const matches = groups[state.slot].filter(product => terms.every(term => product.search.includes(term)));
    const choices = matches.map(product => {
      const button = element('button', 'outfit-option');
      button.type = 'button';
      button.dataset.outfitChoice = product.id;
      const photo = element('img', 'outfit-option-image');
      photo.src = product.photo;
      photo.alt = '';
      photo.width = 44;
      photo.height = 54;
      photo.loading = 'lazy';
      photo.decoding = 'async';
      const copy = element('span', 'outfit-option-copy');
      copy.append(element('span', 'outfit-option-name', product.name), element('small', 'outfit-option-tone', product.tone));
      button.append(photo, copy);
      return button;
    });
    if (state.slot === 'jacket' && !query) {
      const noJacket = element('button', 'outfit-option outfit-option--none');
      noJacket.type = 'button';
      noJacket.dataset.outfitChoice = '';
      noJacket.append(element('span', 'outfit-option-name', 'Ohne Jacke oder Weste'));
      choices.unshift(noJacket);
    }
    if (!choices.length) choices.push(element('p', 'outfit-empty', 'Keine passenden Stücke gefunden.'));
    list.replaceChildren(...choices);
    list.scrollTop = 0;
    count.textContent = matches.length === 1 ? '1 Stück' : `${matches.length} Stücke`;
    markSelectedChoices();
  }

  function markSelectedChoices() {
    for (const button of list.querySelectorAll('[data-outfit-choice]')) {
      button.setAttribute('aria-pressed', (button.dataset.outfitChoice || null) === state.items[state.slot]);
    }
  }

  function renderSelection() {
    markSelectedChoices();
    updateLayerButton();
    renderMatch();
    for (const button of presetButtons) {
      const preset = presets[button.dataset.outfitPreset];
      button.disabled = !preset || !Object.values(preset).every(id => products.has(id));
      button.setAttribute('aria-pressed', !button.disabled && Object.keys(slots).every(slot => state.items[slot] === preset[slot]));
    }
    summary.replaceChildren(...Object.entries(slots).map(([slot, { label }]) => {
      const row = element('li', 'outfit-selected');
      const product = selected(slot);
      row.append(element('span', 'outfit-selected-slot', label));
      const variant = element('div', 'outfit-selected-variant');
      if (!product) {
        const empty = element('span', 'outfit-selected-item', slot === 'jacket' ? 'Ohne Jacke oder Weste' : 'Nicht gewählt');
        if (slot === 'jacket') {
          empty.dataset.outfitEmptyJacket = '';
          empty.tabIndex = -1;
        }
        variant.append(empty);
      } else {
        const link = element('a', 'outfit-selected-item', product.name);
        link.href = productUrl(product.id);
        link.append(element('small', '', product.tone));
        variant.append(link);
        if (slot === 'jacket') {
          const remove = element('button', 'outfit-remove');
          remove.type = 'button';
          remove.dataset.outfitRemoveJacket = '';
          remove.setAttribute('aria-label', `${product.name} in ${product.tone} aus dem Look entfernen`);
          const icon = element('span', '', '×');
          icon.setAttribute('aria-hidden', 'true');
          remove.append(icon);
          variant.append(remove);
        }
      }
      row.append(variant);
      if (product && state.pinned.has(slot)) {
        const release = element('button', 'outfit-unpin', 'Für Vorschläge freigeben');
        release.type = 'button';
        release.dataset.outfitUnpin = slot;
        release.setAttribute('aria-label', `${product.name} in ${product.tone} für Vorschläge freigeben`);
        row.append(release);
      }
      return row;
    }));
    updateSizeAdvice();
  }

  function updateLayerButton() {
    if (!layerButton) return;
    const outerwear = selected('jacket');
    layerButton.hidden = !outerwear;
    layerButton.setAttribute('aria-pressed', state.showJacket);
    if (outerwear) {
      const name = outerwear.collections.includes('wendewesten') ? 'Weste' : 'Jacke';
      layerButton.textContent = `${name} in Vorschau zeigen`;
    }
  }

  function showJacketInPreview(show) {
    if (state.showJacket === show) return;
    state.showJacket = show;
    updateLayerButton();
    updatePreview();
  }

  function updateModel() {
    const button = models.get(state.model);
    for (const model of modelButtons) {
      model.setAttribute('aria-pressed', model === button);
    }
    poster.src = button.dataset.src;
    const name = button.dataset.name || button.textContent.trim();
    poster.alt = button.dataset.alt || `${name} aus der ALOUÉ-Kampagne`;
    if (canvas.hidden) poster.hidden = false;
  }

  async function updatePreview() {
    if (!previewActive) return;
    const version = ++previewVersion;
    expand.disabled = true;
    const button = models.get(state.model);
    const garmentNames = [];
    const modelName = button.dataset.name || button.textContent.trim();
    const outfit = {
      model: { id: state.model, src: new URL(button.dataset.src, document.baseURI).href },
    };
    for (const slot of Object.keys(slots)) {
      if (slot === 'jacket' && !state.showJacket) continue;
      const product = selected(slot);
      if (!product) continue;
      outfit[slot] = {
        id: product.id,
        src: product.photo,
        kind: previewKind(slot, product),
        tone: product.tone,
        swatches: product.swatches,
      };
      garmentNames.push(`${product.name} in ${product.tone}`);
    }

    try {
      previewModule ??= import('./outfit-preview.js?v=travel-fit');
      const { renderOutfitPreview } = await previewModule;
      if (version !== previewVersion) return;
      const rendered = await renderOutfitPreview(canvas, outfit);
      if (version !== previewVersion || rendered === false) return;
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', `${modelName}, Stylingvorschau: ${garmentNames.join(', ')}`);
      canvas.hidden = false;
      poster.hidden = true;
      expand.disabled = false;
    } catch {
      if (version !== previewVersion) return;
      canvas.hidden = true;
      poster.hidden = false;
      expand.disabled = true;
      feedback.textContent = 'Die Bildvorschau ist gerade nicht verfügbar. Die gewählten Stücke stehen unter „Im Look“.';
    }
  }

  expand.addEventListener('click', () => {
    photo.width = canvas.width;
    photo.height = canvas.height;
    photo.getContext('2d').drawImage(canvas, 0, 0);
    photo.setAttribute('aria-label', canvas.getAttribute('aria-label'));
  });

  function commitOutfit(message) {
    feedback.textContent = message;
    renderSelection();
    updatePreview();
  }

  function chooseItem(slot, id) {
    const revealsJacket = slot === 'jacket' && id && !state.showJacket;
    const latestPin = [...state.pinned].at(-1);
    if (state.items[slot] === id && (!id || latestPin === slot) && !revealsJacket) return;
    resetSuggestions();
    state.items[slot] = id;
    state.pinned.delete(slot);
    if (id) {
      state.pinned.add(slot);
      if (slot === 'jacket') state.showJacket = true;
    }
    if (state.pinned.size > 1 && !canRecommend()) {
      // When every alternative is locked, keep the latest choice and match around it.
      const newest = [...state.pinned].at(-1);
      state.pinned.clear();
      state.pinned.add(newest);
    }
    const product = selected(slot);
    commitOutfit(product ? `${product.name} in ${product.tone} ausgewählt.` : 'Jacke oder Weste aus dem Look entfernt.');
  }

  function suggestOutfit() {
    if (state.restartSuggestions) resetSuggestions();
    const previous = state.items;
    const preferred = presets[state.model] || presets.espresso;
    const next = matchOutfit(groups, products, previous, preferred, state.pinned, {
      seen: state.seenLooks, curatedLooks,
    });
    if (!next) {
      state.restartSuggestions = state.seenLooks.size > 0;
      state.matchMessage = 'Für diese Auswahl gibt es keinen weiteren passenden Vorschlag.';
      renderMatch();
      feedback.textContent = state.matchMessage;
      return;
    }

    state.seenLooks.add(outfitSignature(previous));
    state.items = next;
    if (next.jacket) state.showJacket = true;
    const changed = Object.entries(slots).filter(([slot]) => previous[slot] !== next[slot]).map(([, { label }]) => label);
    state.matchMessage = `Neue Auswahl für ${new Intl.ListFormat('de').format(changed)}.`;
    commitOutfit(state.matchMessage);
  }

  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || !root.contains(button)) return;
    const { outfitSlot, outfitModel, outfitPreset, outfitChoice, outfitPanelToggle, outfitUnpin } = button.dataset;

    if (outfitPanelToggle) {
      if (root.dataset.editorPanel === outfitPanelToggle) return returnToLook();
      setMobilePanel(outfitPanelToggle);
      controls.focus({ preventScroll: true });
      controls.scrollIntoView({ block: 'start' });
      return;
    }
    if (button.hasAttribute('data-outfit-panel-back')) return returnToLook();

    if (outfitSlot && Object.hasOwn(slots, outfitSlot) && state.slot !== outfitSlot) {
      state.slot = outfitSlot;
      search.value = '';
      renderChoices();
      showJacketInPreview(outfitSlot !== 'shirt');
    } else if (outfitModel && models.has(outfitModel) && state.model !== outfitModel) {
      state.model = outfitModel;
      resetSuggestions();
      renderMatch();
      updateModel();
      updatePreview();
    } else if (outfitPreset && presets[outfitPreset] && !button.disabled) {
      resetSuggestions();
      state.pinned.clear();
      state.showJacket = true;
      state.items = { ...presets[outfitPreset] };
      commitOutfit('Kampagnenlook ausgewählt.');
      if (mobileStudio.matches && root.dataset.editorPanel) returnToLook();
    } else if (outfitChoice !== undefined) {
      chooseItem(state.slot, outfitChoice || null);
    } else if (button.hasAttribute('data-outfit-remove-jacket')) {
      chooseItem('jacket', null);
      summary.querySelector('[data-outfit-empty-jacket]')?.focus({ preventScroll: true });
    } else if (button === matchReset || outfitUnpin) {
      if (outfitUnpin) state.pinned.delete(outfitUnpin);
      else state.pinned.clear();
      resetSuggestions();
      renderSelection();
      feedback.textContent = outfitUnpin ? 'Das Teil ist für Vorschläge freigegeben.' : 'Alle Teile sind für Vorschläge freigegeben.';
      match.focus({ preventScroll: true });
    } else if (button === match) {
      suggestOutfit();
    } else if (button === layerButton && selected('jacket')) {
      showJacketInPreview(!state.showJacket);
    }
  });

  search.addEventListener('input', renderChoices);
  search.addEventListener('keydown', event => {
    if (event.key !== 'ArrowDown') return;
    const first = list.querySelector('[data-outfit-choice]');
    if (!first) return;
    event.preventDefault();
    first.focus({ preventScroll: true });
    list.scrollTop = 0;
  });

  function startPreview() {
    previewActive = true;
    updatePreview();
  }

  renderChoices();
  renderSelection();
  updateModel();
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      startPreview();
    }, { rootMargin: '240px' });
    observer.observe(root);
  } else {
    startPreview();
  }
}

const builder = document.querySelector('[data-outfit]');
const catalog = document.querySelector('#shop-catalog');
const curatedLooks = document.querySelector('#shop-looks');
if (builder && catalog) initOutfitBuilder(builder, JSON.parse(catalog.textContent),
  curatedLooks ? JSON.parse(curatedLooks.textContent) : []);
