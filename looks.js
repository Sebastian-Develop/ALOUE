import { addBagItems, euros, hasPrice, products, sizesFor } from './store.js?v=bag-recommendations';

function matchingLooks(catalog, product) {
  const matches = [];
  for (const look of catalog) {
    const items = look.items.map(id => products.get(id));
    if (!items.length || !items.every(Boolean)) continue;
    const exact = items.find(item => item.id === product.id);
    const match = exact || items.find(item => item.name === product.name);
    if (match) matches.push({ look, items, match, exact: Boolean(exact) });
  }
  return matches.sort((a, b) => Number(b.exact) - Number(a.exact));
}

function element(tag, value, className) {
  const node = document.createElement(tag);
  if (value) node.textContent = value;
  if (className) node.className = className;
  return node;
}

function makeSizeGroup(product, index, chosen) {
  const group = element('fieldset', '', 'product-page-sizing');
  group.dataset.lookProduct = product.id;
  const legend = element('legend', product.name);
  legend.append(element('span', product.tone, 'product-looks-tone'));
  const sizeGrid = element('div', '', 'product-page-size-options');
  for (const size of sizesFor(product)) {
    const label = element('label');
    const radio = element('input');
    radio.type = 'radio';
    radio.name = `look-size-${index}`;
    radio.value = size;
    radio.required = true;
    radio.checked = size === chosen;
    label.append(radio, element('span', size));
    sizeGrid.append(label);
  }
  group.append(legend, sizeGrid);
  return group;
}

function initLooks(section, current, matches, requested) {
  const options = section.querySelector('[data-look-options]');
  const form = section.querySelector('[data-look-form]');
  const choices = section.querySelector('[data-look-choices]');
  const feedback = section.querySelector('[data-look-feedback]');
  const variant = section.querySelector('[data-look-variant]');
  const productForm = document.querySelector('[data-product-form]');
  const sizesById = new Map();
  const productSize = () => productForm?.querySelector('input[name="size"]:checked')?.value;
  let selected;

  const buttons = matches.map(({ look, match }, index) => {
    const button = element('button', '', 'product-looks-card');
    button.type = 'button';
    button.setAttribute('aria-controls', 'product-look-selection');
    button.setAttribute('aria-label', `${look.name}, ${match.name} in ${match.tone}`);
    const image = element('img');
    const imageUrl = new URL(look.image, import.meta.url);
    imageUrl.searchParams.set('v', 'travel-fit');
    image.src = imageUrl.href;
    image.alt = '';
    image.width = 1500;
    image.height = 1000;
    image.loading = 'lazy';
    image.decoding = 'async';
    button.append(image, element('span', look.name, 'product-looks-card-name'), element('span', match.tone, 'product-looks-card-tone'));
    button.addEventListener('click', () => select(index));
    const item = element('li');
    item.append(button);
    options.append(item);
    return button;
  });

  function select(index) {
    const entry = matches[index];
    if (entry === selected) return;
    selected = entry;
    const { look, items, match, exact } = entry;
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', i === index));
    section.querySelector('[data-look-name]').textContent = look.name;
    section.querySelector('[data-look-description]').textContent = look.description || '';
    variant.hidden = exact;
    variant.textContent = exact ? '' : `${match.name} ist in diesem Look in ${match.tone} enthalten.`;
    const price = items.every(hasPrice) ? euros(items.reduce((sum, item) => sum + item.price, 0)) : 'Setpreis folgt';
    section.querySelector('[data-look-price]').textContent = price;
    choices.replaceChildren(...items.map((item, position) => {
      const chosen = sizesById.get(item.id) || (item.id === current.id ? productSize() : undefined);
      return makeSizeGroup(item, position, chosen);
    }));
    feedback.hidden = true;
  }

  form.addEventListener('change', event => {
    const id = event.target.closest('[data-look-product]')?.dataset.lookProduct;
    if (id) sizesById.set(id, event.target.value);
    feedback.hidden = true;
  });

  productForm?.addEventListener('change', event => {
    if (event.target.name !== 'size' || sizesById.has(current.id)) return;
    const group = [...choices.children].find(child => child.dataset.lookProduct === current.id);
    const radio = group && [...group.querySelectorAll('input')].find(input => input.value === productSize());
    if (radio) radio.checked = true;
  });

  form.addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(form);
    const entries = selected.items.map((item, index) => ({ id: item.id, size: data.get(`look-size-${index}`) }));
    const missing = entries.findIndex(({ size }) => !size);
    if (missing >= 0) {
      feedback.textContent = `Wähle eine Größe für ${selected.items[missing].name}.`;
      feedback.hidden = false;
      choices.children[missing].querySelector('input')?.focus();
      return;
    }

    feedback.hidden = addBagItems(entries, event.submitter || form.querySelector('[type="submit"]'));
    if (!feedback.hidden) feedback.textContent = 'Bitte prüfe deine Größenauswahl.';
  });

  const requestedIndex = matches.findIndex(({ look }) => look.id === requested);
  const initial = Math.max(requestedIndex, 0);
  section.querySelector('[data-look-count]').textContent = matches.length === 1 ? '1 Look' : `${matches.length} Looks`;
  select(initial);
  section.hidden = false;

  if (requestedIndex >= 0 || location.hash === '#komplettlooks') {
    section.open = true;
    requestAnimationFrame(() => {
      const active = buttons[initial];
      options.scrollLeft += active.getBoundingClientRect().left - options.getBoundingClientRect().left;
      if (location.hash === '#komplettlooks') section.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
  }
}

const section = document.querySelector('[data-product-looks]');
const data = document.querySelector('#shop-looks');
const params = new URLSearchParams(location.search);
const current = products.get(params.get('artikel'));

if (section && data && current) {
  const matches = matchingLooks(JSON.parse(data.textContent), current);
  if (matches.length) initLooks(section, current, matches, params.get('look'));
}
