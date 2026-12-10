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

const base = 'easyquery-js';
const site = 'https://docs.korzh.com';
const outDir = './dist/easyquery-js';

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
		// The generated API reference (public/api/) is not a content page the validator knows. It sees article
		// links before rehype-links adds the base, so both forms.
		exclude: ["/api/**", `/${base}/api/**`],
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
				// The frozen 4.x-6.x references (api-reference-old/) are still built, so direct links to them keep
				// working, but they are not listed.
			],
			customCss: [
				'./src/styles/index.css',
			],
			components: {
				Footer: './src/components/Footer.astro',
				SocialIcons: './src/components/SocialIcons.astro',
				Sidebar: './src/components/Sidebar.astro',
				SiteTitle: './src/components/SiteTitle.astro',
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
