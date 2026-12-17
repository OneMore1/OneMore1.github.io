# onemore1.github.io

Homepage of Mo Wang. A static page: no Jekyll, no dependencies. GitHub Pages serves the files as they are (`.nojekyll`).

## Edit

All text lives in `content.json`: bio, news, selected and additional publications, education, experience.

    node build.mjs      # writes index.html

Commit `content.json` and `index.html` together. Any Node 18+ works.

- A news item: add an object at the top of `news`.
- A selected publication: add an object to `selected` and put its figure in `images/` (WebP or PNG, about 1400 px wide). `project` is optional and adds the fMRI Atlas project-page link.
- Links written as plain `<a href="https://...">` in `content.json` open in a new tab automatically.

## Files

    index.html          generated page
    about.html          redirect for the old /about.html address
    content.json        all text and links
    build.mjs           renders index.html from content.json
    assets/site.css     styles (black, with the fMRI Atlas red and blue)
    assets/site.js      hero animation, nav highlight, row reveals, figure zoom
    assets/brain.bin    point data for the hero animation
    assets/fonts/       Google Sans Flex and the mono face, with their licences
    images/             portrait, paper figures, icons
    tools/make-points.py  generator for assets/brain.bin

## Themes

Black by default. The moon/sun button in the top bar switches to the white theme; the choice is kept in the
browser (`localStorage`, key `mw-theme`). Colours are tokens at the top of `assets/site.css`
(`:root` for black, `:root[data-theme="light"]` for white). The hero animation rebuilds its colours when the theme changes.

## Hero animation

One point cloud, four views, linked by arrows from Signals onwards (the arrows light up as the view advances): signals on the cortex, points gathered into feature clusters, regions whose borders
shift from one individual to the next, and the brain volume with a deep focus and two electrode pairs.
The cortex and volume come from the fsaverage5 template. The networks, the four individuals, the focus and the
electrode positions are generated for the animation; they are not measured data or a published atlas.

To regenerate the data (needs numpy, scipy and the fsaverage5 files that ship with nilearn):

    python tools/make-points.py <path to nilearn/datasets/data/fsaverage5> assets/brain.bin

`index.html#view-atlas` (or `signals`, `features`, `stim`) opens the page on one view.
