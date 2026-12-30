# WellnessLog distribution review

## Community Edition

The [WellnessLog Community License 1.0](../LICENSE) is a single source-available license for personal and public-benefit use. No license registration, application or approval is required. The app still uses sign-in to protect individual journals.

| Example | Covered by Community? |
| --- | --- |
| An individual runs a private instance for their own wellness journal | Yes |
| A nonprofit runs a free, voluntary wellness program for participants | Yes |
| A government agency or public or nonprofit school, university or research institute runs a private noncommercial program | Yes |
| A public or nonprofit hospital offers a voluntary wellness program or conducts noncommercial research | Yes |
| Clinical patient management or a paid offering that bundles access | No |
| A commercial employer runs an internal employee wellness program | No |
| A vendor sells hosting, redistributes a fork or bundles the code into a commercial product | No |

Eligible organizations control their own infrastructure and limit access to authorized participants. They are responsible for privacy, consent, security and applicable laws. Eligibility supplies no compliance certification or support. Keep backups private. You may submit changes to the official project under the [contribution terms](../CONTRIBUTING.md). Public repository visibility and forking are subject to the platform's terms.

Earlier material distributed under MIT retains those permissions and notices. The original application notice appears in [NOTICES.txt](../NOTICES.txt). This change applies going forward. It does not replace dependency, font, dataset or other third-party terms.

## Distribution contents

This review covers the source, Linux AMD64 archive and server image for the self-hosted edition. It records what ships and where it came from. It does not grant additional rights to external material.

## Material included

| Material | Origin and treatment |
| --- | --- |
| Community application | [WellnessLog Community License 1.0](../LICENSE). Official release packages include LICENSE and NOTICES.txt. |
| Name, logo and icons | The three-bar mark is project SVG geometry. Retain notices and avoid implying endorsement by Cedar Peak Ventures. No trademark clearance or exclusivity is asserted. |
| Product screenshots | Eight project UI captures use synthetic records. They use offline exercise placeholders. Keep real journals and third-party thumbnails out of screenshots and recordings. |
| Exercise and supplement catalogs | The project maintains written cues, product names, exercise metadata, brief summaries and citations. The 43 supplement entries contain 87 PubMed references with publication metadata and short notes. No articles or videos are packaged. Editorial provenance is based on the project source and its references. It is not an independent comparison of every sentence with every external work. Keep citations with the summaries. |
| Fonts | DM Sans and Manrope ship as WOFF2 with their [DM Sans](../public/dm-sans-license.txt) and [Manrope](../public/manrope-license.txt) SIL Open Font License 1.1 notices. Preserve the notices and check reserved names before modifying a font. |
| Browser dependencies | The Vite inventory in `third-party-licenses.txt` covers Svelte, esm-env and the Lucide Svelte package. Preserve both the ISC and MIT notices for Lucide icons in [NOTICES.txt](../NOTICES.txt). |
| Native code | Go and linked modules are inventoried by version. Preserve [NOTICES.txt](../NOTICES.txt), including BSD, MIT, Apache and upstream attribution notices. The release checks compare the installed license and notice files for the actual linked modules. Build-only tools can appear in the build inventory. |
| Container | The Linux image adds a digest-pinned Distroless Debian base. Keep its package notices and review the separate image SBOM when updating it. The native archive does not include the base OS. |

## External links and on-demand content

The 144 catalog entries include 136 YouTube player references, one additional publisher guide and seven cue-only movements. Browser requests go directly to YouTube for thumbnails, including before playback. The app labels the provider, preserves source links, and opens supported YouTube or Vimeo embeds after a user action. No exercise videos or provider thumbnails ship in this version. Do not copy, proxy or repackage those files. Availability, permission to embed and provider policies can change.

Review the [YouTube developer policies](https://developers.google.com/youtube/terms/developer-policies), [branding guidelines](https://developers.google.com/youtube/terms/branding-guidelines), [Lucide license](https://lucide.dev/license) and [SIL font FAQ](https://openfontlicense.org/ofl-faq/) when changing integrations. A link or an available embed does not establish ownership of the linked work. Before adding media, retain its source, license, attribution and permission to redistribute it with the source, executable and container.

For a rights concern, use the [contact form](https://wellnesslog.fit/contact) and identify the item, source and requested correction. Review disputed material before the next distribution. The previous private beta and its historic media remain outside this release.
