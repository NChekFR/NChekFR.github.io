# NChekFR.github.io

Personal website of **Nikita Chekhovskoy**, a Computer Science and Mathematics student at the University of Toronto. It collects my projects, experience, resume, and handwritten lecture notes in one place.

**Live site: [nchekfr.github.io](https://NChekFR.github.io/)**

I'm looking for software engineering internships and math or theoretical CS research opportunities for Summer 2027.

## What's on the site

- **Hero:** a live WebGL figure that morphs between mathematical surfaces (torus, trefoil knot, Klein bottle, Möbius band, Re(z³), Riemann sphere), each with a small caption of its invariants. Drag to rotate, click to change shape.
- **About:** education (with awards and cGPA), full coursework with course codes (current courses marked *now*), and skills.
- **Projects:** a bento grid of hackathon and team projects (SecondChance, RateMyResume, Blocked In, Networked Battleship, Online Casino Prototype, Notes Studio), each with a hand-drawn SVG illustration and links to code, demos, or slides.
- **Experience:** a timeline that draws itself as you scroll.
- **Notes library:** my handwritten lecture notes in group theory, complex analysis, analysis II, and topology, shown as 3D books on a shelf. Every lecture links straight to its page in the PDF, and a search box searches all of them at once.
- **Outside the classroom** (`outside.html`): crochet, guitar, teaching, and the gym, plus a "Made by hand" section (a tapestry-crochet pūkeko and a hand-painted album-tribute pot), with its own WebGL figure: a ball of yarn, my Jackson Rhoads (traced from a JS32 plan drawing: 24 frets at true equal-temperament spacing, shark-fin inlays, and strings that vibrate), an open book, and a dumbbell.
- **Quick search:** press `Ctrl K` (or `⌘ K`) anywhere to jump to a section, link, PDF, or lecture.

## How it's built

A static site with no build step and no framework.

- **`index.html` / `outside.html`:** content.
- **`style.css`:** the whole design. A four-colour palette at the top re-themes the site (light by default, dark via the header toggle, remembered per visitor). Fonts are Fraunces (headings; accent words are set apart by colour, not italics), Inter (body), and JetBrains Mono, from Google Fonts. Headings use balanced line-wrapping so no word is left on its own line.
- **`script.js`:** theme switching (with a circular view transition), the nav highlight, scroll reveals and counters, tilting cards, the notes shelf and search, copy-to-clipboard, and the command palette.
- **`surface.js`:** a small hand-written WebGL renderer. Each point has a fixed (u, v); the vertex shader maps it onto a parametric surface, so morphing between shapes is just mixing two evaluations. Objects that aren't neat formulas (the guitar, book, and dumbbell) are generated as point clouds in JavaScript and uploaded as extra attributes. The shapes and captions for each page are listed in the `data-surface` attribute on the hero figure.
- **KaTeX** (CDN) typesets the math in lecture titles.
- **Accessible and responsive:** works on phones, keyboard-navigable (the shelf is a proper tab list), visible focus styles, `prefers-reduced-motion` turns off all animation (the figure renders as a still), there's a no-WebGL fallback, and the print stylesheet shows every lecture.
- **Hosted on GitHub Pages**, served from `main`.

## Repository layout

```
.
├── index.html        # main page
├── outside.html      # hobbies and interests outside class
├── style.css         # design system and layout
├── script.js         # interactions
├── surface.js        # WebGL surface renderer for the hero figures
├── files/
│   ├── resume.pdf
│   ├── slides.pdf    # slides for the casino project
│   └── notes/        # lecture-note PDFs
├── images/           # social preview, favicon variants, and optional photos
├── .nojekyll         # tells GitHub Pages to serve files as they are
└── README.md
```

## Run it locally

You need Python 3 (any recent version). From the repository folder:

```
python -m http.server 8000
```

On Windows, use `py -m http.server 8000` if `python` isn't recognized. Then open `http://127.0.0.1:8000` in a browser. Press `Ctrl+C` in the terminal to stop the server.

## Deploy

Pushing to `main` publishes the site. In the repository's **Settings → Pages**, the source is set to **Deploy from a branch**, using `main` and the `/ (root)` folder.

## Adding photos

The HTML contains commented image tags, so empty photo slots don't show up:

- **Portrait:** in the About section of `index.html`, uncomment the `portrait` image (save it as `images/profile.jpg`). It appears at the top of the education card.
- **Project screenshot:** inside the Notes Studio card there's a commented `card-photo` tag that replaces the illustration. The same tag works inside any project's `project-art` box.
- **Hobby gallery:** near the bottom of `outside.html`. The whole gallery section stays hidden until at least one photo is uncommented (for example `images/hobbies/crochet.jpg`).

Use descriptive alt text, and keep only photos you are comfortable publishing.

## Maintaining the notes

The notes are handwritten in OneNote and published as PDFs, with a bookmark outline in each file and a matching lecture index on the site. The workflow is:

1. Export each course's section from OneNote to PDF.
2. Shrink the PDF with [Ghostscript](https://ghostscript.com/), which flattens each page to a moderate-resolution image:
   `gs -sDEVICE=pdfimage24 -r<dpi> -dNOPAUSE -dBATCH "-sOutputFile=small.pdf" "big.pdf"`
3. Add the chapter bookmarks with a small `pdfmark` file, one line per lecture:
   `[ /Title (Day 1: Topic) /Page 1 /View [/Fit] /OUT pdfmark`
   and run `gs -sDEVICE=pdfwrite -dNOPAUSE -dBATCH "-sOutputFile=notes.pdf" "small.pdf" "bookmarks.txt"`.
4. Put the PDF in `files/notes/` and update that course's `<ul class="lecture-list">` in `index.html`, one `<li><a href="files/notes/X.pdf#page=N">Day N: Title</a> (p. N)</li>` per lecture (the format Notes Studio generates). The lecture counts, the shelf, search, and the hero stat all update from these lists automatically.

Whenever I re-export a course, the page numbers can shift, so the bookmarks and the lecture index need to be regenerated together.

## About the notes

- The notes are **my own personal lecture notes**, written for studying. They are not official course materials and aren't endorsed by any instructor or by the University of Toronto.
- They are based on lectures and the standard references for each course, and **they may contain mistakes**.
- If you're an instructor or author and would like something changed or taken down, please get in touch through the contact links on the site.

## Contact

The easiest way to reach me is through the [Contact section of the site](https://NChekFR.github.io/#contact), or on [LinkedIn](https://www.linkedin.com/in/nikita-chekhovskoy) and [GitHub](https://github.com/NChekFR).