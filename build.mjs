// Renders index.html from content.json. No dependencies: `node build.mjs`.
// Edit content.json (news, publications, education, experience), run this, commit index.html with it.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = dirname(fileURLToPath(import.meta.url));
const c = JSON.parse(readFileSync(join(root, 'content.json'), 'utf8'));
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const plain = s => String(s).replace(/<[^>]+>/g, '').replace(/&dagger;/g, '').replace(/\*/g, '').replace(/&amp;/g, '&');
// Links in content.json are written without target; every http link opens in a new tab.
const out = html => html.replace(/<a href="(https?:[^"]+)"/g, '<a href="$1" target="_blank" rel="noopener"');
const ext = (url, label, cls = '') => `<a${cls ? ` class="${cls}"` : ''} href="${esc(url)}" target="_blank" rel="noopener">${label}</a>`;
const arrow = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4.5 11.5l7-7M6 4.5h5.5V10" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const p = c.person, updated = new Date().toISOString().slice(0, 10);

const nav = [['about-me', 'About'], ['news', 'News'], ['publications', 'Publications'], ['education', 'Education'], ['experience', 'Experience']];

const publication = (m, i) => `
    <article class="pub reveal">
     <button class="pub-plate" type="button" data-zoom="${esc(m.image)}" aria-label="Enlarge the ${esc(m.name)} figure">
      <img src="${esc(m.image)}" width="${m.width}" height="${m.height}" alt="${esc(m.alt)}"${i > 0 ? ' loading="lazy"' : ''} decoding="async">
     </button>
     <div class="pub-body">
      <p class="pub-meta"><span class="venue">${esc(m.venue)}</span>${m.honour ? `<span class="honour">${esc(m.honour)}</span>` : ''}</p>
      <h3><a href="${esc(m.url)}" target="_blank" rel="noopener" title="${esc(m.title)}">${esc(m.name)}</a></h3>
      <p class="pub-title">${esc(m.subtitle)}</p>
      <p class="authors">${m.authors}</p>
      <p class="summary">${esc(m.summary)}</p>
      <p class="links">${m.links.map(l => ext(l.url, esc(l.label))).join('')}${m.project ? ext(m.project, `Project page ${arrow}`, 'project') : ''}</p>
     </div>
    </article>`;

const timeline = rows => `<ol class="timeline">${rows.map(r => `
      <li><span class="when">${esc(r.years.replace(' - ', '–'))}</span><div><strong>${esc(r.role)}</strong><span>${esc(r.place)}</span></div></li>`).join('')}
     </ol>`;

const jsonld = {
  '@context': 'https://schema.org', '@type': 'Person', name: p.name, alternateName: p.alternateNames, url: c.site.url, email: `mailto:${p.email}`,
  jobTitle: p.role, affiliation: { '@type': 'CollegeOrUniversity', name: p.affiliation },
  sameAs: [`https://github.com/${p.github}`], description: plain(c.about[0]), image: new URL('images/portrait.webp', c.site.url).href
};

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(c.site.title)}</title>
<meta name="description" content="${esc(c.site.description)}">
<meta name="author" content="${esc(p.name)}">
<meta name="theme-color" content="#ffffff">
<meta name="color-scheme" content="dark light">
<link rel="canonical" href="${esc(c.site.url)}">
<meta property="og:type" content="profile">
<meta property="og:locale" content="en">
<meta property="og:site_name" content="${esc(c.site.title.replace(' - Homepage', ''))}">
<meta property="og:title" content="${esc(c.site.title.replace(' - Homepage', ''))}">
<meta property="og:description" content="${esc(c.site.description)}">
<meta property="og:url" content="${esc(c.site.url)}">
<link rel="icon" type="image/png" sizes="96x96" href="images/atlas-color.png">
<link rel="apple-touch-icon" sizes="180x180" href="images/icon.png">
<link rel="manifest" href="images/site.webmanifest">
<link rel="preload" href="assets/fonts/google-sans-flex-500.woff" as="font" type="font/woff" crossorigin>
<script>(()=>{let t;try{t=localStorage.getItem('mw-theme')}catch{}document.documentElement.dataset.theme=t==='dark'?'dark':'light'})()</script>
<link rel="stylesheet" href="assets/site.css">
<script type="application/ld+json">${JSON.stringify(jsonld)}</script>
</head>
<body>
<a class="skip" href="#about-me">Skip to content</a>
<header class="bar">
 <div class="wrap bar-in">
  <a class="brand" href="#top">${esc(p.name)}</a>
  <nav class="nav" aria-label="Sections">
   ${nav.map(([id, label]) => `<a href="#${id}" data-nav="${id}">${label}</a>`).join('\n   ')}
  </nav>
  <button class="mode" type="button" data-mode aria-label="Switch to the white theme"><svg class="moon" viewBox="0 0 16 16" aria-hidden="true"><path d="M13.2 9.6A5.6 5.6 0 0 1 6.4 2.8a5.6 5.6 0 1 0 6.8 6.8z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg><svg class="sun" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="3" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M8 1.2v1.6M8 13.2v1.6M1.2 8h1.6M13.2 8h1.6M3.2 3.2l1.1 1.1M11.7 11.7l1.1 1.1M3.2 12.8l1.1-1.1M11.7 4.3l1.1-1.1" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg></button>
  ${ext('https://www.fmriatlas.com/', `<span class="g">fMRI</span>&nbsp;Atlas ${arrow}`, 'atlas-link')}
 </div>
</header>

<main id="top">
 <section class="hero">
  <div class="wrap hero-in">
   <div class="hero-copy">
    <p class="kicker"><span>${esc(p.role)}<i>/</i></span><span>${esc(p.affiliation)}</span></p>
    <h1>${p.name.split(' ').map(w => `<span>${esc(w)}</span>`).join(' ')}</h1>
    <p class="name-aliases">${p.alternateNames.slice(0, 2).map(esc).join(' · ')}</p>
    <p class="tagline">${c.hero.tagline.map(t => `<span>${esc(t)}</span>`).join('')}</p>
    <p class="actions">
     <a class="btn primary" href="#publications">Publications <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M8 3v10M3.5 8.5L8 13l4.5-4.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></a>
     <a class="btn" href="mailto:${esc(p.email)}">Email</a>
     ${ext(`https://github.com/${p.github}`, 'GitHub', 'btn')}
     ${ext('https://www.fmriatlas.com/', 'fMRI Atlas', 'btn')}
    </p>
   </div>
   <div class="hero-stage">
    <canvas data-brain data-src="assets/brain.bin" role="img" aria-label="A point-cloud brain that moves through four views: brain signals, features, personalized atlases and precise neuromodulation."></canvas>
    <div class="views" role="group" aria-label="Research view">
     ${c.hero.views.map((v, i) => { const btn = `<button type="button" data-view="${v.id}" aria-pressed="${i === 0}"><i></i>${esc(v.label)}</button>`; return i === 0 ? btn : `<span class="step"><span class="flow" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M3 8h9M8.5 4.5L12 8l-3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></span>${btn}</span>`; }).join('\n     ')}
    </div>
   </div>
  </div>
 </section>

 <section class="section" id="about-me">
  <div class="wrap about">
   <aside class="card-id">
    <div class="portrait-box"><img class="portrait" src="images/portrait.webp" width="960" height="1200" alt="Portrait of ${esc(p.name)}"></div>
    <dl>
     <div><dt>Field</dt><dd>${esc(p.fields)}</dd></div>
     <div><dt>Email</dt><dd><a href="mailto:${esc(p.email)}">${esc(p.email)}</a></dd></div>
    </dl>
   </aside>
   <div class="about-text">
    <h2 class="mark">About</h2>
    ${c.about.map((t, i) => `<p${i === 0 ? ' class="lead"' : ''}>${out(t)}</p>`).join('\n    ')}
   </div>
  </div>
 </section>

 <section class="section" id="news">
  <div class="wrap split">
   <h2 class="mark">News</h2>
   <ol class="news">${c.news.map(n => `
    <li class="reveal"><time datetime="${n.date.replace('.', '-')}">${esc(n.date)}</time><p>${out(n.html)}</p></li>`).join('')}
   </ol>
  </div>
 </section>

 <section class="section" id="publications">
  <div class="wrap">
   <div class="section-head">
    <h2 class="mark">Selected publications</h2>
    <p class="note">${c.publicationNote}</p>
   </div>
   <div class="pubs">${c.selected.map(publication).join('')}
   </div>
  </div>
 </section>

 <section class="section" id="more-publications">
  <div class="wrap split">
   <h2 class="mark">Additional publications</h2>
   <ol class="more">${c.more.map(m => `
    <li class="reveal"><p class="where"><span>${esc(m.venue)}</span> ${esc(m.year)}</p><div><p class="more-title">${esc(m.title)}</p><p class="authors">${m.authors}</p><p class="links">${m.links.map(l => ext(l.url, esc(l.label))).join('')}</p></div></li>`).join('')}
   </ol>
  </div>
 </section>

 <section class="section">
  <div class="wrap two">
   <div id="education"><h2 class="mark">Education</h2>
     ${timeline(c.education)}
   </div>
   <div id="experience"><h2 class="mark">Experience</h2>
     ${timeline(c.experience)}
   </div>
  </div>
 </section>
</main>

<footer class="foot">
 <div class="wrap foot-in">
  <p class="foot-mail"><a href="mailto:${esc(p.email)}">${esc(p.email)}</a></p>
  <p class="foot-links">${ext(`https://github.com/${p.github}`, 'GitHub')}${ext('https://www.fmriatlas.com/', 'fMRI Atlas')}<a href="#top">Back to top</a></p>
  <p class="foot-note">&copy; ${updated.slice(0, 4)} ${esc(p.name)} <i>/</i> Updated ${updated}</p>
 </div>
</footer>

<dialog class="zoom" aria-label="Figure"><button type="button" class="zoom-close" aria-label="Close">Close</button><img alt=""></dialog>
<script type="module" src="assets/site.js"></script>
</body>
</html>
`;
writeFileSync(join(root, 'index.html'), html);
console.log(`index.html: ${c.selected.length} selected, ${c.more.length} additional, ${c.news.length} news, ${html.length} bytes`);
