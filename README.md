# Konzilo Demo

A demonstration website built on [Konzilo](https://github.com/konzilo/konzilo), for the fictional company Ampfield Energy. It shows what a Konzilo site looks like to its visitors and to its editors, and lets anyone explore the editor on their own computer.

The site is in two languages, British English and Swedish, at `/en/` and `/sv/`, each page with its translation, so the editor shows each post's languages side by side.

Ampfield Energy does not exist. Its people, customers, figures and addresses are invented.

Konzilo is a core for websites whose editors write Markdown, in an editor in the browser, and whose visitors get a static site built by Astro. The demo runs all of it on your own computer, with one command: the public site, the editor, a live preview of what is saved but not yet published, and Forgejo, where the site's content is kept and where its people sign in. Sign in, change something, save it, and see it on the public site within a minute.

## Run it

With a container engine running (see [What it needs](#what-it-needs)), paste this into a terminal:

```
docker run --rm -p 127.0.0.1:8080-8084:8080-8084 ghcr.io/konzilo/konzilo-demo
```

With Podman or nerdctl, the first word is `podman` or `nerdctl`; the rest is the same. The first time, the image is downloaded, about 580 MB. A few seconds after it starts, it prints these five addresses:

| Address | What is there |
|---|---|
| http://localhost:8080 | Ampfield Energy's website, as its visitors see it |
| http://localhost:8081 | The editor, where the site's people write, schedule and publish |
| http://localhost:8083 | The live preview: the site with everything that is saved, published or not |
| http://localhost:8082 | Forgejo, where you sign in; the editor and the live preview take you there |
| http://localhost:8084 | The mailbox, where every mail the demo sends lands |

The site has three people, one in each of Konzilo's roles: Ada Lindholm, the Admin, who may also change the site's settings, menus and legal pages; Edvin Hale, the Editor; and Rosa Quinlan, the Reviewer, who reads the live preview and changes nothing. To sign in, open the editor and choose to sign in with Forgejo. Forgejo's sign-in page shows each person's user name and password, with a button for each that fills in the form, and the next page has a button that fills in the person's code from their authenticator. You send each form yourself. The Reviewer signs in at the live preview, since the editor is not for Reviewers. The live preview shows a draft article that the website leaves out, and, at a later moment chosen in its toolbar, the article scheduled for then. Two published pages have a coming version, the page's next state saved beside it while visitors read the page as it is: *Careers*, which is being rewritten, as a draft, and *Ampfield Pilot*, whose new prices are scheduled for 52 weeks after the image was built. Each page's form lists its coming version, the editor's *Publishing* page lists both, and the live preview shows each page with it.

The demo sends no mail out of your computer. Every mail it sends lands in its mailbox, Mailpit, whose page shows each one: a form sent on the website, such as *Contact us*, mailed to the form's recipient, an invented address at `example.com`; a personal share link; and Forgejo's mail, such as the link to choose a password that a colleague the Admin adds on the editor's *Users* page gets. The editor's *Mail* page starts with the site's mail going there, and both it and the *Users* page link to the mailbox. Like everything else, the mail is gone when the demo stops.

Press Ctrl+C in the terminal to stop it. Nothing is kept: whatever you changed is gone when it stops, and the next start begins where the image began. So the editor's *Publishing* page tells the Admin, truthfully, that the site has no backup destination and that nothing of it is backed up.

The command downloads the image only the first time, and after that starts the copy you have. Its first line says the version and the day the image was built. To get the newest, run `docker pull ghcr.io/konzilo/konzilo-demo` first.

## What it needs

- **A container engine** that runs Linux containers, running. The demo was tried with Docker Desktop on a Mac with Apple silicon, for both architectures, the one for Intel and AMD processors emulated, and with rootless Podman and with nerdctl, each run inside a Linux container on that Mac. It was not tried on Windows, nor with Docker Engine on Linux, OrbStack, Colima or Rancher Desktop.
- **Memory:** about 1.7 GB once it has started, about 3.5 GB while the live preview is open and a save is being built, and somewhat more while share links to a draft are made and opened. Give the engine more than 4 GB, such as 6 GB: in a container held to 4 GB the demo did all of that without swapping, but the engine's own system takes part of what the engine is given. Held to 2 GB, it did all of it too, but slowly, and only by moving close to 1 GB into the engine's swap.
- **An architecture** it is built for: `linux/arm64`, such as Apple silicon, or `linux/amd64`, such as Intel and AMD processors. The engine fetches the one that fits.
- **The ports 8080 to 8084** on your own computer. The command publishes them on `127.0.0.1` alone, so that nothing else on your network reaches the demo, whose passwords everyone knows.

## When the ports are taken

The demo needs the ports 8080 to 8084 on your computer, with the same numbers inside the container, since the sign-in, the editor and the mailbox name them. If another program, or another copy of the demo, uses one of them, the command stops at once with a message such as `port is already allocated` or `address already in use`. Find what holds the port, and stop it:

- **macOS and Linux:** `lsof -nP -iTCP:8080-8084 -sTCP:LISTEN` names the program. If it names Docker (`com.docker` on a Mac), a container holds the port.
- **Windows, in PowerShell:** `Get-NetTCPConnection -LocalPort 8080,8081,8082,8083,8084 -State Listen` gives the program's process ID, and `Get-Process -Id <the ID>` its name.
- **A container:** `docker ps --filter publish=8080` names it, and `docker stop <name>` stops it. A copy of the demo stops with Ctrl+C in its own terminal.

On Windows, the system may reserve a range of ports that holds them. `netsh int ipv4 show excludedportrange protocol=tcp` lists the ranges; stopping and starting the service that reserves them, with `net stop winnat` and `net start winnat` in a terminal run as administrator, usually frees them.

## What the image holds

The image holds the site and its demo content, [Konzilo](https://github.com/konzilo/konzilo) and its editor, Forgejo, Caddy, Typesense and Mailpit, on Node.js and Debian, each under its own licence. In the image, `/usr/share/doc/konzilo-demo/NOTICES.md` names every part, its version, its licence and where its maker publishes its source at that version, with the licence texts beside it; Typesense's program is stripped of its debugging symbols, as the notices say. To read them:

```
docker run --rm --entrypoint cat ghcr.io/konzilo/konzilo-demo /usr/share/doc/konzilo-demo/NOTICES.md
```

Each release of the image is scanned for known vulnerabilities before it is published, and signed by the Konzilo maintainers' key, the one Konzilo's own images are signed by, with a list of what the image for each platform holds, attested by the same key. To check the signature with [cosign](https://github.com/sigstore/cosign) and Konzilo's public key, telling cosign not to look for it in a transparency log, since the signatures are kept beside the image alone:

```
curl -fsSLO https://raw.githubusercontent.com/konzilo/konzilo/main/compose/image-signing-key.pub
cosign verify --key image-signing-key.pub --insecure-ignore-tlog=true ghcr.io/konzilo/konzilo-demo
```

Konzilo's [`compose/README.md`](https://github.com/konzilo/konzilo/blob/main/compose/README.md) says how to read each platform's list of contents the same way, with `cosign verify-attestation`.

The image is built from this repository, by `npm run image:build`, from the [`Dockerfile`](Dockerfile) and [`image/`](image/), and released by `npm run image:release`. [`docs/brief.md`](docs/brief.md) says what the project is for.

## License

Copyright (C) 2026 Kntnt Sweden AB

Konzilo Demo is free software: you can redistribute it and/or modify it under the terms of the GNU Affero General Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version.

Konzilo Demo is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU Affero General Public License for more details.

[`LICENSE`](LICENSE) holds the license's text. Its identifier is `AGPL-3.0-or-later`, the same as Konzilo's.

The photographs, typefaces and icons are the work of others and keep their own licences. [`design/images/credits.json`](design/images/credits.json) names each picture's source and licence, and the typefaces' licences are beside them in [`design/fonts/`](design/fonts/).
