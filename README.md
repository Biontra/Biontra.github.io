# Biontra.github.io

My personal portfolio: who I am, what I've built, and how to reach me.

**Live:** https://biontra.github.io

## Tech

Plain HTML, CSS and JavaScript modules. No framework, build step or paid API. Hosted on GitHub Pages. The home page draws its film with a small WebGL2 renderer written for it; every other page takes its colours and type from the same look.

## Run locally

```bash
git clone https://github.com/Biontra/Biontra.github.io.git
cd Biontra.github.io
python3 -m http.server 8000
```

Then open http://localhost:8000.

## The home page

Akgöz means "white eye". Ten white strips form an eye, and its pupil is a black ball. While you scroll, the strips keep their length and only bend: rings to pass through, bars to test, then one sign for each project. The signs land beside the project names. Opening a project closes its strip into a small eye and the pupil opens onto the project.

| File | Job |
| --- | --- |
| `film/ribbon.js` | The maths of a strip: eye, ring, bar and the ten signs |
| `film/gl.js` | Drawing: strips, ball, shadows, background |
| `film/film.js` | The timeline: what every strip does at each scroll position |
| `film/main.js` | Captions, the project view, addresses, language, the still version |
| `film/demos.js` | The labelled Mixen and Kilit simulations |

- **Projects** is in the header from the first frame, so nobody has to wait for the film.
- With the system's reduced motion setting on, or without WebGL2, the page shows still drawings made by the same maths.
- `?lang=tr` or `?lang=en` selects a language; the choice is saved in the browser.
- `?project=kilit&lang=tr#projects` opens a project. Slugs: `exam-plan`, `tutar-studio`, `kilit`, `character-bench`, `model-tests`, `mixen`, `uni`, `rough-cut`, `trading-bot`, `stream-deck`. Back and forward work.
- The simulations are local. They do not call AI services, block real input or send text anywhere.

## Report pages

`character-bench.html`, `model-tests.html` and `fine-tune.html` share `report.css`. The charts are plain HTML drawn from the numbers written next to them; a test compares them with the table.

`tutar-browser.html` uses `report.css` too, plus `assets/tutar-browser/chat.css`. The small eye in the chat follows the state of the page in CSS only, so `chat.js` does not know about it. `404.html` carries its own few styles and uses addresses that start with `/`, because it is shown for any missing address.

## Editing content

English text lives in `index.html`, Turkish in `i18n.js`; `data-i18n` ties them together. After changing an English text, change its key too.

A project is an `article.work` with a `data-project` slug. It also needs a sign with the same slug in `SIGNS` (`film/ribbon.js`). The film is composed for ten strips, so an eleventh project means setting `COUNT` and `LENGTHS` there and the layout of the signs in `film/film.js`.

## Validation

```bash
node --test 'tests/*.test.mjs'
```

The tests check that strips never stretch, that every project has a sign and kept its links, that every text has a Turkish version, and that local files exist.

## License

MIT
