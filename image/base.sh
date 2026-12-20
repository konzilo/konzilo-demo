#!/bin/sh
# The Debian base of the image and of its build stage `prepare`, run as root in each, as the core's builder image is
# made: Debian's updates to what the Node image holds; Git, which Forgejo, the seed and the builder use, with the
# core's Git LFS, which the Dockerfile has put in /usr/local/bin from the core's builder image; CA certificates, and
# tini, the image's PID 1. Then apt and dpkg go, their record staying, so that the image holds neither and the
# list of its contents names what is in it, and CPAN, the package manager of the Perl that Git brings, with its
# commands. Then every folder Compose has a volume for, given to `node` (1000:1000), who runs everything, and the
# web server's names for six of them, as Compose mounts them.
set -eu

export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get upgrade -qq -y >/dev/null
apt-get install -qq -y --no-install-recommends git ca-certificates tini >/dev/null
test -x /usr/local/bin/git-lfs || { echo 'base.sh: the core\'s Git LFS is not in /usr/local/bin' >&2; exit 1; }
git lfs install --skip-repo --system >/dev/null
rm -rf /usr/bin/cpan /usr/bin/cpan5.* /usr/bin/instmodsh /usr/share/perl/*/CPAN.pm /usr/share/perl/*/CPAN
apt-get purge -qq -y --allow-remove-essential --auto-remove apt >/dev/null
rm -rf /var/lib/apt /var/cache/apt /var/log/apt
dpkg --purge --force-remove-essential --force-depends dpkg >/dev/null 2>&1

folders="/var/lib/gitea /typesense-data /typesense-secret /state /builder-secret /preview-secret /editors-secret
	/purge-secret /accounts-secret /builder-work /preview-work /purge-work /public /admin-config /control /purge-control
	/accounts-control /sources-work /sources-control /thumbnails /search-route /service-data /not-found /not-found-log /searches
	/searches-log /share-releases /backup-control /backup-work /purges-made /caddy"
# shellcheck disable=SC2086
mkdir -p $folders
# shellcheck disable=SC2086
chown node:node $folders
# The data sources' settings pass through it, which Compose keeps in memory, for `node` alone.
chmod 700 /sources-control
mkdir -p /srv
ln -s /public /srv/site
ln -s /search-route /srv/search
ln -s /admin-config /srv/admin-config
ln -s /not-found-log /srv/not-found
ln -s /searches-log /srv/searches
# The backup's marks, among them its hold of the saves, which the web server's own host on the loopback, 2081, reads.
ln -s /backup-control /srv/backup-control
