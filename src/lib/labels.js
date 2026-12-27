/**
 * A label of the site description, one text or one by interface language, `{ "en": …, "sv": … }`, in a language, by
 * its locale, `sv_SE`: its own, else British English's, as ADR 0066 of the core has a site's own label read by a visitor.
 * @param {string | Record<string, string>} label
 * @param {string} locale
 */
export function labelIn(label, locale) {
  if (typeof label === 'string') return label;
  return label?.[locale.split('_')[0]] ?? label?.en;
}
