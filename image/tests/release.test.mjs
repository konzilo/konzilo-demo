// The image's release, as the core releases its own images: the scan's verdict on each platform's list of
// contents, with what image/accepted-vulnerabilities.json lets through, and the order of its steps, in which
// nothing reaches the registry before the scan passes and nothing there bears a tag before it is signed.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

import { contentsOf, IMAGE, release, run, verdict } from '../release.mjs';

const DIGEST = (letter) => `sha256:${letter.repeat(64)}`;

// What grype says of a list of contents, as it writes its findings.
const finding = (id, severity, name, version, state = 'fixed', fixed = ['9.9.9']) => ({ vulnerability: { id, severity, fix: { state, versions: fixed } }, artifact: { name, version, type: 'npm', locations: [] } });
const TODAY = '2026-12-20';

describe('the scan\'s verdict', () => {
  test('stops the release on a known vulnerability rated critical or high for which a fix is available', () => {
    const said = verdict({
      scans: [{ image: IMAGE, platform: 'linux/amd64', matches: [
        finding('GHSA-1', 'Critical', 'minimist', '1.2.5'),
        finding('GO-2', 'High', 'stdlib', 'go1.19.8'),
        finding('CVE-3', 'Medium', 'libexpat1', '2.5.0'),
        finding('CVE-4', 'High', 'libcurl3-gnutls', '7.88.1', 'wont-fix', []),
        finding('CVE-5', 'Critical', 'libc6', '2.36', 'not-fixed', []),
      ] }],
      accepted: [],
      today: TODAY,
    });
    assert.equal(said.passed, false);
    assert.deepEqual(said.stops.map(({ id }) => id), ['GHSA-1', 'GO-2']);
    assert.match(said.text, /konzilo-demo, linux\/amd64: minimist 1\.2\.5, GHSA-1, Critical, fixed in 9\.9\.9/);
  });

  test('lets through one accepted, until the day given, and stops on it after', () => {
    const scans = [{ image: IMAGE, platform: 'linux/arm64', matches: [finding('GHSA-1', 'High', 'tar', '7.5.22'), finding('GHSA-2', 'High', 'tar', '7.5.22')] }];
    const accepted = [{ image: IMAGE, package: 'tar', version: '7.5.22', vulnerabilities: ['GHSA-1', 'GHSA-2'], until: '2027-01-28', why: 'npm holds tar 7, and the fix is in tar 8.' }];
    assert.equal(verdict({ scans, accepted, today: TODAY }).passed, true);
    assert.deepEqual(verdict({ scans, accepted, today: '2027-01-28' }).stops, []);
    const later = verdict({ scans, accepted, today: '2027-01-29' });
    assert.deepEqual(later.stops.map(({ id }) => id), ['GHSA-1', 'GHSA-2']);
    assert.match(later.text, /accepted until 2027-01-28, which has passed/);
    // Another vulnerability of the same package, the same package at another version, or another image's, is no
    // part of what was accepted.
    assert.deepEqual(verdict({ scans: [{ ...scans[0], matches: [...scans[0].matches, finding('GHSA-3', 'Critical', 'tar', '7.5.22')] }], accepted, today: TODAY }).stops.map(({ id }) => id), ['GHSA-3']);
    assert.deepEqual(verdict({ scans: [{ ...scans[0], matches: [finding('GHSA-1', 'High', 'tar', '7.5.24')] }], accepted, today: TODAY }).stops.map(({ id }) => id), ['GHSA-1']);
    assert.equal(verdict({ scans: [{ ...scans[0], image: 'konzilo-builder' }], accepted, today: TODAY }).stops.length, 2);
  });

  test('stops the release on an acceptance that meets no finding, and says what to remove', () => {
    const said = verdict({ scans: [{ image: IMAGE, platform: 'linux/amd64', matches: [] }], accepted: [{ image: IMAGE, package: 'tar', version: '7.5.22', vulnerabilities: ['GHSA-1'], until: '2027-01-01', why: 'waits' }], today: TODAY });
    assert.equal(said.passed, false);
    assert.deepEqual(said.stops, []);
    assert.match(said.text, /image\/accepted-vulnerabilities\.json meets nothing any more; remove it:\n- konzilo-demo: tar 7\.5\.22, GHSA-1/);
  });

  test('stops the release on a list that names the image\'s distribution and none of its packages, whose records are gone', () => {
    const said = verdict({
      scans: [
        { image: IMAGE, platform: 'linux/amd64', matches: [], distribution: 'Debian GNU/Linux 12 (bookworm)', osPackages: 0 },
        { image: IMAGE, platform: 'linux/arm64', matches: [], distribution: 'Debian GNU/Linux 12 (bookworm)', osPackages: 112 },
      ],
      accepted: [],
      today: TODAY,
    });
    assert.equal(said.passed, false);
    assert.deepEqual(said.blind, [{ image: IMAGE, platform: 'linux/amd64', distribution: 'Debian GNU/Linux 12 (bookworm)' }]);
  });

  test('stops the release on an acceptance whose day is more than six weeks after the release\'s', () => {
    const scans = [{ image: IMAGE, platform: 'linux/arm64', matches: [finding('GHSA-1', 'High', 'tar', '7.5.22')] }];
    const until = (day) => [{ image: IMAGE, package: 'tar', version: '7.5.22', vulnerabilities: ['GHSA-1'], until: day, why: 'npm holds tar 7, and the fix is in tar 8.' }];
    assert.equal(verdict({ scans, accepted: until('2027-01-31'), today: TODAY }).passed, true);
    const further = verdict({ scans, accepted: until('2027-02-01'), today: TODAY });
    assert.equal(further.passed, false);
    assert.match(further.text, /more than six weeks after the release's day, 2026-12-20; give it 2027-01-31 at the latest:\n- konzilo-demo: tar 7\.5\.22, GHSA-1, until 2027-02-01/);
  });

  test('says, for what stops it, the entry that would let each package through, for a reason and a day', () => {
    const said = verdict({ scans: [{ image: IMAGE, platform: 'linux/amd64', matches: [finding('CVE-2', 'High', 'zlib', '1.3'), finding('CVE-1', 'Critical', 'zlib', '1.3')] }, { image: IMAGE, platform: 'linux/arm64', matches: [finding('CVE-1', 'Critical', 'zlib', '1.3')] }], accepted: [], today: TODAY });
    assert.deepEqual(JSON.parse(said.text.slice(said.text.indexOf('['))), [{ image: IMAGE, package: 'zlib', version: '1.3', vulnerabilities: ['CVE-1', 'CVE-2'], until: 'YYYY-MM-DD', why: '' }]);
  });

  test('reads from a list of contents the distribution it names and how many of its packages are a distribution\'s', () => {
    const purl = (locator) => ({ externalRefs: [{ referenceCategory: 'PACKAGE-MANAGER', referenceType: 'purl', referenceLocator: locator }] });
    const spdx = { packages: [purl('pkg:deb/debian/libc6@2.36-9?arch=arm64&distro=debian-12'), purl('pkg:deb/debian/git@2.39.5?arch=arm64&distro=debian-12'), purl('pkg:golang/stdlib@1.27.5'), purl('pkg:npm/tar@7.5.22'), { externalRefs: [] }] };
    assert.deepEqual(contentsOf({ spdx, syft: { distro: { prettyName: 'Debian GNU/Linux 12 (bookworm)' } } }), { distribution: 'Debian GNU/Linux 12 (bookworm)', osPackages: 2 });
    assert.deepEqual(contentsOf({ spdx: { packages: [] }, syft: {} }), { distribution: null, osPackages: 0 });
  });

  test('holds what is let through to its shape, each for this image, with a reason and a day', () => {
    const accepted = JSON.parse(readFileSync(new URL('../accepted-vulnerabilities.json', import.meta.url), 'utf8'));
    assert.ok(Array.isArray(accepted));
    for (const entry of accepted) {
      assert.deepEqual(Object.keys(entry), ['image', 'package', 'version', 'vulnerabilities', 'until', 'why']);
      assert.equal(entry.image, IMAGE);
      assert.match(entry.until, /^\d{4}-\d{2}-\d{2}$/);
      assert.ok(entry.vulnerabilities.length > 0, `${entry.package}: what is accepted`);
      assert.ok(entry.why.length > 20, `${entry.package}: a reason`);
    }
  });

  test('names the tool, what it did and how it ended where a step fails', () => {
    assert.throws(() => run('sh', ['-c', 'exit 3'], { what: 'syft, listing konzilo-demo for linux/arm64' }), { message: 'syft, listing konzilo-demo for linux/arm64: exit status 3' });
    assert.throws(() => run('sh', ['-c', 'kill -TERM $$'], { what: 'grype, scanning konzilo-demo for linux/amd64' }), { message: 'grype, scanning konzilo-demo for linux/amd64: stopped by SIGTERM' });
  });
});

// The release's steps, each a stand-in that says when it runs: nothing reaches the registry the release publishes
// to before the scan passes, nothing there is tagged before it is signed, and the release's own registry, the
// stage, goes whatever happened.
describe('the release\'s steps', () => {
  const stepsOf = ({ passed = true, signs = true } = {}) => {
    const ran = [];
    const built = { digest: DIGEST('a'), platforms: { 'linux/amd64': DIGEST('1'), 'linux/arm64': DIGEST('2') } };
    const steps = {
      stage: async () => {
        ran.push('stage');
        return { registry: '127.0.0.1:5999/konzilo', network: 'container:stage', remove: () => ran.push('stage gone') };
      },
      build: () => ran.push('build') && built,
      list: () => ran.push('list'),
      scan: () => ran.push('scan') && { passed, text: passed ? '' : 'A known vulnerability … stops the release:' },
      publish: ({ registry }) => ran.push(`publish to ${registry}`) && { reference: `${registry}/${IMAGE}@${built.digest}`, platforms: built.platforms },
      sign: () => {
        if (!signs) throw new Error('cosign, signing konzilo-demo: exit status 1');
        ran.push('sign');
      },
      tag: ({ tags }) => ran.push(`tag ${tags.join(' and ')}`),
    };
    return { ran, steps };
  };
  const given = { registry: 'ghcr.io/konzilo', version: '1.2.3', key: '/k/cosign.key', say: () => {} };

  test('lists and scans in its own registry, then copies to the registry by digest, signs, and tags the version and latest', async () => {
    const { ran, steps } = stepsOf();
    const done = await release(given, steps);
    assert.deepEqual(ran, ['stage', 'build', 'list', 'scan', 'publish to ghcr.io/konzilo', 'sign', 'tag 1.2.3 and latest', 'stage gone']);
    assert.equal(done.reference, `ghcr.io/konzilo/${IMAGE}@${DIGEST('a')}`);
  });

  test('publishes, signs and tags nothing where the scan stops it', async () => {
    const { ran, steps } = stepsOf({ passed: false });
    await assert.rejects(release(given, steps), /the scan stops the release:\nA known vulnerability/);
    assert.deepEqual(ran, ['stage', 'build', 'list', 'scan', 'stage gone']);
  });

  test('tags nothing where signing fails', async () => {
    const { ran, steps } = stepsOf({ signs: false });
    await assert.rejects(release(given, steps), /cosign, signing konzilo-demo/);
    assert.deepEqual(ran, ['stage', 'build', 'list', 'scan', 'publish to ghcr.io/konzilo', 'stage gone']);
  });
});
