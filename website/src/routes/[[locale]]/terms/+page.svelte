<script lang="ts">
	import PageHead from '$lib/layout/PageHead.svelte';
	import TypicalPage from '$lib/layout/TypicalPage.svelte';
	import Anchor from '$lib/navigation/Anchor.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { getLocale } from '$lib/paraglide/runtime';
</script>

<PageHead title={`${m.terms_of_service()} | Fuiz`} canonicalPath="/terms" />

<TypicalPage>
	{#if getLocale() !== 'en'}
		<p class="note">{m.english_only()}</p>
	{/if}
	<!-- Only in English, whatever the language of the page. -->
	<article lang="en" dir="ltr">
		<h1>Terms of Service</h1>
		<p class="updated">Last updated: January 1, 2027</p>

		<p>
			These Terms of Service ("Terms") govern your use of Fuiz (<Anchor href="https://fuiz.org"
				>fuiz.org</Anchor
			>), an open-source learning platform operated by
			<Anchor href="https://beyondexpiry.org/">Beyond Expiry</Anchor> (Beyond Expiry Foundation
			Ltd). By accessing or using Fuiz,
			you agree to be bound by these Terms.
		</p>

		<h2 id="section-1">1. Description of Service</h2>
		<p>
			Fuiz is a free, open-source platform for creating and hosting live quizzes. The service
			includes a web application for creating quiz content, a real-time game server for hosting
			live sessions, a public quiz library, and supporting services such as image processing and
			optional cloud backup.
		</p>

		<h2 id="section-2">2. Eligibility</h2>
		<p>
			There are no age restrictions for participating in quizzes as a player. Features that require
			third-party authentication (publishing quizzes, backing up to Google Drive or OneDrive) are subject to the age
			requirements of those third-party services (GitLab, Google, Microsoft).
		</p>

		<h2 id="section-3">3. User Conduct</h2>
		<p>When using Fuiz, you agree not to:</p>
		<ul>
			<li>
				Submit content that is unlawful, defamatory, obscene, hateful, or otherwise
				objectionable.
			</li>
			<li>Use the platform to harass, abuse, or harm others.</li>
			<li>
				Attempt to disrupt, overload, or interfere with the operation of the service or its
				infrastructure.
			</li>
			<li>
				Use automated tools to scrape, crawl, or otherwise extract data from the service in a
				manner that degrades performance for other users.
			</li>
			<li>Impersonate any person or entity, or misrepresent your affiliation.</li>
		</ul>
		<p>
			Player nicknames are subject to automatic content filtering. Nicknames that violate these
			standards may be rejected.
		</p>

		<h2 id="section-4">4. User-Generated Content</h2>
		<p>
			You keep ownership of any quiz content you create. When you publish a quiz to the public
			library, you license it to everyone under
			<Anchor href="https://creativecommons.org/licenses/by/4.0/"
				>Creative Commons Attribution 4.0 (CC BY 4.0)</Anchor
			>: anyone, including Beyond Expiry, may copy, change, and share it if they credit you. Images
			and other material you did not make keep their own license.
		</p>
		<p>
			Publish only what is yours or what you are allowed to share this way. You can ask us to remove
			your quiz at any time. It then no longer appears in the library, but it may remain in the
			public history of the library on GitLab, and the license for copies already made cannot be
			taken back.
		</p>
		<p>
			Quizzes that show no license in the library were published before this one was introduced.
			They stay under the terms they were published with, which only allow us to host, display, and
			distribute them.
		</p>
		<p>
			You are solely responsible for the content you create and publish. Content submitted to the
			public library is subject to review by moderators, who may remove content that violates these
			Terms or is otherwise inappropriate.
		</p>

		<p>
			If something on Fuiz infringes your copyright, email
			<Anchor href="mailto:info@fuiz.org">info@fuiz.org</Anchor> with the link, the work it copies,
			and how to reach you. We remove content that infringes.
		</p>

		<h2 id="section-5">5. Third-Party Services</h2>
		<p>
			Certain features integrate with third-party services. Your use of these integrations is also
			subject to the respective third party's terms:
		</p>
		<ul>
			<li>
				<strong>GitLab</strong>: Used for authentication and publishing quizzes to the library.
				Subject to
				<Anchor href="https://about.gitlab.com/terms/">GitLab's Terms of Service</Anchor>.
			</li>
			<li>
				<strong>Google</strong>: Used for optional Google Drive backup. Subject to
				<Anchor href="https://policies.google.com/terms">Google's Terms of Service</Anchor>.
			</li>
			<li>
				<strong>Microsoft</strong>: Used for optional OneDrive backup. Subject to the
				<Anchor href="https://www.microsoft.com/servicesagreement">Microsoft Services Agreement</Anchor>.
			</li>
			<li>
				<strong>Cloudflare</strong>: Infrastructure provider. Subject to
				<Anchor href="https://www.cloudflare.com/terms/">Cloudflare's Terms of Service</Anchor>.
			</li>
			<li>
				<strong>Openverse and Wikimedia Commons</strong>: Used to search for free pictures. Subject
				to
				<Anchor href="https://docs.openverse.org/terms_of_service.html"
					>Openverse's Terms of Service</Anchor
				>
				and
				<Anchor href="https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use"
					>Wikimedia's Terms of Use</Anchor
				>. We only show pictures listed as free of copyright, but we do not check that each listing
				is correct.
			</li>
		</ul>

		<h2 id="section-6">6. Open Source</h2>
		<p>
			Fuiz is open-source software licensed under the
			<Anchor href="https://www.gnu.org/licenses/agpl-3.0.en.html"
				>GNU Affero General Public License v3.0 or later (AGPL-3.0-or-later)</Anchor
			>. The source code is available on
			<Anchor href="https://gitlab.com/fuiz">GitLab</Anchor>. These Terms govern your use of the
			hosted service at fuiz.org and do not limit the rights granted to you under the AGPL.
		</p>

		<h2 id="section-7">7. Self-Hosting</h2>
		<p>
			Fuiz may be self-hosted under the terms of the AGPL license. Self-hosted instances are
			operated independently, and Beyond Expiry is not responsible for the operation, data
			handling, or policies of any self-hosted instance.
		</p>

		<h2 id="section-8">8. Availability and Modifications</h2>
		<p>
			We strive to keep Fuiz available and functioning, but we do not guarantee uninterrupted or
			error-free operation. We reserve the right to modify, suspend, or discontinue any part of
			the service at any time without prior notice. We may also update these Terms from time to
			time, with changes posted on this page.
		</p>

		<h2 id="section-9">9. Disclaimer of Warranties</h2>
		<p>
			Fuiz is provided "as is" and "as available" without warranties of any kind, whether express
			or implied, including but not limited to implied warranties of merchantability, fitness for a
			particular purpose, and non-infringement. We do not warrant that the service will meet your
			requirements, be uninterrupted, secure, or error-free.
		</p>

		<h2 id="section-10">10. Limitation of Liability</h2>
		<p>
			To the fullest extent permitted by applicable law, Beyond Expiry and its contributors shall
			not be liable for any indirect, incidental, special, consequential, or punitive damages, or
			any loss of data, use, or profits, arising out of or related to your use of Fuiz, regardless
			of the theory of liability.
		</p>
		<p>
			This also covers Microsoft, whose sign-in and storage the optional OneDrive backup uses. To the
			fullest extent permitted by applicable law, Microsoft gives no warranties of any kind about Fuiz
			and shall not be liable for any direct or indirect damages arising out of your use of it.
		</p>

		<h2 id="section-11">11. Termination</h2>
		<p>
			We reserve the right to restrict or terminate access to the service for any user who violates
			these Terms. Since Fuiz does not require accounts for most functionality, termination
			primarily applies to library publishing privileges and access to authenticated features.
		</p>

		<h2 id="section-12">12. Governing Law</h2>
		<p>
			These Terms are governed by the laws of Massachusetts, USA, and disputes go to the courts
			there. If you are a consumer who lives elsewhere, you keep any protection of your own
			country's law that cannot be waived.
		</p>

		<h2 id="section-13">13. Contact</h2>
		<p>
			If you have any questions about these Terms, contact us at
			<Anchor href="mailto:info@fuiz.org">info@fuiz.org</Anchor>.
		</p>
	</article>
</TypicalPage>

<style>
	.note {
		max-width: 43em;
		margin: 1em auto 0;
		color: var(--on-surface-variant);
	}

	article {
		max-width: 43em;
		margin: 0 auto;
		line-height: 1.6;
	}

	h1 {
		font-family: var(--alternative-font);
		/* smaller only where large text would break its words */
		font-size: min(2em, 14vw);
		margin-bottom: 0.25em;
		line-height: 1.2;
	}

	h2 {
		margin-top: 1.5em;
		font-family: var(--alternative-font);
		line-height: 1.25;
	}

	ul {
		padding-inline-start: 1.5em;
	}

	li {
		margin-bottom: 0.4em;
	}

	.updated {
		font-size: 0.85em;
		opacity: 0.7;
		margin-top: 0;
	}

	/* On paper, no heading is left behind at the foot of a page. */
	h1,
	h2 {
		break-after: avoid;
	}
</style>
