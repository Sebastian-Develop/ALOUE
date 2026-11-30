import { addBagItems, euros, hasPrice, products, sizesFor } from './store.js?v=product-pages';
import { productUrl } from './product-link.js';

const setId = new URL(location.href).searchParams.get('set');
const data = document.querySelector('#shop-looks');
const detail = document.querySelector('[data-look-detail]');

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function productSizes(product, index) {
  const group = element('fieldset');
  group.append(element('legend', product.name));
  const title = element('a', product.tone, 'look-product-link');
  title.href = productUrl(product.id);
  title.setAttribute('aria-label', `${product.name} in ${product.tone} ansehen`);
  group.append(title);
  const sizeGrid = element('div', '', 'look-size-grid');
  for (const size of sizesFor(product)) {
    const label = element('label', '', 'look-size');
    const input = element('input', '', 'visually-hidden');
    input.type = 'radio';
    input.name = `item-${index}`;
    input.value = size;
    input.required = true;
    label.append(input, element('span', size));
    sizeGrid.append(label);
  }
  group.append(sizeGrid);
  return group;
}

function renderLook(look, items) {
  document.title = `${look.name} | ALOUÉ`;
  detail.querySelector('[data-look-name]').textContent = look.name;
  detail.querySelector('[data-look-description]').textContent = look.description;

  const still = detail.querySelector('[data-look-still]');
  still.classList.add(`look-still--${items.length}`);
  still.replaceChildren(...items.map(product => {
    const image = element('img');
    image.src = product.photos[0];
    image.alt = product.alt || `${product.name} in ${product.tone}`;
    image.width = 600;
    image.height = 900;
    image.decoding = 'async';
    return image;
  }));
  const modelPhoto = detail.querySelector('[data-look-model-photo]');
  const modelNote = detail.querySelector('[data-look-model-note]');
  const viewButtons = [...detail.querySelectorAll('[data-look-view]')];
  modelPhoto.src = new URL(look.image, import.meta.url).href;
  modelPhoto.alt = `Beide ALOUÉ-Models im Komplettlook ${look.name}`;
  modelNote.textContent = items.length === 2
    ? 'Styling-Vorschau. Das Shirt ist separat erhältlich.' : 'Styling-Vorschau.';
  for (const button of viewButtons) {
    button.addEventListener('click', () => {
      const modeled = button.dataset.lookView === 'models';
      still.hidden = modeled;
      modelPhoto.hidden = !modeled;
      modelNote.hidden = !modeled;
      viewButtons.forEach(view => view.setAttribute('aria-pressed', view === button));
    });
  }
  detail.querySelector('[data-look-choices]').replaceChildren(...items.map(productSizes));

  const total = items.every(hasPrice)
    ? items.reduce((sum, { price }) => sum + price, 0) : null;
  detail.querySelector('[data-look-price]').textContent = total === null ? 'Setpreis folgt'
    : euros(total);

  const form = detail.querySelector('[data-look-form]');
  const feedback = detail.querySelector('[data-look-feedback]');
  form.addEventListener('submit', event => {
    event.preventDefault();
    const values = new FormData(form);
    const entries = items.map((product, index) => ({ id: product.id, size: values.get(`item-${index}`) }));
    const added = addBagItems(entries, event.submitter || form.querySelector('[type="submit"]'));
    feedback.hidden = added;
    if (!added) feedback.textContent = 'Bitte prüfe die gewählten Größen.';
  });
  detail.hidden = false;
}

if (setId && data && detail) {
  const look = JSON.parse(data.textContent).find(entry => entry.id === setId);
  const items = look?.items.map(id => products.get(id));
  document.querySelector('[data-look-index]').hidden = true;
  if (items?.length && items.every(Boolean)) renderLook(look, items);
  else document.querySelector('[data-look-missing]').hidden = false;
}
