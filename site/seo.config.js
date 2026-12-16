// Writes the portfolio's text into index.html at build time, so it can be read without running the 3D
// city: search engines, link previews, screen readers and browsers with JavaScript off all get it.
import { build, profile, stops } from './src/data.js'

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

function textVersion() {
  const out = [`<h1>${esc(profile.fullName)}</h1>`]
  for (const s of stops) {
    out.push(`<section><h2>${esc(s.no)} · ${esc(s.title)}</h2>`)
    if (s.role) out.push(`<p><strong>${esc(s.role)}</strong></p>`)
    if (s.summary) out.push(`<p>${esc(s.summary)}</p>`)
    if (s.items?.length) {
      out.push('<ul>')
      for (const it of s.items) out.push(`<li><strong>${esc(it.tag)}: ${esc(it.price)}.</strong> ${esc(it.role ? it.role + '. ' : '')}${esc(it.text)}</li>`)
      out.push('</ul>')
    }
    out.push('</section>')
  }
  out.push(`<p>Contact: <a href="mailto:${esc(profile.email)}">${esc(profile.email)}</a> · <a href="${esc(profile.linkedin)}">LinkedIn</a> · <a href="${esc(profile.github)}">GitHub</a> · <a href="${esc(profile.resume)}">Résumé (PDF)</a> · <a href="${esc(profile.portfolio)}">Classic portfolio</a></p>`)
  out.push(`<p>${esc(build.title)}: ${build.lines.map(([k, v]) => esc(`${k}: ${v}`)).join('; ')}</p>`)
  return out.join('\n')
}

function personLd(site) {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: profile.fullName,
    jobTitle: stops[0].role,
    email: `mailto:${profile.email}`,
    url: site || profile.portfolio,
    sameAs: [profile.linkedin, profile.github, profile.portfolio],
  }).replace(/</g, '\\u003c')
}

export function seoPlugin() {
  return {
    name: 'portfolio-seo',
    transformIndexHtml(html) {
      const site = (process.env.VITE_SITE_URL || '').replace(/\/$/, '')
      return html
        .replace('<!--text-version-->', `<noscript><main class="nojs">\n${textVersion()}\n</main></noscript>`)
        .replace('<!--person-ld-->', `<script type="application/ld+json">${personLd(site)}</script>`)
    },
  }
}
