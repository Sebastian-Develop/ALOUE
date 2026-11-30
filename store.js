import { productUrl } from './product-link.js';
import { groupOutfitProducts, recommendOutfitComplements } from './outfit-match.js?v=bag-recommendations';

const masthead = document.querySelector('.masthead');
const bar = masthead.querySelector('.bar');

function updateMasthead() {
  masthead.classList.toggle('is-scrolled', window.scrollY > 36);
}
window.addEventListener('scroll', updateMasthead, { passive: true });
window.addEventListener('pageshow', updateMasthead);
updateMasthead();

const reducedTransparency = window.matchMedia('(prefers-reduced-transparency: reduce)');
function onTransparencyChange(callback) {
  if (reducedTransparency.addEventListener) reducedTransparency.addEventListener('change', callback);
  else reducedTransparency.addListener(callback);
}

const updateGlass = () => {
  bar.classList.toggle('liquid-glass', !reducedTransparency.matches);
};
onTransparencyChange(updateGlass);
updateGlass();

import('./nav-refraction.js?v=footer-glass').then(async ({ attachNavRefraction }) => {
  const updateMap = await attachNavRefraction(bar);
  if (updateMap) {
    onTransparencyChange(updateMap);
    updateMap();
  }
}).catch(() => {
  // Keep the CSS glass surface if the optics module cannot load.
});

const catalog = JSON.parse(document.querySelector('#shop-catalog').textContent);
export const products = new Map(catalog.map(product => [product.id, {
  ...product,
  photos: [product.image, ...(product.gallery || [])].map(image => new URL(image, import.meta.url).href),
}]));
const money = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
export const euros = cents => money.format(cents / 100);
export const hasPrice = product => Number.isSafeInteger(product.price) && product.price >= 0;
const search = document.querySelector('#search');
const searchField = document.querySelector('#search-field');
const searchStatus = document.querySelector('#search-status');
const searchResults = document.querySelector('#search-results');
const bag = document.querySelector('#bag');
const bagItems = document.querySelector('#bag-items');
const bagStatus = document.querySelector('#bag-status');
const bagRecommendations = bag.querySelector('.bag-recommendations');
const recommendationList = bagRecommendations.querySelector('ul');
const bagFooter = bag.querySelector('.bag-footer');
const bagBrowse = bag.querySelector('.bag-browse');
const bagTrigger = document.querySelector('.bag-trigger');
const bagCount = bagTrigger.querySelector('[data-bag-count]');
const bagKey = 'aloue-preview-bag-v1';
const defaultSizes = ['S', 'M', 'L', 'XL'];
export const sizesFor = product => product.sizes || defaultSizes;
const bagOutfitGroups = groupOutfitProducts([...products.values()].filter(product => sizesFor(product).length));
const curatedLooks = JSON.parse(document.querySelector('#shop-looks').textContent) || [];
let returnFocus;

function loadBag(fallback = []) {
  try {
    const items = JSON.parse(localStorage.getItem(bagKey));
    return Array.isArray(items) ? items.filter(item =>
      item && products.has(item.id) && sizesFor(products.get(item.id)).includes(item.size) &&
      Number.isSafeInteger(item.quantity) && item.quantity > 0 && item.quantity <= 99
    ) : [];
  } catch {
    return fallback;
  }
}
let items = loadBag();

function syncBag() {
  items = loadBag(items);
  renderBag();
}
window.addEventListener('pageshow', syncBag);
window.addEventListener('storage', event => {
  if (event.key === bagKey || event.key === null) syncBag();
});

function saveBag() {
  try {
    localStorage.setItem(bagKey, JSON.stringify(items));
  } catch {
    // Storage can be unavailable in private or restricted browsing contexts.
  }
  renderBag();
}

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function makeRecommendation(product) {
  const row = document.createElement('li');
  row.dataset.bagRecommendation = product.id;
  const photo = document.createElement('img');
  photo.src = product.photos[0];
  photo.alt = '';
  photo.width = 56;
  photo.height = 74;
  photo.loading = 'lazy';

  const description = `${product.name} in ${product.tone}`;
  const details = document.createElement('div');
  const link = element('a', product.name);
  link.href = productUrl(product.id);
  link.setAttribute('aria-label', description);
  const meta = element('p', hasPrice(product) ? `${product.tone} · ${euros(product.price)}` : product.tone);

  const form = document.createElement('form');
  const size = document.createElement('select');
  size.required = true;
  size.setAttribute('aria-label', `Größe für ${description}`);
  size.append(new Option('Größe', '', true, true), ...sizesFor(product).map(value => new Option(value, value)));
  const add = element('button', 'Hinzufügen');
  add.type = 'submit';
  add.setAttribute('aria-label', `${description} zur Tasche hinzufügen`);
  form.append(size, add);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const variant = size.value;
    if (!addBagItems([{ id: product.id, size: variant }])) return;
    bagStatus.textContent = `${description}, Größe ${variant}, zur Tasche hinzugefügt.`;
    const added = [...bagItems.children].find(item => item.dataset.bagProduct === product.id);
    added?.querySelector('h3').focus();
  });
  details.append(link, meta);
  row.append(photo, details, form);
  return row;
}

function renderBagRecommendations() {
  const suggestions = recommendOutfitComplements(bagOutfitGroups, products, items.map(item => item.id), curatedLooks);
  bagRecommendations.hidden = !suggestions.length;
  const current = [...recommendationList.children];
  if (current.length === suggestions.length && suggestions.every((product, index) =>
    current[index].dataset.bagRecommendation === product.id)) return;

  const rows = new Map(current.map(row => [row.dataset.bagRecommendation, row]));
  recommendationList.replaceChildren(...suggestions.map(product => rows.get(product.id) || makeRecommendation(product)));
}

function renderBag() {
  const count = items.reduce((total, item) => total + item.quantity, 0);
  bagCount.textContent = count;
  bagTrigger.setAttribute('aria-label', `Tasche öffnen, ${count} Artikel`);
  bagFooter.hidden = count === 0;
  renderBagRecommendations();

  if (!count) {
    bagItems.replaceChildren(element('p', 'Deine Tasche ist leer.'));
    return;
  }

  let subtotal = 0;
  let allPriced = true;
  const rows = items.map((item, index) => {
    const product = products.get(item.id);
    const priced = hasPrice(product);
    const price = priced ? product.price * item.quantity : 0;
    const row = document.createElement('div');
    row.dataset.bagProduct = product.id;
    const variant = `${product.name}, ${product.tone}, Größe ${item.size}`;
    const remove = element('button', 'Entfernen');
    remove.type = 'button';
    remove.className = 'bag-remove';
    remove.setAttribute('aria-label', `${variant} entfernen`);
    remove.addEventListener('click', () => {
      items = items.filter(entry => entry !== item);
      saveBag();
      bagStatus.textContent = `${variant} aus der Tasche entfernt.`;
      const nextRow = bagItems.children[index] || bagItems.lastElementChild;
      (nextRow?.querySelector('.bag-remove') || bagBrowse).focus();
    });
    const quantity = document.createElement('div');
    quantity.className = 'bag-quantity';
    quantity.setAttribute('role', 'group');
    quantity.setAttribute('aria-label', `Menge für ${variant}`);
    const steps = [-1, 1].map(change => {
      const direction = change < 0 ? 'verringern' : 'erhöhen';
      const step = element('button', change < 0 ? '−' : '+');
      step.type = 'button';
      step.className = 'icon-button';
      step.dataset.quantity = direction;
      step.setAttribute('aria-label', `Menge ${direction} für ${variant}`);
      step.disabled = item.quantity + change < 1 || item.quantity + change > 99;
      step.addEventListener('click', () => {
        item.quantity += change;
        saveBag();
        bagStatus.textContent = `${variant}, Menge ${item.quantity}.`;
        const updatedRow = bagItems.children[index];
        const nextControl = updatedRow.querySelector(`[data-quantity="${direction}"]:not(:disabled)`);
        (nextControl || updatedRow.querySelector('[data-quantity]:not(:disabled)')).focus({ preventScroll: true });
      });
      return step;
    });
    quantity.append(steps[0], element('span', item.quantity), steps[1]);
    const actions = document.createElement('div');
    actions.className = 'bag-line-actions';
    actions.append(quantity, remove);
    const photo = document.createElement('img');
    photo.className = 'bag-photo';
    photo.src = product.photos[0];
    photo.alt = '';
    photo.width = 72;
    photo.height = 108;
    const details = document.createElement('div');
    details.className = 'bag-line-copy';
    const label = element('p', `${product.tone} · Größe ${item.size}`);
    label.className = 'bag-line-meta';
    const name = element('h3', product.name);
    name.tabIndex = -1;
    details.append(
      name,
      label,
      element('p', priced ? euros(price) : 'Preis folgt'),
      actions,
    );
    row.className = 'bag-row';
    row.append(photo, details);
    subtotal += price;
    allPriced = allPriced && priced;
    return row;
  });
  bagItems.replaceChildren(...rows);
  const subtotalValue = bagFooter.querySelector('[data-subtotal]');
  subtotalValue.parentElement.hidden = !allPriced;
  subtotalValue.textContent = allPriced ? euros(subtotal) : '';
}
renderBag();

const dialogViewport = window.visualViewport;
const narrowDialogViewport = window.matchMedia('(max-width: 760px)');

function fitMobileDialog(dialog) {
  if (!dialogViewport || !narrowDialogViewport.matches) return;
  dialog.style.setProperty('--dialog-visible-top', `${Math.max(0, dialogViewport.offsetTop)}px`);
  dialog.style.setProperty('--dialog-visible-height', `${dialogViewport.height}px`);
}

function fitOpenDialog() {
  const dialog = document.querySelector('dialog[open]');
  if (dialog) fitMobileDialog(dialog);
}

dialogViewport?.addEventListener('resize', fitOpenDialog, { passive: true });
dialogViewport?.addEventListener('scroll', fitOpenDialog, { passive: true });

function showDialog(dialog, trigger) {
  const previous = document.querySelector('dialog[open]');
  if (previous) previous.close();
  if (trigger) returnFocus = trigger;
  fitMobileDialog(dialog);
  dialog.showModal();
}

for (const dialog of document.querySelectorAll('dialog')) {
  dialog.addEventListener('close', () => {
    if (document.querySelector('dialog[open]')) return;
    returnFocus?.focus({ preventScroll: true });
    returnFocus = undefined;
  });
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const { top, right, bottom, left } = dialog.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dialog.close();
  });
}

const searchCategories = [
  [/^wool-blend-jacket-/, 'jacke jacken jacket jackets blouson wolloptik wool look'],
  [/^men-gilet-reversible-/, 'weste westen wendewesten vest vests gilet gilets bodywarmer wendbar reversible travelstoff'],
  [/^men-jacket-reversible-/, 'jacke jacken jacket jackets wendejacken wendbar reversible travelstoff'],
  [/^men-parka-jacket-/, 'jacke jacken jacket jackets parkas kapuze kapuzenjacke kapuzenjacken hood hooded utility'],
  [/^men-cotton-shirt-long-sleeves-/, 'longsleeve langarm langarmshirt langarmshirts oberteil shirt shirts baumwolle lange armel'],
  [/^men-cotton-t-shirt-/, 'tshirt tee shirt shirts shortsleeve kurzarm kurzarmshirt kurzarmshirts oberteil baumwolle kurze armel'],
  [/^(men-trousers|tapered-chino)-/, 'hose hosen pantalon pants trouser trousers chino travelstoff'],
];
const searchColors = {
  Schwarz: 'black',
  Grau: 'gray grey',
  Dunkelgrau: 'grau gray grey dark charcoal anthrazit',
  Dunkelblau: 'blau blue dark navy',
  'Cloud Blue': 'blau hellblau light blue',
  'Teal Blue': 'blau petrol teal',
  Espresso: 'braun dunkelbraun brown',
  Bordeaux: 'burgundy bordeaux maroon weinrot',
  Oliv: 'olive grun gruen green',
  Beige: 'sand',
  Kit: 'ecru creme cream offwhite off-white',
  Falcon: 'taupe',
};
const exactCategoryTerms = new Set(['short', 'shorts', 'bermuda', 'bermudas', 'polo', 'polos']);

function normalizeSearch(value) {
  return value
    .toLocaleLowerCase('de')
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .replace(/ß/g, 'ss')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\bt\s*shirts?\b/g, 'tshirt')
    .replace(/\blong\s*sleeves?\b/g, 'longsleeve')
    .replace(/\bshort\s*sleeves?\b/g, 'shortsleeve')
    .trim();
}

const searchIndex = [...products].map(([id, product]) => {
  const label = normalizeSearch(`${product.name} ${product.tone}`);
  const category = searchCategories.find(([pattern]) => pattern.test(id))?.[1] || '';
  const colors = product.tone.split(/\s*\/\s*/).map(tone => searchColors[tone] || '').join(' ');
  const titleWords = label.split(' ');
  const length = product.name.match(/\bL(\d{2})\b/)?.[1] || '';
  const alternateWords = normalizeSearch(`${category} ${colors} ${length}`).split(' ');
  return { id, product, label, titleWords, alternateWords, words: [...new Set([...titleWords, ...alternateWords])] };
});
const featuredSearchResults = searchIndex.filter(({ product }) => product.featured);

function differsByOneLetter(term, word) {
  if (Math.abs(term.length - word.length) > 1) return false;
  let i = 0;
  while (i < term.length && term[i] === word[i]) i += 1;
  if (i === term.length && i === word.length) return false;
  if (term.length > word.length) return term.slice(i + 1) === word.slice(i);
  if (word.length > term.length) return term.slice(i) === word.slice(i + 1);
  return term.slice(i + 1) === word.slice(i + 1) ||
    (term[i] === word[i + 1] && term[i + 1] === word[i] && term.slice(i + 2) === word.slice(i + 2));
}

function scoreSearchTerm(entry, term) {
  if (entry.titleWords.includes(term)) return 6;
  if (entry.alternateWords.includes(term)) return 5;
  if (exactCategoryTerms.has(term)) return 0;
  if (entry.titleWords.some(word => word.startsWith(term))) return 4;
  if (entry.alternateWords.some(word => word.startsWith(term))) return 3;
  if (term.length < 4) return 0;
  return entry.words.some(word => differsByOneLetter(term, word)) ? 1 : 0;
}

function findSearchResults(query) {
  const terms = query.split(' ');
  const matches = searchIndex.flatMap(entry => {
    const scores = terms.map(term => scoreSearchTerm(entry, term));
    if (scores.includes(0)) return [];
    const score = scores.reduce((total, value) => total + value, entry.label.includes(query) ? 6 : 0);
    return [{ ...entry, score, literal: !scores.includes(1) }];
  });
  const literalMatches = matches.filter(({ literal }) => literal);
  return (literalMatches.length ? literalMatches : matches).sort((left, right) => right.score - left.score);
}

function renderSearch() {
  const query = normalizeSearch(searchField.value);
  const featured = featuredSearchResults.length ? featuredSearchResults : searchIndex.slice(0, 6);
  const matches = query ? findSearchResults(query) : featured;
  if (!matches.length) searchStatus.textContent = 'Keine passenden Produkte gefunden.';
  else if (!query) searchStatus.textContent = 'Ausgewählte Produkte';
  else searchStatus.textContent = matches.length === 1 ? '1 Produkt gefunden' : `${matches.length} Produkte gefunden`;

  searchResults.replaceChildren(...matches.map(({ id, product }) => {
    const link = element('a');
    link.href = productUrl(id);
    link.className = 'search-result';
    link.dataset.searchProduct = id;
    const photo = element('img');
    photo.className = 'search-result-photo';
    photo.src = product.photos[0];
    photo.alt = '';
    photo.width = 44;
    photo.height = 52;
    photo.loading = 'lazy';
    photo.decoding = 'async';
    const label = element('span', product.name);
    label.className = 'search-result-label';
    label.append(element('small', product.tone));
    link.append(photo, label);
    if (hasPrice(product)) link.append(element('span', euros(product.price)));
    return link;
  }));
}
searchField.addEventListener('input', renderSearch);
searchResults.addEventListener('click', event => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  if (event.target.closest('[data-search-product]')) search.close();
});
search.addEventListener('keydown', event => {
  if (event.defaultPrevented || event.isComposing || event.altKey || event.metaKey || event.ctrlKey) return;
  const atField = event.target === searchField;
  const links = [...searchResults.querySelectorAll('[data-search-product]')];
  const index = links.indexOf(event.target);
  if (!links.length || (!atField && index < 0)) return;
  if (atField && event.key === 'Enter') {
    event.preventDefault();
    links[0].click();
  } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    const next = event.key === 'ArrowDown' ? index + 1 : (atField ? links.length - 1 : index - 1);
    (links[next] || searchField).focus();
  }
});

document.addEventListener('click', event => {
  const open = event.target.closest('[data-open]');
  const close = event.target.closest('[data-close]');

  if (open) {
    const dialog = document.getElementById(open.dataset.open);
    if (dialog === search) renderSearch();
    showDialog(dialog, open);
    if (dialog === search) {
      search.scrollTop = 0;
      searchField.focus({ preventScroll: true });
    }
  }
  if (close) close.closest('dialog').close();
});

const menswearTrigger = document.querySelector('.menswear-trigger');
const menswearMenu = document.querySelector('#menswear-menu');
const firstMenswearLink = menswearMenu.querySelector('a');

function setMenswearOpen(open) {
  menswearTrigger.setAttribute('aria-expanded', open);
  menswearMenu.hidden = !open;
  if (open) firstMenswearLink.focus({ preventScroll: true });
}

menswearTrigger.addEventListener('click', () => setMenswearOpen(menswearMenu.hidden));
function dismissMenswearOutside(event) {
  if (!menswearMenu.hidden && !menswearMenu.contains(event.target) && !menswearTrigger.contains(event.target)) {
    setMenswearOpen(false);
  }
}
document.addEventListener('click', dismissMenswearOutside);
document.addEventListener('focusin', dismissMenswearOutside);
document.addEventListener('keydown', event => {
  if (menswearMenu.hidden || event.key !== 'Escape') return;
  event.preventDefault();
  setMenswearOpen(false);
  menswearTrigger.focus({ preventScroll: true });
});
window.addEventListener('resize', () => {
  if (!menswearMenu.hidden && menswearTrigger.getClientRects().length === 0) setMenswearOpen(false);
}, { passive: true });

document.addEventListener('click', event => {
  const link = event.target.closest('[data-collection-link]');
  if (!link || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  link.closest('dialog')?.close();
  if (menswearMenu.contains(link)) setMenswearOpen(false);
});

if (document.body.hasAttribute('data-shop-home')) {
  const legacyCategoryLinks = new Map([...document.querySelectorAll('[data-legacy-category]')]
    .map(link => ['#menswear-' + link.dataset.legacyCategory, link.href]));
  const followLegacyCategory = () => {
    const location = legacyCategoryLinks.get(window.location.hash);
    if (location) window.location.replace(location);
  };
  window.addEventListener('hashchange', followLegacyCategory);
  followLegacyCategory();
}

export function addBagItems(entries, trigger) {
  if (!Array.isArray(entries) || !entries.length || entries.some(entry => {
    const product = products.get(entry?.id);
    return !product || !sizesFor(product).includes(entry.size);
  })) return false;

  items = loadBag(items);
  for (const { id, size } of entries) {
    const item = items.find(entry => entry.id === id && entry.size === size);
    if (item) item.quantity = Math.min(item.quantity + 1, 99);
    else items.push({ id, size, quantity: 1 });
  }
  saveBag();
  if (!bag.open) showDialog(bag, trigger);
  return true;
}
