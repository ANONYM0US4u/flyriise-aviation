import { readFile, writeFile, mkdir, cp, rm } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(fileURLToPath(import.meta.url));
const SRC = join(ROOT, "src");
const OUT = join(ROOT, "site");

const read = (p) => readFile(p, "utf8");

const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const waUrl = (number, message) => `https://wa.me/${number}?text=${encodeURIComponent(message)}`;

function navHtml(nav, active) {
  return nav
    .map((item) => {
      const current = item.key === active ? ' class="is-active" aria-current="page"' : "";
      return `<a href="${item.href}"${current}>${esc(item.label)}</a>`;
    })
    .join("\n        ");
}

function schemaFor(site, page) {
  const org = {
    "@type": "EducationalOrganization",
    name: site.brand.name,
    url: site.domain.url + "/",
    description: site.brand.positioning,
    telephone: site.contact.phone.display,
    email: site.contact.email.display,
    address: {
      "@type": "PostalAddress",
      streetAddress: site.contact.address.lines[0],
      addressLocality: site.contact.address.locality,
      addressRegion: site.contact.address.region,
      postalCode: site.contact.address.postalCode,
      addressCountry: site.contact.address.country,
    },
  };

  if (page.course) {
    const course = page.courseData;
    return {
      "@context": "https://schema.org",
      "@type": "Course",
      name: course.name,
      description: course.summary,
      url: site.domain.url + page.path,
      provider: org,
    };
  }

  if (page.path === "/") {
    return { "@context": "https://schema.org", ...org };
  }

  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: page.title,
    description: page.description,
    url: site.domain.url + page.path,
    isPartOf: { "@type": "WebSite", name: site.brand.name, url: site.domain.url + "/" },
    about: org,
  };
}

function courseCards(courses) {
  return courses
    .map(
      (c) => `      <article class="course reveal">
        <div class="course__media">
          <span class="course__tag">${esc(c.tag)}</span>
          <img src="${c.image}" alt="${esc(c.imageAlt)}" loading="lazy" decoding="async">
        </div>
        <div class="course__body">
          <h3>${esc(c.name)}</h3>
          <p class="course__desc">${esc(c.summary)}</p>
          <ul class="course__meta">
            <li><svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg> ${esc(c.duration)}</li>
            <li><svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 9 12 4 2 9l10 5 10-5z"/><path d="M6 11.5V17c0 1.7 2.7 3 6 3s6-1.3 6-3v-5.5"/></svg> ${esc(c.entry)}</li>
            <li><svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="14" rx="2"/><path d="M8 22h8M12 18v4"/></svg> ${esc(c.mode)}</li>
          </ul>
          <div class="course__foot">
            <a class="link-arrow" href="/courses/${c.slug}/">View course <svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a>
            <button class="btn btn--outline-dark btn--sm js-enquire">Apply</button>
          </div>
        </div>
      </article>`
    )
    .join("\n\n");
}

function courseTokens(course, site) {
  return {
    COURSE_CODE: esc(course.code),
    COURSE_WA: waUrl(site.contact.whatsapp.number, site.waMessages[course.waKey] ?? site.waMessages.generic),
    COURSE_NAME: esc(course.name),
    COURSE_SHORT: esc(course.shortName),
    COURSE_KICKER: esc(course.kicker),
    COURSE_SUMMARY: esc(course.summary),
    COURSE_IMAGE: course.image,
    COURSE_IMAGE_ALT: esc(course.imageAlt),
    COURSE_DURATION: esc(course.duration),
    COURSE_ENTRY: esc(course.entry),
    COURSE_MODE: esc(course.mode),
    COURSE_SCREENING: esc(course.screening),
    COURSE_OVERVIEW: course.overview.map((p) => `<p>${esc(p)}</p>`).join("\n      "),
    COURSE_MODULES: course.modules
      .map(
        (m) => `        <li>
          <span class="mods__code">${esc(m.code)}</span>
          <span class="mods__body"><strong>${esc(m.title)}</strong>${esc(m.detail)}</span>
        </li>`
      )
      .join("\n"),
    COURSE_PATHWAYS: course.pathways
      .map((p) => `        <li><span>${esc(p)}</span></li>`)
      .join("\n"),
    COURSE_ELIGIBILITY: course.eligibility
      .map((p) => `        <li><span>${esc(p)}</span></li>`)
      .join("\n"),
    COURSE_FAQS: course.faqs
      .map(
        (f) => `        <details>
          <summary>${esc(f.q)}<span class="plus"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></span></summary>
          <div class="faq__body"><p>${esc(f.a)}</p></div>
        </details>`
      )
      .join("\n"),
  };
}

async function main() {
  const site = JSON.parse(await read(join(SRC, "site.json")));
  const courses = JSON.parse(await read(join(SRC, "data", "courses.json")));
  const layout = await read(join(SRC, "layout.html"));
  const cssText = await read(join(SRC, "styles.css"));
  const jsText = await read(join(SRC, "app.js"));
  const assetV = createHash("sha1").update(cssText).update(jsText).digest("hex").slice(0, 10);

  const partial = (name) => read(join(SRC, "partials", name));

  const [utilityTpl, headerTpl, mobilenavTpl, mobilebarTpl, modalTpl, footerTpl, formTpl, courseTpl, proofTpl] =
    await Promise.all([
      partial("utility.html"),
      partial("header.html"),
      partial("mobilenav.html"),
      partial("mobilebar.html"),
      partial("modal.html"),
      partial("footer.html"),
      partial("form.html"),
      read(join(SRC, "content", "course.html")),
      partial("proof.html"),
    ]);

  const globalTokens = {
    SITE_NAME: esc(site.brand.name),
    BRAND_NAME: esc(site.brand.name),
    BRAND_SHORT: esc(site.brand.shortName),
    BRAND_TAGLINE: esc(site.brand.tagline),
    BRAND_DESCRIPTOR: esc(site.brand.descriptor),
    LOGO_MARK: site.brand.logo.mark,
    PHONE_DISPLAY: esc(site.contact.phone.display),
    PHONE_HREF: site.contact.phone.href,
    WA_DISPLAY: esc(site.contact.whatsapp.display),
    EMAIL_DISPLAY: esc(site.contact.email.display),
    EMAIL_HREF: site.contact.email.href,
    ADDRESS_LINES: site.contact.address.lines.map((l) => esc(l)).join("<br>"),
    MAP_QUERY: encodeURIComponent(site.contact.mapQuery),
    MAP_COORDS: encodeURIComponent(site.contact.mapCoords),
    ASSET_V: assetV,
    PARTNER_V: "2",
    COURSE_CARDS: courseCards(courses),
    COURSE_OPTIONS: courses.map((c) => `              <option>${esc(c.name)}</option>`).join("\n"),
  };

  function applyTokens(html, extra = {}) {
    let out = html.replace(/\{\{([A-Z0-9_]+)\}\}/g, (m, key) => {
      if (key in extra) return extra[key];
      if (key in globalTokens) return globalTokens[key];
      return m;
    });
    out = out.replace(/\{\{WA:([a-z0-9-]+)\}\}/g, (m, key) => {
      const msg = site.waMessages[key] ?? site.waMessages.generic;
      return waUrl(site.contact.whatsapp.number, msg);
    });
    return out;
  }

  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });

  const formHtml = applyTokens(formTpl);
  const modalHtml = applyTokens(modalTpl, { FORM: formHtml });
  const proofHtml = applyTokens(proofTpl);

  const basePartials = {
    UTILITY: applyTokens(utilityTpl),
    FOOTER: applyTokens(footerTpl),
    MOBILEBAR: applyTokens(mobilebarTpl),
    MODAL: modalHtml,
    PROOF: proofHtml,
  };

  const written = [];

  for (const page of site.pages) {
    page.courseData = page.course ? courses.find((c) => c.slug === page.course) : null;
    if (page.course && !page.courseData) throw new Error(`no course data for ${page.course}`);

    const template = page.course ? courseTpl : await read(join(SRC, "content", page.content));
    const extraTokens = page.course ? courseTokens(page.courseData, site) : {};
    const nav = navHtml(site.nav, page.nav);

    const body = applyTokens(template, { ...extraTokens, FORM: formHtml, PROOF: proofHtml });

    const html = applyTokens(layout, {
      ...basePartials,
      HEADER: applyTokens(headerTpl, { NAV: nav }),
      MOBILENAV: applyTokens(mobilenavTpl, { NAV: nav }),
      BODY: body,
      TITLE: esc(page.title),
      DESCRIPTION: esc(page.description),
      CANONICAL: site.domain.url + page.path,
      OG_IMAGE: site.domain.url + (page.ogImage ?? "/assets/stock/hero.jpg"),
      FAVICON: site.brand.logo.favicon32,
      APPLE_TOUCH: site.brand.logo.appleTouch,
      ROBOTS: page.noindex
        ? '<meta name="robots" content="noindex, follow">'
        : '<meta name="robots" content="index, follow">',
      BODY_ATTR: page.nav && page.nav !== "none" ? ` data-page="${page.nav}"` : "",
      SCHEMA: JSON.stringify(schemaFor(site, page)).replace(/</g, "\\u003c"),
    });

    const dest = join(OUT, page.out);
    await mkdir(dirname(dest), { recursive: true });
    await writeFile(dest, html, "utf8");
    written.push(page.path);
  }

  const notFound = await read(join(SRC, "content", "404.html"));
  const notFoundHtml = applyTokens(layout, {
    ...basePartials,
    HEADER: applyTokens(headerTpl, { NAV: navHtml(site.nav, "none") }),
    MOBILENAV: applyTokens(mobilenavTpl, { NAV: navHtml(site.nav, "none") }),
    BODY: applyTokens(notFound, { FORM: formHtml }),
    TITLE: esc("Page not found — SkyBridge India"),
    DESCRIPTION: esc("That page does not exist. Browse the programmes or contact the admissions desk."),
    CANONICAL: site.domain.url + "/404.html",
    OG_IMAGE: site.domain.url + "/assets/stock/hero.jpg",
    FAVICON: site.brand.logo.favicon32,
    APPLE_TOUCH: site.brand.logo.appleTouch,
    ROBOTS: '<meta name="robots" content="noindex, follow">',
    BODY_ATTR: "",
    SCHEMA: JSON.stringify(schemaFor(site, { path: "/", title: "Not found", description: "" })).replace(
      /</g,
      "\\u003c"
    ),
  });
  await writeFile(join(OUT, "404.html"), notFoundHtml, "utf8");

  await mkdir(join(OUT, "assets"), { recursive: true });
  await writeFile(join(OUT, "assets", "app.css"), cssText, "utf8");
  await writeFile(join(OUT, "assets", "app.js"), jsText, "utf8");

  for (const dir of ["stock", "placements", "logo", "fonts", "partners", "campus"]) {
    await cp(join(ROOT, "assets", dir), join(OUT, "assets", dir), { recursive: true });
  }

  const urls = site.pages
    .filter((p) => !p.noindex)
    .map((p) => `  <url><loc>${site.domain.url}${p.path}</loc></url>`)
    .join("\n");

  await writeFile(
    join(OUT, "sitemap.xml"),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
    "utf8"
  );
  await writeFile(
    join(OUT, "robots.txt"),
    `User-agent: *\nAllow: /\n\nSitemap: ${site.domain.url}/sitemap.xml\n`,
    "utf8"
  );

  const unresolved = new Set();
  const htmlFiles = written.map((p) => (p === "/" ? "index.html" : `${p.slice(1)}index.html`));
  const corpus = [];
  for (const rel of [...htmlFiles, "404.html"]) {
    const html = await read(join(OUT, rel));
    corpus.push(html);
    for (const m of html.matchAll(/\{\{[A-Za-z0-9_:a-z-]+\}\}/g)) unresolved.add(m[0]);
  }
  corpus.push(await read(join(OUT, "assets", "app.css")));
  const haystack = corpus.join("\n");

  let pruned = 0;
  let prunedBytes = 0;
  async function prune(dir) {
    const { readdir, stat, unlink } = await import("node:fs/promises");
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        await prune(full);
        continue;
      }
      const rel = "/" + full.slice(OUT.length + 1).replace(/\\/g, "/");
      if (!haystack.includes(rel)) {
        prunedBytes += (await stat(full)).size;
        await unlink(full);
        pruned += 1;
      }
    }
  }
  await prune(join(OUT, "assets"));

  console.log(`pages built: ${written.length + 1}`);
  console.log(`unresolved tokens: ${unresolved.size ? [...unresolved].join(", ") : "none"}`);
  console.log(`pruned unused assets: ${pruned} files, ${Math.round(prunedBytes / 1024)} KB`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
