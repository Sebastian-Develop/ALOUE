const slots = ['jacket', 'shirt', 'trousers'];
const slotCollections = {
  jacket: ['jacken', 'wendewesten'],
  shirt: ['t-shirts-longsleeves'],
  trousers: ['hosen-shorts'],
};

export function groupOutfitProducts(inventory) {
  return Object.fromEntries(slots.map(slot => [slot, inventory.filter(product =>
    product.collections.some(collection => slotCollections[slot].includes(collection)))]));
}

function visualId(slot, id) {
  return slot === 'trousers' && id ? id.replace(/-l3[24]-/, '-l-') : id ?? '';
}

export function outfitSignature(selection) {
  return slots.map(slot => visualId(slot, selection[slot])).join('|');
}

// These catalogue photos show the reverse side. The preview samples the same shell.
const reverseSidePhotos = new Set([
  'men-gilet-reversible-falcon-espresso',
  'men-jacket-reversible-falcon-espresso',
  'men-jacket-reversible-beige-kit',
]);

function colorFromSwatch(swatch) {
  if (typeof swatch !== 'string' || !/^#[0-9a-f]{6}$/i.test(swatch)) return null;
  const [red, green, blue] = [1, 3, 5].map(index => {
    const channel = Number.parseInt(swatch.slice(index, index + 2), 16) / 255;
    return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
  });

  // Linear sRGB to Oklab, https://bottosson.github.io/posts/oklab/
  const l = Math.cbrt(.4122214708 * red + .5363325363 * green + .0514459929 * blue);
  const m = Math.cbrt(.2119034982 * red + .6806995451 * green + .1073969566 * blue);
  const s = Math.cbrt(.0883024619 * red + .2817188376 * green + .6299787005 * blue);
  const lightness = .2104542553 * l + .7936177850 * m - .0040720468 * s;
  const a = 1.9779984951 * l - 2.4285922050 * m + .4505937099 * s;
  const b = .0259040371 * l + .7827717662 * m - .8086757660 * s;
  return { lightness, a, b, chroma: Math.hypot(a, b) };
}

function formality(product, slot) {
  if (slot === 'trousers') return .62;
  if (slot === 'shirt') return product.id.includes('-long-sleeves-') ? .52 : .43;
  const categories = product.collections || [];
  if (categories.includes('wendewesten')) return .33;
  if (categories.includes('kapuzenjacken')) return .3;
  return categories.includes('wendejacken') ? .54 : .76;
}

function piece(slot, id, product) {
  const visual = visualId(slot, id);
  if (!product) return { id, visual, color: null, formality: null, material: '' };
  const side = reverseSidePhotos.has(id) ? 1 : 0;
  return {
    id,
    visual,
    color: colorFromSwatch(product.swatches?.[side] || product.swatches?.[0]),
    formality: formality(product, slot),
    material: product.material || '',
  };
}

function pairScore(left, right, targetContrast, coordinated = false) {
  if (!left.id || !right.id) return 0;
  let score = 0;
  if (left.color && right.color) {
    const first = left.color;
    const second = right.color;
    const contrast = Math.abs(first.lightness - second.lightness);
    // The shirt needs visual separation from surrounding layers. Outerwear and
    // trousers can share a tone, especially when they use the same fabric.
    score += 1 - Math.max(0, targetContrast - contrast) * (coordinated ? .9 : 2.4)
      - Math.max(0, contrast - targetContrast) * .85;
    const separation = Math.hypot(contrast, first.a - second.a, first.b - second.b);
    if (separation < .08) score -= (coordinated ? .1 : .48) * (1 - separation / .08);
    const chroma = Math.min(first.chroma, second.chroma);
    if (chroma > .023) {
      const hueAgreement = (first.a * second.a + first.b * second.b) / (first.chroma * second.chroma);
      score += Math.min(1, (chroma - .023) / .035) * hueAgreement * .35;
    }
  }

  if (left.formality !== null && right.formality !== null) {
    score += .16 * (1 - Math.abs(left.formality - right.formality));
  }
  if (left.material && left.material === right.material) score += .14;
  return score;
}

function outfitPairScore(leftSlot, left, rightSlot, right) {
  if (leftSlot !== 'shirt' && rightSlot !== 'shirt') return pairScore(left, right, .14, true) * 1.2;
  return pairScore(left, right, leftSlot === 'jacket' || rightSlot === 'jacket' ? .29 : .24);
}

function curatedCombinations(groups, products, looks) {
  const slotById = new Map(slots.flatMap(slot => (groups[slot] || []).map(({ id }) => [id, slot])));
  const pairs = new Set();
  const complete = new Set();
  for (const look of looks) {
    if (!Array.isArray(look?.items) || look.items.length < 2 || look.items.length > slots.length) continue;
    if (!look.items.every(id => slotById.has(id) && products.has(id))) continue;
    const items = Object.fromEntries(look.items.map(id => [slotById.get(id), id]));
    if (Object.keys(items).length !== look.items.length) continue;

    const [first, second, third] = slots.filter(slot => items[slot]).map(slot => visualId(slot, items[slot]));
    pairs.add(`${first}|${second}`);
    if (third) {
      pairs.add(`${first}|${third}`);
      pairs.add(`${second}|${third}`);
      complete.add(outfitSignature(items));
    }
  }
  return { pairs, complete };
}

export function recommendOutfitComplements(groups, products, cartIds, curatedLooks = []) {
  const cart = new Set(cartIds);
  const anchors = slots.map(slot => groups[slot].filter(({ id }) => cart.has(id))
    .map(product => piece(slot, product.id, product)));
  if (anchors.every(group => !group.length) || anchors.every(group => group.length)) return [];

  const { pairs } = curatedCombinations(groups, products, curatedLooks);
  const recommendations = [];
  for (const [index, slot] of slots.entries()) {
    if (anchors[index].length) continue;
    let best = null;
    let bestScore = -Infinity;
    for (const product of groups[slot]) {
      if (cart.has(product.id)) continue;
      const candidate = piece(slot, product.id, product);
      const score = anchors.reduce((total, group, otherIndex) => {
        if (!group.length) return total;
        return total + Math.max(...group.map(anchor => {
          const key = otherIndex < index ? `${anchor.visual}|${candidate.visual}` : `${candidate.visual}|${anchor.visual}`;
          return outfitPairScore(slot, candidate, slots[otherIndex], anchor) + (pairs.has(key) ? .42 : 0);
        }));
      }, 0);
      if (score > bestScore) {
        best = product;
        bestScore = score;
      }
    }
    if (best) recommendations.push(best);
  }
  return recommendations;
}

export function matchOutfit(groups, products, selection, preferredLook, pinned = new Set(), { seen = new Set(), curatedLooks = [] } = {}) {
  const options = Object.fromEntries(slots.map(slot => {
    const id = selection[slot] ?? null;
    const keep = pinned.has(slot) || (slot === 'jacket' && selection.jacket === null);
    const candidates = groups[slot] || [];
    if (keep || !candidates.length) return [slot, [piece(slot, id, products.get(id))]];
    const currentVisual = visualId(slot, id);
    const ranked = candidates
      .filter(product => product.id === id || visualId(slot, product.id) !== currentVisual)
      .map(product => piece(slot, product.id, product));
    ranked.sort((left, right) => left.id.localeCompare(right.id, 'en'));
    return [slot, ranked];
  }));

  const { pairs, complete } = curatedCombinations(groups, products, curatedLooks);
  const pairBonus = (left, right) => pairs.has(`${left.visual}|${right.visual}`) ? .14 : 0;
  const shirtTrouser = options.shirt.map(shirt => options.trousers.map(trousers =>
    outfitPairScore('shirt', shirt, 'trousers', trousers) + pairBonus(shirt, trousers)));
  const jacketTrouser = options.jacket.map(jacket => options.trousers.map(trousers =>
    outfitPairScore('jacket', jacket, 'trousers', trousers) + pairBonus(jacket, trousers)));
  const current = outfitSignature(selection);
  const preferred = (slot, item) => item.id && item.id === preferredLook?.[slot] ? .07 : 0;
  const accent = item => Number(item.color?.chroma > .045);
  let best = null;
  let bestScore = -Infinity;
  for (const [j, jacket] of options.jacket.entries()) {
    for (const [s, shirt] of options.shirt.entries()) {
      const neutralShirt = shirt.color ? .18 * (1 - Math.min(1, shirt.color.chroma / .05)) : 0;
      const upper = outfitPairScore('jacket', jacket, 'shirt', shirt) + pairBonus(jacket, shirt) +
        preferred('jacket', jacket) + preferred('shirt', shirt) + neutralShirt;
      const upperAccents = accent(jacket) + accent(shirt);
      for (const [t, trousers] of options.trousers.entries()) {
        const signature = `${jacket.visual}|${shirt.visual}|${trousers.visual}`;
        if (signature === current || seen.has(signature)) continue;
        const score = upper + shirtTrouser[s][t] + jacketTrouser[j][t] + preferred('trousers', trousers) -
          Math.max(0, upperAccents + accent(trousers) - 1) * .2 + (complete.has(signature) ? .28 : 0);
        if (score > bestScore) {
          best = { ...selection, jacket: jacket.id, shirt: shirt.id, trousers: trousers.id };
          bestScore = score;
        }
      }
    }
  }
  return best;
}
