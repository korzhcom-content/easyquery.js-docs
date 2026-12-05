// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import starlightThemeRapide from 'starlight-theme-rapide'
import starlightImageZoom from 'starlight-image-zoom'
import { rehypeLinks } from './plugins/rehype-links';
import { updateFrontmatter } from './plugins/update-frontmatter';
import getSidebar from "./tools/get-sidebar.js"
import analyticsHead from "./tools/analytics.js"
import starlightLinksValidator from 'starlight-links-validator'

const base = 'easyquery/javascript/docs';
const site = 'https://korzh.com';
const outDir = './dist/easyquery/javascript/docs';

const plugins = [
	starlightThemeRapide(),
	starlightImageZoom(),
]

if (process.env.CHECK_LINKS) {
	plugins.push(starlightLinksValidator({
		errorOnFallbackPages: true,
		errorOnInconsistentLocale: false,
		errorOnRelativeLinks: true,
		errorOnInvalidHashes: true,
		errorOnLocalLinks: true,
		exclude: [],
		sameSitePolicy: "ignore",
	}));
}

// https://astro.build/config
export default defineConfig({
	site,
	base,
	outDir,
	trailingSlash: "never",
	integrations: [
		starlight({
			title: 'EasyQuery.JS',
			logo: {
				dark: './src/assets/korzh-docs-white.png',
				light: './src/assets/korzh-docs-black.png',
			},
			favicon: '/favicon.ico',
			head: analyticsHead,
			social: [],
			sidebar: [
				{ label: "Introduction", slug: "introduction" },
				{ label: "EasyQuery Web Service API", slug: "easyquery-web-service-api" },
				{ label: "Changelog", slug: "changelog" },
				...getSidebar("./src/content/docs/tutorials", true),
				// Generated at build time into public/api/ by tools/apiref/build-api.mjs (typedoc). The link names
				// index.html: typedoc pages use relative asset links, and trailingSlash "never" would drop the slash.
				{ label: "API reference", link: "/api/index.html" },
				// api-reference-7x/ (the old Markdown reference) is still built, so its URLs keep working until
				// the move to docs.korzh.com redirects them, but no longer listed.
				...getSidebar("./src/content/docs/api-reference-old", true),
			],
			customCss: [
				'./src/styles/index.css',
			],
			components: {
				Footer: './src/components/Footer.astro',
				SocialIcons: './src/components/SocialIcons.astro',
				Sidebar: './src/components/Sidebar.astro',
			},
			lastUpdated: true,
			plugins,
			expressiveCode: {
				themes: ['dark-plus', 'github-light']
			},
			tableOfContents: {
				minHeadingLevel: 2,
				maxHeadingLevel: 4,
			},
			credits: false,
		}),
	],
	markdown: {
		rehypePlugins: [[rehypeLinks, { base }]],
		remarkPlugins: [updateFrontmatter]
	}
});
