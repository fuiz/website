<script lang="ts">
	import PageHead from '$lib/layout/PageHead.svelte';
	import TypicalPage from '$lib/layout/TypicalPage.svelte';
	import Anchor from '$lib/navigation/Anchor.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { getLocale } from '$lib/paraglide/runtime';
</script>

<PageHead title={`${m.privacy_policy()} | Fuiz`} canonicalPath="/privacy" />

<TypicalPage>
	{#if getLocale() !== 'en'}
		<p class="note">{m.english_only()}</p>
	{/if}
	<!-- Only in English, whatever the language of the page. -->
	<article lang="en" dir="ltr">
		<h1>Privacy Policy</h1>
		<p class="updated">Last updated: December 30, 2026</p>

		<p>
			Fuiz (<Anchor href="https://fuiz.org">fuiz.org</Anchor>) is an open-source, privacy-focused
			learning platform operated by
			<Anchor href="https://beyondexpiry.org/">Beyond Expiry</Anchor>. This policy describes what
			data we collect, how we use it, and your rights regarding that data.
		</p>
		<p>
			Beyond Expiry Foundation Ltd, a nonprofit in Massachusetts, USA, is responsible for the data
			described here. See <Anchor href="#section-8">Section 8</Anchor> for how to reach us.
		</p>

		<h2 id="section-1">1. Data We Collect</h2>

		<h3 id="section-1.1">1.1 Game Sessions</h3>
		<p>
			When you host or play a quiz, we process player nicknames, answers, and scores in real time
			over WebSocket connections. Game state (including the quiz content, nicknames, answers, and
			scores) is held in transient Cloudflare Durable Object storage for the duration of the
			session and is automatically deleted within one hour after the game ends. A game that is never
			finished is deleted about one hour after everyone has left it.
		</p>
		<p>
			A game code works for up to 24 hours after the game is created. The record behind it (the
			code, an internal identifier, and the time the game was created) is then deleted, usually
			within an hour.
		</p>
		<p>
			We keep a total count of games and of players. It contains nothing about who played or what
			they answered. We do not permanently store any other game session data.
		</p>

		<h3 id="section-1.2">1.2 Quiz Content and Reports</h3>
		<p>
			Quizzes you create are stored locally in your browser using IndexedDB. A quiz is sent to our
			servers only when you:
		</p>
		<ul>
			<li><strong>Host a game</strong> (see <Anchor href="#section-1.1">Section 1.1</Anchor>).</li>
			<li>
				<strong>Share it with a link</strong>: We store a copy of the quiz for 30 days. Anyone who
				has the link can open it.
			</li>
			<li>
				<strong>Publish it</strong> to the public library (see
				<Anchor href="#section-1.6">Section 1.6</Anchor>).
			</li>
			<li>
				<strong>Back it up to Google Drive or OneDrive</strong>: It passes through our server to
				your own storage there. We do not store a copy.
			</li>
		</ul>
		<p>
			After a game, the host can save a report, which contains the players' nicknames, answers, and
			scores. Reports are stored in the host's browser until the host or the browser deletes them. If
			the host backs up to Google Drive or OneDrive, reports are included. We do not store reports on our
			servers.
		</p>

		<h3 id="section-1.3">1.3 Authentication</h3>
		<p>
			If you choose to use optional features that require authentication, we process the following:
		</p>
		<ul>
			<li>
				<strong>GitLab OAuth</strong> (for publishing to the quiz library): GitLab asks you to give
				Fuiz full read and write access to your account through its API. We use it only to
				read your username and display name, and to submit your quiz as described in
				<Anchor href="#section-1.6">Section 1.6</Anchor>. GitLab also sends us your email address
				and avatar URL, which we do not use. We do not store your account details or your OAuth
				token on our servers. The token is stored in an HTTP-only, secure cookie on your browser
				with a one-year expiry.
			</li>
			<li>
				<strong>Google OAuth</strong> (for Google Drive backup): We receive an access token scoped
				to your Google Drive app data folder only. Tokens are stored in HTTP-only, secure cookies
				on your browser with a one-year expiry, and not on our servers. We do not access any other
				Google account data.
			</li>
			<li>
				<strong>Microsoft OAuth</strong> (for OneDrive backup): We receive an access token scoped
				to the folder for Fuiz in your OneDrive only. Tokens are stored in HTTP-only, secure
				cookies on your browser with a one-year expiry, and not on our servers. We do not access
				any other Microsoft account data.
			</li>
		</ul>
		<p>
			We do not create user accounts or maintain user profiles. Clearing your cookies or logging
			out removes all authentication data from your browser.
		</p>

		<h3 id="section-1.4">1.4 Cookies</h3>
		<p>We use cookies strictly for functionality. These include:</p>
		<ul>
			<li>
				<strong>Authentication cookies</strong>: Store OAuth tokens for GitLab, Google Drive, and
				OneDrive integration (HTTP-only, secure, one-year expiry).
			</li>
			<li>
				<strong>Login cookies</strong>: Protect you while you log in to GitLab, Google, or Microsoft,
				and remember which page to return you to (ten-minute expiry).
			</li>
			<li>
				<strong>Language cookie</strong>: Remembers the language you chose (400-day expiry).
			</li>
		</ul>
		<p>
			We do not use any advertising, analytics, or tracking cookies. We do not use any third-party
			tracking scripts.
		</p>

		<h3 id="section-1.5">1.5 Local Storage</h3>
		<p>We use your browser's storage to remember, on your own device:</p>
		<ul>
			<li>
				<strong>Your settings</strong>: The theme, whether music is on, and the options of the last
				game you hosted.
			</li>
			<li>
				<strong>The game you are in</strong>: An identifier that lets you rejoin if your connection
				drops, and the answers you gave. If you are the host, this includes the players' nicknames
				and answers. What is left of a game that never finished is cleared when you open Fuiz a
				day or more later.
			</li>
			<li>
				<strong>Unfinished work</strong>: What you typed into a form but have not sent, and which
				of your quizzes you published or copied from the library.
			</li>
		</ul>
		<p>
			Your browser sends the game identifier to our server to reconnect you, and the answers you
			submit as part of the game. The rest is not transmitted to our servers.
		</p>

		<h3 id="section-1.6">1.6 Published Quizzes</h3>
		<p>
			Publishing a quiz to the public library is performed through GitLab on your behalf: we fork
			the
			<Anchor href="https://gitlab.com/fuiz/library">public library repository</Anchor>
			into your GitLab account, commit the quiz to a branch under your account, and open a merge
			request to the upstream repository. Because the merge request is created using your GitLab
			account, your GitLab username and any information GitLab attaches to your commits (such as
			your public profile name and the commit email configured on your GitLab account) will be
			visible on the public repository.
		</p>
		<p>The submission includes:</p>
		<ul>
			<li>The quiz content (slide titles, answers, and any images you added).</li>
			<li>
				An author name you provide on the publish form. This field is pre-filled with your
				GitLab display name (or username) for convenience, but you can change it to any value
				before submitting.
			</li>
			<li>The metadata you select on the form: language, subjects, and grades.</li>
			<li>Keywords automatically generated from your slide titles (see <Anchor href="#section-1.8">Section 1.8</Anchor>).</li>
		</ul>
		<p>
			While you submit a quiz, our server holds a temporary copy of the submission for up to ten
			minutes.
		</p>
		<p>
			Once a submission is merged into the library, the quiz and its metadata are also synced into
			our database so that the website can list and serve it. The database additionally stores
			aggregate play and view counts per quiz.
		</p>
		<p>
			If a published quiz is removed, it no longer appears in the library. It may remain in the
			public history of the repository on GitLab, in the copy in your own GitLab account, and in
			copies that other people have made.
		</p>

		<h3 id="section-1.7">1.7 Images</h3>
		<p>
			Images uploaded for use in quizzes are processed by our image service for format conversion
			and caching. Uploaded images are stored for up to 24 hours, unless they are part of a quiz
			you shared with a link or published, and are not associated with any user identity.
		</p>
		<p>
			When you search for a picture in the quiz editor, our server sends your search words to
			<Anchor href="https://openverse.org/">Openverse</Anchor>, a catalogue of free pictures run by
			the WordPress project. We do not store your searches or tell Openverse who is searching. The
			pictures themselves load in your browser directly from Openverse or Wikimedia Commons, so
			those services receive your IP address, as any website you visit does. This happens only when
			you use picture search. Players in a game do not connect to either service through it.
		</p>

		<h3 id="section-1.8">1.8 AI-Assisted Tagging</h3>
		<p>
			When you publish a quiz, we use an AI service (Cloudflare Workers AI on our hosted service,
			or an OpenAI-compatible API if configured on a self-hosted instance) to generate search
			keywords. Only the slide titles of the quiz are sent to the AI service for this purpose;
			answers, images, and author information are not sent. The resulting keywords are stored
			alongside the quiz in the public library.
		</p>

		<h3 id="section-1.9">1.9 Why We Use This Data</h3>
		<p>
			We use data only to provide the features you use, and to keep Fuiz working. Where European
			data protection law applies, our legal basis is providing the service you asked for and our
			legitimate interest in running Fuiz.
		</p>

		<h2 id="section-2">2. Data We Do Not Keep</h2>
		<ul>
			<li>
				IP addresses: we do not log or store them. Cloudflare, our host, sees them as any host does
				(see <Anchor href="#section-3">Section 3</Anchor>).
			</li>
			<li>Device fingerprints or identifiers</li>
			<li>Location or geolocation data</li>
			<li>Browsing history or behavior analytics</li>
			<li>Advertising identifiers</li>
			<li>Payment or financial information</li>
		</ul>

		<h2 id="section-3">3. Infrastructure</h2>
		<p>
			Fuiz is hosted on <Anchor href="https://www.cloudflare.com/">Cloudflare</Anchor> infrastructure
			(Workers, Durable Objects, D1, R2, KV, and Workers AI). Cloudflare may process connection metadata
			(such as IP addresses) as part of delivering the service. Please refer to
			<Anchor href="https://www.cloudflare.com/privacypolicy/">Cloudflare's Privacy Policy</Anchor>
			for details on their data handling practices.
		</p>
		<p>
			We run Fuiz from the United States, and Cloudflare processes data for us in data centers
			around the world. Its
			<Anchor href="https://www.cloudflare.com/cloudflare-customer-dpa/"
				>Data Processing Addendum</Anchor
			> covers how it protects that data, including when it leaves Europe.
		</p>
		<p>
			Self-hosted instances of Fuiz operate entirely on the host's own infrastructure and are not
			subject to this policy.
		</p>

		<h2 id="section-4">4. Data Retention</h2>
		<ul>
			<li>
				<strong>Game session data</strong>: Deleted automatically within one hour after the game
				ends, or about one hour after everyone has left an unfinished game. Game codes stop working
				within 24 hours of game creation and are deleted soon after.
			</li>
			<li>
				<strong>Quizzes shared with a link</strong>: Automatically deleted after 30 days.
			</li>
			<li>
				<strong>Uploaded images</strong>: Automatically deleted within 24 hours of upload, unless
				they are part of a shared or published quiz.
			</li>
			<li>
				<strong>Authentication tokens</strong>: Stored in browser cookies for up to one year, or
				until you log out or clear your cookies.
			</li>
			<li>
				<strong>Locally stored quizzes and reports</strong>: Persist in your browser's IndexedDB
				until you delete them, or until the browser does. Safari deletes them if you do not use Fuiz
				for some time (<Anchor href="/help/saving">Where your quizzes are saved</Anchor>).
			</li>
			<li>
				<strong>Published quiz content</strong>: Retained in the public library indefinitely, or
				until removed by a moderator, including at the author's request. Copies may remain (see
				<Anchor href="#section-1.6">Section 1.6</Anchor>).
			</li>
		</ul>

		<h2 id="section-5">5. Your Rights</h2>
		<p>You can at any time:</p>
		<ul>
			<li>Log out of GitLab, Google Drive, or OneDrive to remove authentication cookies.</li>
			<li>
				Withdraw the access you gave Fuiz, in the settings of your
				<Anchor href="https://gitlab.com/-/user_settings/applications">GitLab</Anchor>,
				<Anchor href="https://myaccount.google.com/connections">Google</Anchor>, or
				<Anchor href="https://account.microsoft.com/privacy/app-access">Microsoft</Anchor> account.
			</li>
			<li>
				Clear the data that your browser keeps for Fuiz. This also deletes your quizzes and reports
				from that browser.
			</li>
			<li>
				Request removal of a published quiz by contacting us at
				<Anchor href="mailto:info@fuiz.org">info@fuiz.org</Anchor>.
			</li>
		</ul>
		<p>
			The law where you live may also give you rights to see, correct, or delete your data, or to
			object to how we use it. To use them, write to us at
			<Anchor href="mailto:info@fuiz.org">info@fuiz.org</Anchor>. Most game data is gone within an
			hour and is not tied to an account, so there is often nothing left to find. You can also
			complain to your data protection authority.
		</p>

		<h2 id="section-6">6. Children's Privacy</h2>
		<p>
			Players of any age can join a game without an account. We do not ask for their age, email
			address, or any other contact details. Players do type a nickname and answers, which the host
			and others in the game can see, and these can contain personal information if a player puts
			it there. A nickname does not have to be a real name, and a host can have Fuiz give out
			random names instead.
		</p>
		<p>
			We delete nicknames and answers as described in
			<Anchor href="#section-1.1">Section 1.1</Anchor>. The host may keep a report on their own
			device or in their own Google Drive or OneDrive. We never use what players type for advertising or
			profiles, and we do not sell it. Parents and schools can write to us at
			<Anchor href="mailto:info@fuiz.org">info@fuiz.org</Anchor>.
		</p>

		<h2 id="section-7">7. Changes to This Policy</h2>
		<p>
			We may update this policy from time to time. We post changes on this page and update the date.
		</p>

		<h2 id="section-8">8. Contact</h2>
		<p>
			If you have any questions about this privacy policy, contact us at
			<Anchor href="mailto:info@fuiz.org">info@fuiz.org</Anchor>.
		</p>
		<p>Beyond Expiry Foundation Ltd, 234 Pearl St, Cambridge, MA 02139-4511, USA</p>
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

	h3 {
		margin-top: 1em;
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
	h2,
	h3 {
		break-after: avoid;
	}
</style>
