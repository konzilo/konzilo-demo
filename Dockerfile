# syntax=docker/dockerfile:1
#
# Konzilo Demo in one image: Ampfield Energy's website on Konzilo, with Forgejo, Caddy, Typesense and the local
# mailbox, Mailpit, run by a small supervisor, and started by
#
#   docker run --rm -p 127.0.0.1:8080-8084:8080-8084 ghcr.io/konzilo/konzilo-demo
#
# Build it with `npm run image:build`, never with `docker build` alone: image/build.mjs builds on a builder of its
# own and takes Konzilo from its newest release of the major the site names, as Konzilo's own command does. It passes
# that release's web server and builder images by the digests its signed Compose file names, its Compose files as the
# named context `core`, the folder of its package, for its license texts, as `core-texts`, and its pinned versions;
# this repository's image/ as `image`; and what the image says of itself. The main context is the site, as a commit
# holds it (.dockerignore).
#
# Everything a first start of Konzilo's Compose project does (Forgejo's setup, the seed, the first build with
# its search index, the preview's copy of the site) is done here, once, on the build machine's own
# architecture, in the stage `prepare`; the state it leaves is copied into the image for each target, whose
# own work is only its Debian packages. Everything runs as `node`, 1000:1000.

ARG NODE_RELEASE
ARG NODE_DIGEST
ARG FORGEJO
ARG FORGEJO_DIGEST
ARG CORE_WEB
ARG CORE_BUILDER
ARG TYPESENSE
ARG TYPESENSE_DIGEST
ARG MAILPIT
ARG MAILPIT_DIGEST

# The vendors' programs, by the core's pinned digests: for the target, and for the build machine, which runs
# them in `prepare`. Forgejo comes from data.forgejo.org, which serves the same digest as the core's
# codeberg.org, whose registry refuses pulls when it is under load.
FROM data.forgejo.org/forgejo/forgejo:${FORGEJO}-rootless@sha256:${FORGEJO_DIGEST} AS forgejo
FROM typesense/typesense:${TYPESENSE}@sha256:${TYPESENSE_DIGEST} AS typesense
FROM axllent/mailpit:${MAILPIT}@sha256:${MAILPIT_DIGEST} AS mailpit
FROM --platform=$BUILDPLATFORM data.forgejo.org/forgejo/forgejo:${FORGEJO}-rootless@sha256:${FORGEJO_DIGEST} AS forgejo-here
FROM --platform=$BUILDPLATFORM typesense/typesense:${TYPESENSE}@sha256:${TYPESENSE_DIGEST} AS typesense-here
FROM --platform=$BUILDPLATFORM axllent/mailpit:${MAILPIT}@sha256:${MAILPIT_DIGEST} AS mailpit-here

# The core's own images of the release, by the digests its signed Compose file names: Caddy, its Caddyfile and the
# editor's files from the web server's, at /usr/bin/caddy, /etc/caddy/Caddyfile and /srv/admin; and the core with
# Astro and all their dependencies, and Git LFS, from the builder's, at /konzilo and /usr/local/bin/git-lfs. For the
# target, whose native npm packages the builder's image for it holds, and for the build machine.
FROM ${CORE_WEB} AS core-web
FROM ${CORE_BUILDER} AS core-builder
FROM --platform=$BUILDPLATFORM ${CORE_WEB} AS core-web-here
FROM --platform=$BUILDPLATFORM ${CORE_BUILDER} AS core-builder-here

# Node on the build machine's architecture, for every stage that makes something.
FROM --platform=$BUILDPLATFORM node:${NODE_RELEASE}-bookworm-slim@sha256:${NODE_DIGEST} AS node-here
ENV npm_config_update_notifier=false npm_config_fund=false npm_config_audit=false

# Typesense's program without what only a debugger reads, a hundred megabytes less to download; the notices
# say what was done, with what and when.
FROM node-here AS strip
RUN apt-get update -qq \
	&& apt-get install -qq --no-install-recommends binutils-aarch64-linux-gnu binutils-x86-64-linux-gnu >/dev/null \
	&& rm -rf /var/lib/apt/lists/*
ARG TARGETARCH
COPY --from=typesense /opt/typesense-server /out/typesense-server
RUN case "$TARGETARCH" in arm64) tool=aarch64-linux-gnu-strip ;; amd64) tool=x86_64-linux-gnu-strip ;; *) echo "no strip for $TARGETARCH" >&2; exit 1 ;; esac \
	&& before=$(stat -c %s /out/typesense-server) \
	&& "$tool" --strip-unneeded /out/typesense-server \
	&& printf '{"tool":"%s","version":"%s","option":"--strip-unneeded","date":"%s","bytesBefore":%s,"bytesAfter":%s}\n' \
		"$tool" "$("$tool" --version | head -1)" "$(date -u +%Y-%m-%d)" "$before" "$(stat -c %s /out/typesense-server)" > /out/typesense-strip.json

# The core as the image runs it, at /konzilo: the builder image's, with the release's Compose files, Forgejo's settings
# and its first start's script among them, and the web server's Caddyfile, each where the core's source has it. Where
# the image would need to change the core, the change would go here, in a step of its own that names the fault or the
# ticket it stands for; today there is none.
FROM scratch AS core-here
COPY --from=core-builder-here /konzilo /konzilo
COPY --from=core compose /konzilo/compose
COPY --from=core-web-here /etc/caddy/Caddyfile /konzilo/compose/web/Caddyfile

FROM scratch AS core-target
COPY --from=core-builder /konzilo /konzilo
COPY --from=core compose /konzilo/compose
COPY --from=core-web /etc/caddy/Caddyfile /konzilo/compose/web/Caddyfile

# A Debian base with Git, the core's Git LFS and tini, and no package manager, for the build machine (`prepare`) and
# for the target (the image).
FROM node-here AS base-here
COPY --from=core-builder-here /usr/local/bin/git-lfs /usr/local/bin/git-lfs
COPY --from=image base.sh /tmp/base.sh
RUN sh /tmp/base.sh && rm /tmp/base.sh

FROM node:${NODE_RELEASE}-bookworm-slim@sha256:${NODE_DIGEST} AS base
COPY --from=core-builder /usr/local/bin/git-lfs /usr/local/bin/git-lfs
COPY --from=image base.sh /tmp/base.sh
RUN sh /tmp/base.sh && rm /tmp/base.sh

# What a first start of Compose does, done once, here, on the build machine's own architecture: Forgejo's
# setup, the seed with the demo's three people, with the mailbox taking what Forgejo mails meanwhile, the forms'
# recipients, the sign-in pages' buttons, the builder's first build with the search index, and the preview's copy
# of the site. It needs the network, for the site's own npm packages and for what YouTube says of a video. Its
# passwords are written to a tmpfs, never into a layer; the people's are in image/runtime/people.json and shown on
# the sign-in pages, and the instance's is made at random and kept nowhere.
FROM base-here AS prepare
COPY --from=forgejo-here /app/gitea/gitea /usr/local/bin/forgejo
COPY --from=core-web-here /usr/bin/caddy /usr/local/bin/caddy
COPY --from=typesense-here /opt/typesense-server /usr/local/bin/typesense-server
COPY --from=mailpit-here /mailpit /usr/local/bin/mailpit
COPY --from=core-here /konzilo /konzilo
COPY . /site
# Only what the preparation runs, so that a change to the supervisor does not prepare again. It reads the demo
# content as the seed reads it with the site's own scripts/lib/seed-reading.mjs, from /site.
COPY --from=image runtime/prepare.mjs runtime/programs.mjs runtime/app-ini.mjs runtime/environment-to-ini.mjs runtime/people.json /konzilo-demo/
COPY --from=image runtime/buttons /konzilo-demo/buttons
# The core's init.sh copies Forgejo's templates from where Compose mounts them, and gives a new site its key by
# Forgejo's environment-to-ini, for which the image's own stands; the core's konzilo-forgejo-secrets.js finds Forgejo's
# data where Compose mounts it.
RUN ln -s /konzilo/compose/forgejo/templates /konzilo/templates \
	&& chmod 755 /konzilo-demo/environment-to-ini.mjs && ln -s /konzilo-demo/environment-to-ini.mjs /usr/local/bin/environment-to-ini \
	&& ln -s /var/lib/gitea /forgejo-data \
	&& mkdir /prepared && chown node:node /prepared
USER node
RUN --mount=type=tmpfs,target=/run/secrets node /konzilo-demo/prepare.mjs /prepared/state.tar

# The record the core's prepare-site.sh keeps of what a copy's dependencies were installed from, as the target
# makes it: it holds the Node, the platform and the processor, so that a copy installed for another would be
# installed again at the first start. Made by the core's own installed-from.js, run by the target's Node.
FROM base AS installed-from
COPY --from=core-target /konzilo /konzilo
COPY . /site
RUN cd /site && node /konzilo/compose/builder/installed-from.js . > /installed-from

# The state for the target: as `prepare` left it, with the builder's and the preview's copies of the site's code made
# to say that they were installed on the target (image/assemble.mjs), and the files the two copies share stored once.
FROM node-here AS assemble
COPY --from=image assemble.mjs /tmp/assemble.mjs
COPY --from=installed-from /installed-from /tmp/installed-from
RUN --mount=type=bind,from=prepare,source=/prepared/state.tar,target=/tmp/state.tar \
	mkdir /out && tar -xf /tmp/state.tar -C /out \
	&& node /tmp/assemble.mjs /tmp/installed-from /out/builder-work/site /out/preview-work/site \
	&& hardlink --quiet --ignore-time /out/builder-work/site /out/preview-work/site

# The licence and notice files of each Go module Caddy is built from, at the version its build-info names, read
# from the module's source at the Go module proxy; a stage of its own, so that it is fetched again only when
# Caddy changes. Mailpit's and Git LFS's likewise, by the build information each program holds, with Mailpit's own
# licence and its list of the JavaScript packages its page bundles, from its source at its tag.
FROM node-here AS caddy-modules
COPY --from=core-web-here /usr/bin/caddy /in/caddy
COPY --from=image notices/caddy-modules.mjs /notices/caddy-modules.mjs
RUN node /notices/caddy-modules.mjs /in/caddy /out

FROM node-here AS git-lfs-modules
COPY --from=core-builder-here /usr/local/bin/git-lfs /in/git-lfs
COPY --from=image notices/caddy-modules.mjs notices/git-lfs.mjs /notices/
RUN node /notices/git-lfs.mjs /in/git-lfs /out

FROM node-here AS mailpit-modules
COPY --from=mailpit-here /mailpit /in/mailpit
COPY --from=image notices/caddy-modules.mjs notices/mailpit.mjs /notices/
RUN node /notices/mailpit.mjs /in/mailpit /out

# The notices: what the image owes for every part it holds, gathered from the parts themselves, with each
# license text and the address of each part's source at the version the image holds, into one folder. It
# fetches the build files that name what libvips and Typesense bundle, at their tags.
FROM node-here AS notices
COPY --from=image notices /notices
COPY --from=core-texts . /in/konzilo
COPY --from=core-web-here /srv/admin /in/editor
COPY --from=strip /out/typesense-strip.json /in/typesense-strip.json
COPY --from=forgejo-here /app/gitea/gitea /in/forgejo
COPY --from=core-web-here /usr/bin/caddy /in/caddy
COPY --from=caddy-modules /out /in/caddy-modules
COPY --from=mailpit-modules /out /in/mailpit
COPY --from=git-lfs-modules /out /in/git-lfs
COPY --from=base /var/lib/dpkg/status /in/dpkg-status
COPY --from=base /usr/share/doc /in/doc
COPY --from=base /usr/local/LICENSE /in/node-LICENSE
COPY --from=base /usr/local/lib/node_modules /in/node-lib-node-modules
COPY --from=base /opt /in/opt
COPY --from=core-target /konzilo/node_modules /in/core-node-modules
COPY --from=assemble /out/builder-work/site/node_modules /in/site-node-modules
COPY LICENSE /in/site/LICENSE
COPY design/images/credits.json /in/credits.json
ARG CORE_VERSION
ARG CORE_WEB
ARG CORE_BUILDER
# Forgejo runs as no root, not even to hand over its list of licenses.
RUN mkdir -p /usr/share/doc/konzilo-demo && chown node:node /usr/share/doc/konzilo-demo
USER node
RUN --mount=type=bind,from=typesense-here,source=/opt/typesense-server,target=/in/typesense-server \
	CORE_VERSION="$CORE_VERSION" CORE_WEB="$CORE_WEB" CORE_BUILDER="$CORE_BUILDER" node /notices/gather.mjs /in /usr/share/doc/konzilo-demo

# What the image says of itself, which the supervisor prints and the labels repeat, made last, so that a new
# date changes no layer before it.
FROM node-here AS release
ARG IMAGE_VERSION
ARG IMAGE_CREATED
ARG IMAGE_REVISION
ARG CORE_VERSION
ARG CORE_WEB
ARG CORE_BUILDER
RUN mkdir /out && node -e "const [version, created, revision, core, web, builder] = process.argv.slice(1); if (!version || !created || !web || !builder) throw new Error('image/build.mjs passes the version, the date and the images of the core'); require('node:fs').writeFileSync('/out/release.json', JSON.stringify({ version, created, revision, core, coreImages: { web, builder } }, null, 2) + '\n');" \
	"$IMAGE_VERSION" "$IMAGE_CREATED" "$IMAGE_REVISION" "$CORE_VERSION" "$CORE_WEB" "$CORE_BUILDER"

FROM base
COPY --from=forgejo /app/gitea/gitea /usr/local/bin/forgejo
COPY --from=core-web /usr/bin/caddy /usr/local/bin/caddy
COPY --from=strip /out/typesense-server /usr/local/bin/typesense-server
COPY --from=mailpit /mailpit /usr/local/bin/mailpit
COPY --from=core-target /konzilo /konzilo
COPY --from=core-web /srv/admin /srv/admin
COPY --exclude=demo-content . /site
COPY --from=image runtime /konzilo-demo
COPY --from=image notices/walk.mjs notices/check.mjs notices/caddy-modules.mjs notices/mailpit.mjs notices/git-lfs.mjs /konzilo-demo/notices/
COPY --from=assemble /out/ /
COPY --from=notices /usr/share/doc/konzilo-demo /usr/share/doc/konzilo-demo
COPY --from=release /out/release.json /konzilo-demo/release.json
USER node
WORKDIR /
EXPOSE 8080 8081 8082 8083 8084
STOPSIGNAL SIGTERM
ENTRYPOINT ["tini", "--", "node", "/konzilo-demo/supervisor.mjs"]
ARG IMAGE_VERSION
ARG IMAGE_CREATED
ARG IMAGE_REVISION
LABEL org.opencontainers.image.title="Konzilo Demo" \
	org.opencontainers.image.description="A demonstration website on Konzilo, for the fictional Ampfield Energy, with its editor, live preview, Forgejo and mailbox, in one image." \
	org.opencontainers.image.source="https://github.com/konzilo/konzilo-demo" \
	org.opencontainers.image.url="https://github.com/konzilo/konzilo-demo" \
	org.opencontainers.image.vendor="Kntnt Sweden AB" \
	org.opencontainers.image.licenses="AGPL-3.0-or-later" \
	org.opencontainers.image.version="${IMAGE_VERSION}" \
	org.opencontainers.image.created="${IMAGE_CREATED}" \
	org.opencontainers.image.revision="${IMAGE_REVISION}"
