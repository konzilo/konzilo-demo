// Loaded by `node --import` before the editors' service: its lookups of the name `mailbox`, where the core sends the
// forms' mail on a local copy with a mailbox (its src/service/local-mailbox.js, MAILBOX_HOST), find the loopback,
// where the image's Mailpit takes SMTP. Compose's network names the service `mailbox`; one container has no such
// network, the core has no setting for the mailbox's address beside its peers' (its compose/README.md, What another
// arrangement sets), and the engine writes the container's /etc/hosts, which `node` may not change. Every other name
// is looked up as before.

import dns from 'node:dns';

export const NAME = 'mailbox';
export const ADDRESS = '127.0.0.1';

const lookup = dns.lookup;
dns.lookup = function lookupWithMailbox(hostname, options, callback) {
  return lookup.call(this, hostname === NAME ? ADDRESS : hostname, options, callback);
};
const promised = dns.promises.lookup;
dns.promises.lookup = function lookupWithMailbox(hostname, options) {
  return promised.call(this, hostname === NAME ? ADDRESS : hostname, options);
};
