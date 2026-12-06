// A post's facts, the values of its type's own fields, as a case study and a vacancy show them beside or under their
// opening, as the approved design had them: each under its label in the site description in the page's language, a
// unit the label gives after its last comma ("Solar capacity, MWp") put after the value instead, a number in the page's
// language, a day as a <time> in the core's long form, a select's option by the label the core gives it in the page's
// language, and each post a field of the type `post` chooses by its name in breadcrumbs, else its title, linked to its
// address, as the core's chosenPosts() gives them in the page's language. A field without a value is left out.
import { chosenPosts } from '@kntnt/konzilo/astro/chosen-posts';
import { longDate, optionLabel } from '@kntnt/konzilo/astro/helpers';
import { publicSite } from '@kntnt/konzilo/astro';
import description from '../../site-description.json';
import { labelIn } from './words.js';

const escapeText = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escapeAttribute = (text) => escapeText(text).replace(/"/g, '&quot;');

// A number in the page's language, with the unit its label gives after it.
const numberText = (value, unit, languageTag) => `${Number(value).toLocaleString(languageTag, { maximumFractionDigits: 1 })}${unit ? ` ${unit}` : ''}`;

// A field's label in a language, by its locale, and the unit it gives after its last comma ("Solar capacity, MWp"), for
// a number.
const labelAndUnit = (field, locale) => {
  const label = labelIn(field.label, locale);
  return field.type === 'number' || field.type === 'integer' ? label.split(/,\s*(?=[^,]+$)/) : [label];
};

// The posts a field of the type `post` chooses, as HTML: each by its name in breadcrumbs, else its title, linked to its
// address where its type has one.
async function chosenText(entry, name) {
  const chosen = await chosenPosts(entry, name);
  return chosen.map(({ entry: post, url }) => {
    const text = escapeText(post.data.breadcrumb?.trim() || post.data.title);
    return url ? `<a href="${escapeAttribute(url)}">${text}</a>` : text;
  }).join(', ');
}

/**
 * The facts of a post, in the order `names` gives, each { label, value }, the value as HTML.
 * @param {{ data: object }} entry The post's entry.
 * @param {string} type The post's type in the site description.
 * @param {string[]} names The fields shown.
 * @param {URL} url The page's address, Astro.url, whose language the values take.
 */
export async function factsOf(entry, type, names, url) {
  const fields = description.types[type].fields;
  const { languageTag, locale } = publicSite(url);
  const facts = await Promise.all(names.filter((name) => ![undefined, null, ''].includes(entry.data[name])).map(async (name) => {
    const field = fields[name];
    const [label, unit] = labelAndUnit(field, locale);
    if (field.type === 'post') return { label, value: await chosenText(entry, name) };
    const value = field.control === 'select' ? optionLabel(entry, name, url) : entry.data[name];
    if (field.type === 'date') {
      const day = new Date(value);
      return { label, value: `<time datetime="${day.toISOString().slice(0, 10)}">${escapeText(longDate(day, url))}</time>` };
    }
    if (field.type === 'number' || field.type === 'integer') return { label, value: escapeText(numberText(value, unit, languageTag)) };
    return { label, value: escapeText(value) };
  }));
  return facts.filter((fact) => fact.value !== '');
}

/**
 * A post's number fields as key figures, in the order `names` gives, each { value, label } as text: the value in the
 * page's language with its unit, the label the field's without it. A field without a value is left out.
 * @param {{ data: object }} entry The post's entry.
 * @param {string} type The post's type in the site description.
 * @param {string[]} names The number fields shown.
 * @param {URL} url The page's address, Astro.url, whose language the values take.
 */
export function figuresOf(entry, type, names, url) {
  const fields = description.types[type].fields;
  const { languageTag, locale } = publicSite(url);
  return names.filter((name) => ![undefined, null, ''].includes(entry.data[name])).map((name) => {
    const [label, unit] = labelAndUnit(fields[name], locale);
    return { value: numberText(entry.data[name], unit, languageTag), label };
  });
}
