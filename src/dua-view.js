import source from '../duas.txt?raw';
import { parseDuas } from './duas.js';

const categories = parseDuas(source);

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function duaCard(dua, t, number) {
  const card = element('article', 'dua', '');
  card.append(element('h3', 'dua-title', dua.title));
  if (dua.count) card.append(element('p', 'dua-count', t('duaCount', { count: number(dua.count) })));
  if (dua.arabic) {
    const arabic = element('p', 'dua-arabic', dua.arabic);
    arabic.lang = 'ar';
    arabic.dir = 'rtl';
    card.append(arabic);
  }
  for (const [name, label] of [['pronunciation', 'duaPronunciation'], ['meaning', 'duaMeaning'], ['reference', 'duaReference']]) {
    if (dua[name]) card.append(element('p', 'dua-label', t(label)), element('p', 'dua-text', dua[name]));
  }
  return card;
}

export function renderDuas(list, language, t) {
  const open = new Set([...list.children].flatMap((node, index) => (node.open ? [index] : [])));
  const format = new Intl.NumberFormat(language === 'bn' ? 'bn-BD' : 'en');
  const number = (value) => format.format(value);
  list.replaceChildren(...categories.map((category, index) => {
    const details = element('details', 'more-times dua-category', '');
    details.open = open.has(index);
    const summary = element('summary', '', category[language]);
    summary.append(' ', element('small', '', `(${number(category.duas.length)})`));
    details.append(summary);
    if (category.duas.length) details.append(...category.duas.map((dua) => duaCard(dua, t, number)));
    else details.append(element('p', 'help-text', t('duaEmpty')));
    return details;
  }));
}
