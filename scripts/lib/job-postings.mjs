// A vacancy's job posting held to what Google's guide to job postings asks of one (Google Search Central, "Job
// posting (JobPosting) structured data"), since its Rich Results Test is a service outside the repositories, which no
// check here uses: the page's graph, the `application/ld+json` the core writes, holds one JobPosting, with
//
// - `title`, the job's title, and `description`, its body as HTML in paragraphs, which is not the title;
// - `datePosted` and `validThrough`, each a moment in ISO 8601;
// - `hiringOrganization`, the publisher by its `@id`, a node of the graph with its name, and its postal address's
//   `addressCountry`, where it has one, the two letters of ISO 3166-1 alpha-2, which the Rich Results Test reads;
// - `jobLocation`, a `Place` with its name and a PostalAddress whose `addressCountry` is the two letters of ISO 3166-1
//   alpha-2, as the guide requires, and its town, `addressLocality`, written in the posting itself, since Google's Rich
//   Results Test refuses a jobLocation that names a LocalBusiness by its `@id`;
// - `employmentType`, one of the guide's eight values, as they are written.
//
// Plain JavaScript that reads HTML alone, so that `konzilo run check` runs it on the built pages.

// The values the guide gives employmentType, case and all.
const EMPLOYMENT_TYPES = ['FULL_TIME', 'PART_TIME', 'CONTRACTOR', 'TEMPORARY', 'INTERN', 'VOLUNTEER', 'PER_DIEM', 'OTHER'];
// A moment in ISO 8601, to the minute at least, with its offset or Z; and a day alone, which datePosted may be.
const MOMENT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The nodes of a page's graph, from its HTML: every node of each `application/ld+json` script, the nodes of an
 * `@graph` one by one.
 * @param {string} html
 */
export function graphOf(html) {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap(([, json]) => {
    const data = JSON.parse(json);
    return Array.isArray(data['@graph']) ? data['@graph'] : [data];
  });
}

// The nodes of a graph of a type.
export const nodesOf = (graph, type) => graph.filter((node) => [node['@type']].flat().includes(type));

/**
 * What a page's job posting lacks of what Google's guide asks, as lines to print; none where it holds it all.
 * `office`, where given, is how the `@id` of the office the vacancy chooses ends, `/#office-<slug>`: its jobLocation must be
 * that office's LocalBusiness node of the graph as a Place, by the node's name and postal address.
 * @param {object[]} graph The page's graph, graphOf() of its HTML.
 * @param {{ office?: string }} [wanted]
 */
export function jobPostingProblems(graph, { office } = {}) {
  const postings = nodesOf(graph, 'JobPosting');
  if (postings.length !== 1) return [`holds ${postings.length} JobPosting nodes, not one`];
  const [posting] = postings;
  const byId = new Map(graph.filter((node) => node['@id']).map((node) => [node['@id'], node]));
  const resolved = (value) => (value && typeof value === 'object' && Object.keys(value).length === 1 && value['@id'] ? byId.get(value['@id']) : value);
  const problems = [];
  const text = (value) => (typeof value === 'string' ? value.trim() : '');
  if (text(posting.title) === '') problems.push('has no title');
  if (!/<p[\s>]/.test(text(posting.description))) problems.push('has no description in HTML paragraphs');
  if (text(posting.description) === text(posting.title)) problems.push('has its title as its description');
  if (!MOMENT.test(text(posting.datePosted)) && !DAY.test(text(posting.datePosted))) problems.push(`has datePosted ${JSON.stringify(posting.datePosted)}, no date in ISO 8601`);
  if (!MOMENT.test(text(posting.validThrough))) problems.push(`has validThrough ${JSON.stringify(posting.validThrough)}, no moment in ISO 8601`);
  const types = [posting.employmentType].flat();
  if (types.length === 0 || !types.every((one) => EMPLOYMENT_TYPES.includes(one))) problems.push(`has employmentType ${JSON.stringify(posting.employmentType)}, not of ${EMPLOYMENT_TYPES.join(', ')}`);
  const organization = resolved(posting.hiringOrganization);
  if (!organization) problems.push(`has hiringOrganization ${JSON.stringify(posting.hiringOrganization)}, which the graph holds no node of`);
  else if (text(organization.name) === '') problems.push('has a hiringOrganization without its name');
  else if (organization.address && !/^[A-Z]{2}$/.test(text(organization.address.addressCountry))) problems.push(`has a hiringOrganization whose addressCountry is ${JSON.stringify(organization.address.addressCountry)}, not the two letters of ISO 3166-1 alpha-2`);
  const places = [posting.jobLocation].flat().filter(Boolean);
  if (places.length === 0) problems.push('has no jobLocation');
  for (const place of places) {
    if (place['@type'] !== 'Place') problems.push(`has jobLocation ${JSON.stringify(place)}, no Place written in the posting`);
    if (text(place.name) === '') problems.push('has a jobLocation without its name');
    const address = place.address;
    if (address?.['@type'] !== 'PostalAddress') problems.push(`has a jobLocation, ${place['@id'] ?? place.name}, without a PostalAddress`);
    else {
      if (!/^[A-Z]{2}$/.test(text(address.addressCountry))) problems.push(`has a jobLocation whose addressCountry is ${JSON.stringify(address.addressCountry)}, not the two letters of ISO 3166-1 alpha-2`);
      if (text(address.addressLocality) === '') problems.push('has a jobLocation without its town, addressLocality');
    }
  }
  if (office !== undefined) {
    const node = nodesOf(graph, 'LocalBusiness').find((one) => one['@id']?.endsWith(office));
    if (!node) problems.push(`is on a page that holds no LocalBusiness of its office, ${office}`);
    else if (!(places.length === 1 && places[0].name === node.name && JSON.stringify(places[0].address) === JSON.stringify(node.address))) problems.push(`has jobLocation ${JSON.stringify(posting.jobLocation)}, not its office, ${office}, by its name and address`);
  }
  return problems;
}
