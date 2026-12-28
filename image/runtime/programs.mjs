// The programs of one Konzilo site, as Compose runs them in containers of their own (the core's
// compose/compose.yaml), arranged here in one container: what each is started with, what tells that it answers,
// and in which order they start. The supervisor runs them at each start, and prepare.mjs, when the image is
// built, runs some of them as a first start of Compose does.

import { existsSync, readFileSync } from 'node:fs';

// The four origins, each a port on localhost, the same inside the container and outside, since Forgejo's own
// address, its answers for large files and the sign-in's redirects all name it.
export const PORTS = { site: 8080, admin: 8081, git: 8082, preview: 8083 };
export const origin = (port) => `http://localhost:${port}`;

// The local mailbox (the core's ADR 0003, its compose/README.md, A local copy's mailbox): Mailpit, whose page is the
// fifth port, after the four hosts', as `new-site` gives a local copy, and served by Mailpit itself, not the web
// server; and its SMTP port, the core's own, which nothing publishes.
export const MAIL_PORT = 8084;
export const MAILBOX_SMTP_PORT = 1025;

// The port the web server answers the editors' service at, whether the visitors' service and the live preview answer,
// for the site's status address, /_konzilo/health on the admin host (the core's compose/web/Caddyfile). It listens at
// every address, since the two are in containers of their own in Compose, and nothing publishes it.
export const WEB_ASKED_PORT = 2082;

// The recipient of each of the site's forms, which prepare.mjs keeps in the service's data as an Admin keeps it on
// the Mail page, so that a form sent on the site is mailed to the local mailbox with no Admin's action. Each is
// fictional, at a domain reserved for examples (RFC 2606); every form the site description declares has one, or the
// image's build stops.
export const FORM_RECIPIENTS = {
  contact: 'hello@example.com',
  assessment: 'site-assessments@example.com',
  newsletter: 'newsletter@example.com',
};

// The site's name: Forgejo's organisation, the search collection, and the prefix of its cookies.
export const SITE = 'ampfield';

const DEMO = new URL('./', import.meta.url).pathname;
export const PEOPLE = JSON.parse(readFileSync(`${DEMO}people.json`, 'utf8')).people;
export const ADMIN = PEOPLE.find((person) => person.role === 'Admin');

// What Compose gives the core's services, the same for every program here; and where each program reaches its
// peers, on the loopback, and keeps its own folders, by the settings the core's compose/README.md lists under
// "What another arrangement sets".
export const ENVIRONMENT = {
  KONZILO_SITE: SITE,
  KONZILO_ACCOUNT: ADMIN.user,
  // The people the seed makes, each with the role of its team (konzilo/konzilo#71).
  KONZILO_PEOPLE: PEOPLE.map((person) => `${person.user}:${person.team.replace(/s$/, '')}`).join(','),
  KONZILO_REPOSITORY: `${SITE}/source`,
  // The content repository, whose LFS objects, the published documents, the web server lets through at Forgejo's
  // origin, so that a build that takes it anew, as after a purge, checks them out.
  KONZILO_CONTENT_REPOSITORY: `${SITE}/content`,
  KONZILO_PORT_SITE: String(PORTS.site),
  KONZILO_PORT_ADMIN: String(PORTS.admin),
  KONZILO_PORT_GIT: String(PORTS.git),
  KONZILO_PORT_PREVIEW: String(PORTS.preview),
  KONZILO_ORIGIN: origin(PORTS.site),
  KONZILO_SITE_ORIGIN: origin(PORTS.site),
  KONZILO_ADMIN_ORIGIN: origin(PORTS.admin),
  KONZILO_FORGEJO_ORIGIN: origin(PORTS.git),
  KONZILO_PREVIEW_ORIGIN: origin(PORTS.preview),
  // A local copy's mail, as the core's site template writes its .env: it lands in the local mailbox, which sends
  // none on. KONZILO_PORT_MAIL is the port of its page. The mailbox takes SMTP on the container's loopback, which
  // the editors' service is told by KONZILO_PEER_MAILBOX, where Compose's default is `mailbox:1025`, its service's
  // name; Forgejo, which mails a colleague the Admin adds on the Users page, sends to the same host and port, by
  // which the Users page knows that Forgejo's mail lands in the mailbox (the core's compose/README.md, A local
  // copy's mailbox).
  KONZILO_PORT_MAIL: String(MAIL_PORT),
  KONZILO_FORGEJO_MAIL: 'true',
  KONZILO_FORGEJO_MAIL_PROTOCOL: 'smtp',
  KONZILO_FORGEJO_SMTP_ADDR: '127.0.0.1',
  KONZILO_FORGEJO_SMTP_PORT: String(MAILBOX_SMTP_PORT),
  ASTRO_TELEMETRY_DISABLED: '1',
  // The builder asks each video's service what it says of a video a saved post embeds, for the structured data, as
  // the core's Compose does by default. The seed keeps no facts, so the first build, when the image is built, asks
  // YouTube for the roof article's video in each language, and the ledger keeps what it says.
  KONZILO_VIDEO_SERVICES: 'on',
  KONZILO_PEER_FORGEJO: 'http://127.0.0.1:3000',
  KONZILO_PEER_TYPESENSE: 'http://127.0.0.1:8108',
  KONZILO_PEER_EDITORS: 'http://127.0.0.1:4100',
  KONZILO_PEER_VISITORS: 'http://127.0.0.1:4200',
  KONZILO_PEER_PREVIEW: 'http://127.0.0.1:4000',
  KONZILO_PEER_WEB: `http://127.0.0.1:${WEB_ASKED_PORT}`,
  KONZILO_PEER_MAILBOX: `127.0.0.1:${MAILBOX_SMTP_PORT}`,
  KONZILO_LISTEN: '127.0.0.1',
  KONZILO_WEBHOOK_HOST: 'loopback',
};

// Forgejo as its rootless image runs it, with its settings in app.ini, which prepare.mjs writes.
export const FORGEJO_HOME = '/var/lib/gitea';
export const FORGEJO_INI = `${FORGEJO_HOME}/custom/conf/app.ini`;
export const FORGEJO_ENVIRONMENT = {
  GITEA_WORK_DIR: FORGEJO_HOME,
  GITEA_CUSTOM: `${FORGEJO_HOME}/custom`,
  GITEA_APP_INI: FORGEJO_INI,
  GITEA_TEMP: '/tmp/gitea',
  TMPDIR: '/tmp/gitea',
  HOME: `${FORGEJO_HOME}/git`,
};

// The file the builder writes when its first build after a start is done, in temporary space, which every
// start begins without (compose.yaml's health check of the builder).
export const BUILT = '/tmp/built';

// The file the data sources' program writes once it is ready, at once where the site declares no source, in
// temporary space (compose.yaml's health check of `sources`).
export const SOURCES_READY = '/tmp/ready';

// The file the backup's program writes once it has read its settings, saying how each destination stands, which
// the editors' service reads and an Admin's Publishing page shows (the core's bin/konzilo-backup.js).
export const BACKUP_STATE = '/backup-control/state.json';

// The PATH of the service's two roles, as the core's service image sets it (its compose/service/Dockerfile).
export const SERVICE_PATH = '/usr/local/bin';

// Something that answers: an HTTP answer that `ok` accepts, within two seconds.
const answers = (url, ok = (answer) => answer.ok) => async () => {
  try {
    return await ok(await fetch(url, { signal: AbortSignal.timeout(2000) }));
  } catch {
    return false;
  }
};

// That search answers as a visitor's search page asks it, through the web server on the site's host: `url`
// answers 200 with a list of results that is not empty, within `timeoutMs`. `lastAnswer()` says what it got
// last when it did not, short enough for the terminal.
export function searchCheck(url, { timeoutMs = 2000 } = {}) {
  let last = null;
  return {
    async ready() {
      try {
        const answer = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(timeoutMs) });
        const text = await answer.text();
        if (!answer.ok) {
          last = `status ${answer.status}: ${text.replace(/\s+/g, ' ').trim().slice(0, 60)}`;
          return false;
        }
        let hits = null;
        try {
          hits = JSON.parse(text).hits;
        } catch {
          // not JSON: no results
        }
        if (Array.isArray(hits) && hits.length > 0) return true;
        last = `status ${answer.status} with no results`;
        return false;
      } catch (error) {
        last = `no answer: ${error.cause?.code ?? error.message}`;
        return false;
      }
    },
    lastAnswer: () => last,
  };
}

// Each program: who it is to a visitor reading the terminal, its command, its own environment, and what says
// that it answers. A program with `background` is not waited for before the site is ready. One with `startsAgain` ends
// itself with status 0 for Compose to start it again (`restart: unless-stopped`), which the supervisor does here; every
// other that ends by itself has failed. One without a command is a check, which nothing starts.
export const PROGRAMS = {
  forgejo: {
    label: 'Forgejo',
    command: ['forgejo', 'web'],
    environment: FORGEJO_ENVIRONMENT,
    ready: answers('http://127.0.0.1:3000/api/healthz'),
  },
  typesense: {
    label: 'Typesense',
    command: ['typesense-server', '--data-dir', '/typesense-data', '--config', '/typesense-secret/typesense.ini',
      '--api-address', '127.0.0.1', '--api-port', '8108', '--peering-address', '127.0.0.1', '--peering-port', '8107',
      '--reset-peers-on-error', '--thread-pool-size', '1', '--num-collections-parallel-load', '1'],
    ready: answers('http://127.0.0.1:8108/health', async (answer) => answer.ok && (await answer.json()).ok === true),
  },
  // Its settings name one more listener, a socket in /tmp by which it hands a save that waits on to itself as it reads
  // its settings again (Konzilo 0.46.0). Compose gives it a /tmp no other program shares; here every program shares it,
  // which opens nothing: each of them reaches Forgejo itself on the loopback.
  web: {
    label: 'Caddy',
    command: ['caddy', 'run', '--config', '/konzilo/compose/web/Caddyfile', '--adapter', 'caddyfile', '--watch'],
    // The names the four hosts answer for, every other refused with 421: a local copy's, the loopback's, as
    // compose.yaml gives them; the command publishes the ports to the loopback alone.
    environment: { XDG_CONFIG_HOME: '/caddy/config', XDG_DATA_HOME: '/caddy/data', KONZILO_WEB_HOSTS: 'localhost 127.0.0.1 ::1 *.localhost' },
    ready: answers(`http://127.0.0.1:${PORTS.site}/`, (answer) => answer.status < 500),
  },
  // The service's two roles run as the core's service image runs them since Konzilo 0.41.0, with Node and the
  // core's files alone and no shell: their PATH is /usr/local/bin, where the image's Node is, so that they find no
  // program of Debian's, git and sh among them, here either. A migration step runs in Node itself.
  visitors: {
    label: "the visitors' service",
    command: ['node', '/konzilo/bin/konzilo-service.js', 'visitors'],
    environment: { PATH: SERVICE_PATH },
    ready: answers('http://127.0.0.1:4200/health'),
  },
  // The editors' service mails the forms' submissions and a personal share link through the Mail page's settings,
  // which, where Compose gives it the local mailbox's page, KONZILO_LOCAL_MAILBOX, start at the mailbox, at
  // KONZILO_PEER_MAILBOX, on the loopback, where Mailpit takes SMTP. It reads how the backup stands, and whether the
  // backup holds the saves, in /backup-control.
  editors: {
    label: "the editors' service",
    command: ['node', '/konzilo/bin/konzilo-service.js', 'editors'],
    environment: { PATH: SERVICE_PATH, KONZILO_FOLDER_SECRET: '/editors-secret', KONZILO_LOCAL_MAILBOX: origin(MAIL_PORT) },
    ready: answers('http://127.0.0.1:4100/health'),
  },
  // The local mailbox, Mailpit, as Compose's `mailbox` runs it with the profile `local-mailbox`: it keeps each mail
  // it is sent and sends none on, asks the network nothing, and keeps the mail in a temporary file Mailpit removes
  // when it stops, so each start begins with it empty. Its page is published at MAIL_PORT, as the web server's hosts
  // are, and its SMTP port is on the loopback alone, inside the container.
  mailbox: {
    label: 'the mailbox',
    command: ['mailpit', '--listen', `0.0.0.0:${MAIL_PORT}`, '--smtp', `127.0.0.1:${MAILBOX_SMTP_PORT}`],
    environment: { MP_DISABLE_VERSION_CHECK: 'true' },
    ready: answers(`http://127.0.0.1:${MAIL_PORT}/readyz`),
  },
  preview: {
    label: 'the live preview',
    command: ['node', '/konzilo/bin/konzilo-preview.js'],
    environment: { KONZILO_FOLDER_SECRET: '/preview-secret', KONZILO_FOLDER_WORK: '/preview-work' },
    ready: answers('http://127.0.0.1:4000/_konzilo/preview/health'),
    // Within half a minute of an Admin's purge, so that nothing of what went is left in its memory.
    startsAgain: true,
  },
  // It sleeps until the editors' service asks for an Admin's purge in /purge-control, and serves nothing, so
  // nothing tells that it answers but that it runs. As it pushes the source it holds every save, as the backup would, by
  // a file for each second in /backup-control, where the web server and the editors' service look (Konzilo 0.46.0).
  purge: {
    label: 'the purge',
    command: ['node', '/konzilo/bin/konzilo-purge.js'],
    environment: { KONZILO_FOLDER_SECRET: '/purge-secret', KONZILO_FOLDER_WORK: '/purge-work' },
    ready: async () => true,
  },
  // It sleeps until the editors' service asks in /accounts-control for what an Admin does on the Users page, and
  // serves nothing, so nothing tells that it answers but that it runs.
  accounts: {
    label: 'the accounts',
    command: ['node', '/konzilo/bin/konzilo-accounts.js'],
    environment: { KONZILO_FOLDER_SECRET: '/accounts-secret' },
    ready: async () => true,
  },
  // The site's own data sources (the core's ADR 0044), which the editors' service hands it to run one at a time in
  // /sources-control. The demo declares none, and the image's /site never changes, so it prepares nothing, reaches
  // nothing and only waits, as in Compose. Compose gives it a container, a network and a process namespace of its
  // own; here it shares the container and the loopback with the other programs. After a run of a source it ends only
  // the processes that run started, each marked by KONZILO_SOURCE_RUN in its environment (the core's
  // src/sources/run.js, its ADR 0087), so the supervisor and the other programs run on, with nothing to set.
  sources: {
    label: 'the data sources',
    command: ['node', '/konzilo/bin/konzilo-sources.js'],
    environment: { KONZILO_FOLDER_WORK: '/sources-work', KONZILO_SOURCE_PRIVATE_HOSTS: '' },
    ready: async () => existsSync(SOURCES_READY),
  },
  // The site's backup (the core's ADR 0099), which Compose runs for every site, in a container of its own with
  // restic and rclone, and which sleeps where the server names no destination. The demo names none, whatever the
  // visitor's environment holds, and keeps nothing once it stops, so the image holds neither restic nor rclone, and
  // the backup runs idle: it says in its log that nothing of the site is backed up, and writes as much where the
  // editors' service reads it, so that the Admin's Publishing page says so too; it takes away each purge the purge
  // hands it in /purges-made, which no destination is to note. It collects nothing, so it never holds the saves,
  // which the web server asks its own host on the loopback, 2081, about as it passes each write on to Forgejo, never
  // reads Forgejo's data, which Compose mounts for it at /forgejo-data and the running image has nowhere but
  // /var/lib/gitea, and never reads KONZILO_FORGEJO_VERSION, which an archive alone names; and it reaches no network,
  // where Compose gives it one of its own with a way out.
  backup: {
    label: 'the backup',
    command: ['node', '/konzilo/bin/konzilo-backup.js'],
    environment: { KONZILO_BACKUP_1: '', KONZILO_BACKUP_2: '', KONZILO_BACKUP_3: '' },
    ready: async () => existsSync(BACKUP_STATE),
  },
  builder: {
    label: 'the builder',
    command: ['node', '/konzilo/bin/konzilo-builder.js'],
    environment: { KONZILO_FOLDER_SECRET: '/builder-secret', KONZILO_FOLDER_WORK: '/builder-work' },
    ready: async () => existsSync(BUILT),
    background: true,
  },
  // The site's own search, through the web server on the site's host, finding something for the search page's
  // example: Typesense's health alone says nothing of the site's index or the web server's route to it.
  search: {
    label: 'search',
    ...searchCheck(`${origin(PORTS.site)}/_konzilo/search?q=battery`),
  },
};

// The order of a start: Forgejo, search, the web server, the visitors' service and the mailbox at once; and, once they
// answer, what reaches Forgejo and search: the editors' service, the preview, the purge and the builder; and then
// the accounts and the data sources, which only the editors' service asks, and the backup, which says how it stands
// to the editors' service. With the second stage, once the web server and Typesense answer, a search through the web
// server is asked too. The site is ready when all but the builder answer, that search among them, and the backup
// once it has said how it stands, so that an Admin's first Publishing page says it; the release the image holds is
// served while the builder's first build after the start runs on. What Compose runs to its end before Forgejo at every
// start, forgejo-init and forgejo-secrets, runs once, as the image is prepared (prepare.mjs): the state a copy starts
// with was made by the release it runs, with its administrator and a key of its own, so there is nothing for either
// to do. Every copy shares that key, as it shares the seed's people, passwords and keys.
export const START = [
  ['forgejo', 'typesense', 'web', 'visitors', 'mailbox'],
  ['editors', 'preview', 'purge', 'builder', 'search'],
  ['accounts', 'sources', 'backup'],
];

// The environment a program is started with.
export const environmentOf = (program, base = process.env) => ({ ...base, ...ENVIRONMENT, ...program.environment });
