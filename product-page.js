import { addBagItems, euros, hasPrice, products, sizesFor } from './store.js?v=bag-recommendations';
import { productUrl } from './product-link.js';

function makeGallery(page, product) {
  const media = page.querySelector('[data-product-media]');
  const photo = media.querySelector('[data-product-image]');
  const status = media.querySelector('[data-gallery-status]');
  const actions = media.querySelector('[data-gallery-actions]');
  const thumbnails = media.querySelector('[data-gallery-thumbnails]');
  const sources = [...new Set(product.photos)];
  const baseAlt = product.alt || `${product.name} in ${product.tone}`;
  let index = 0;
  const items = sources.map((src, position) => {
    const item = document.createElement('li');
    const button = document.createElement('button');
    const thumb = document.createElement('img');
    button.type = 'button';
    button.setAttribute('aria-label', `Produktbild ${position + 1} anzeigen`);
    button.addEventListener('click', () => select(position));
    thumb.src = src;
    thumb.alt = '';
    thumb.loading = 'lazy';
    thumb.decoding = 'async';
    button.append(thumb);
    item.append(button);
    return item;
  });

  function select(position) {
    index = (position + sources.length) % sources.length;
    photo.src = sources[index];
    photo.alt = index ? `${baseAlt}, Ansicht ${index + 1}` : baseAlt;
    items.forEach((item, selectedIndex) => item.firstElementChild.setAttribute('aria-pressed', selectedIndex === index));
    status.textContent = sources.length > 1 ? `Bild ${index + 1} von ${sources.length}` : '';
  }

  select(0);
  if (sources.length < 2) return;
  thumbnails.replaceChildren(...items);
  thumbnails.hidden = false;
  actions.hidden = false;
  for (const button of actions.querySelectorAll('[data-gallery-step]')) {
    button.addEventListener('click', () => select(index + Number(button.dataset.galleryStep)));
  }
  media.addEventListener('keydown', event => {
    if (!event.target.matches('button') || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    select(index + (event.key === 'ArrowLeft' ? -1 : 1));
  });
}

function makeColorLinks(page, product) {
  const colors = page.querySelector('[data-product-colors]');
  const variants = [...products.values()].filter(candidate => candidate.name === product.name);
  if (variants.length < 2) return;
  for (const variant of variants) {
    const item = document.createElement('li');
    const link = document.createElement('a');
    const color = document.createElement('i');
    link.href = productUrl(variant.id);
    link.title = variant.tone;
    link.setAttribute('aria-label', `Farbe ${variant.tone}`);
    if (variant.id === product.id) link.setAttribute('aria-current', 'page');
    const [primary, secondary] = variant.swatches || [];
    color.style.background = secondary ? `linear-gradient(120deg, ${primary} 50%, ${secondary} 50%)` : primary || '#e9e2d8';
    color.setAttribute('aria-hidden', 'true');
    link.append(color);
    item.append(link);
    colors.append(item);
  }
  colors.hidden = false;
}

function connectForm(page, product) {
  const form = page.querySelector('[data-product-form]');
  const sizePanel = form.querySelector('[data-product-sizes]');
  const message = form.querySelector('[data-product-size-message]');
  const sizes = sizesFor(product);
  sizePanel.replaceChildren(...sizes.map(size => {
    const label = document.createElement('label');
    const radio = document.createElement('input');
    const text = document.createElement('span');
    radio.type = 'radio';
    radio.name = 'size';
    radio.value = size;
    text.textContent = size;
    label.append(radio, text);
    return label;
  }));
  form.addEventListener('submit', event => {
    event.preventDefault();
    const size = new FormData(form).get('size');
    if (addBagItems([{ id: product.id, size }], event.submitter)) return;
    message.textContent = 'Wähle zuerst eine Größe aus.';
    message.hidden = false;
    sizePanel.querySelector('input')?.focus();
  });
  form.addEventListener('change', () => { message.hidden = true; });
}

const page = document.querySelector('[data-product-page]');
const product = products.get(new URL(location.href).searchParams.get('artikel'));

if (!product) {
  page.querySelector('[data-product-missing]').hidden = false;
} else {
  document.title = `${product.name} in ${product.tone} | ALOUÉ`;
  if (product.description) document.querySelector('meta[name="description"]').content = product.description;
  for (const [field, value] of Object.entries({
    title: product.name,
    price: hasPrice(product) ? euros(product.price) : 'Preis folgt',
    tone: product.tone,
    description: product.description,
    material: product.material,
    fit: product.fit,
  })) {
    const node = page.querySelector(`[data-product-${field}]`);
    node.textContent = value || '';
    if (!value) (page.querySelector(`[data-product-${field}-row]`) || node).hidden = true;
  }
  const categories = JSON.parse(document.querySelector('#shop-product-categories').textContent);
  const category = categories.find(({ handle }) => handle === product.collections[0]);
  if (category) {
    const link = page.querySelector('[data-product-category]');
    link.href = new URL(`../collections/${category.handle}/`, location.href).href;
    link.textContent = category.title;
    link.hidden = false;
    page.querySelector('[data-product-category-separator]').hidden = false;
  }
  makeGallery(page, product);
  makeColorLinks(page, product);
  connectForm(page, product);
  page.querySelector('[data-product-layout]').hidden = false;
  page.querySelector('[data-product-styling-link]').hidden = !document.querySelector('#produkt-styling');
}
