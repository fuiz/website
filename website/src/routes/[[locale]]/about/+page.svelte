<script lang="ts">
	import { resolve } from '$app/paths';
	import barish from '$lib/assets/people/Barish.webp';
	import khaleel from '$lib/assets/people/Khaleel.webp';
	import sebastian from '$lib/assets/people/Sebastian.webp';
	import yichen from '$lib/assets/people/Yichen.webp';
	import { version } from '$lib/client/generated/version';
	import { formatNumber } from '$lib/language/numbers';
	import PageHead from '$lib/layout/PageHead.svelte';
	import TypicalPage from '$lib/layout/TypicalPage.svelte';
	import Anchor from '$lib/navigation/Anchor.svelte';
	import TitleLink from '$lib/navigation/TitleLink.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { locales, localizeHref } from '$lib/paraglide/runtime';
	import Mug from '~icons/ui/mug';

	let { data } = $props();

	const title = m.about_fuiz();

	/** Around the name, which is a link and stands elsewhere in each language */
	const [beforeName, afterName] = m.run_by({ name: '\n' }).split('\n');

	/** With no new line after a hyphen, only between names */
	const unbroken = (name: string) => name.replaceAll('-', '-\u2060');

	const team = [
		{
			name: 'Khaleel Al-Adhami',
			picture: khaleel,
			role: m.developer(),
			href: 'https://adhami.me'
		},
		{
			name: 'Yichen Gao',
			picture: yichen,
			role: m.community_lead(),
			href: 'https://www.linkedin.com/in/yichen-gao/'
		},
		{
			name: 'Abutalib (Barish) Namazov',
			picture: barish,
			role: m.developer(),
			href: 'https://barish.me/'
		},
		{
			name: 'Sebastian Wich',
			picture: sebastian,
			role: m.community_lead(),
			href: 'mailto:sebastian@wichematik.education'
		}
	];
</script>

<PageHead title={`${title} | Fuiz`} description={m.about_fuiz_desc()} canonicalPath="/about" />

<TypicalPage>
	{#snippet bar()}<h1>{title}<TitleLink href={resolve(localizeHref('/'))} /></h1>{/snippet}
	<div class="page">
		<div class="intro">
			{#if data.selfHosted}
				<p class="how">{m.about_fuiz_desc()}</p>
			{:else}
				<p class="what">{m.what_fuiz_is()}</p>
				<p class="how">{m.how_a_game_goes()}</p>
				<ul class="numbers">
					<!-- Not known on a page that couldn't ask for it -->
					{#if data.playersJoined !== undefined}
						<li>{m.players_so_far({ count: formatNumber(data.playersJoined) })}</li>
					{/if}
					<li>{m.languages_count({ count: formatNumber(locales.length) })}</li>
					<li>{m.since_year({ year: '2023' })}</li>
				</ul>
			{/if}
		</div>

		<section>
			<h2>{m.core_team()}</h2>
			<!-- The pictures are left unnamed: the name follows each one. -->
			<ul class="team">
				{#each team as { name, picture, role, href } (name)}
					<li>
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- their own websites -->
						<a {href}>
							<span class="picture"><img src={picture} alt="" /></span>
							<span class="name">{unbroken(name)}</span>
							<span class="role">{role}</span>
						</a>
					</li>
				{/each}
			</ul>
		</section>

		<div class="columns">
			{#if !data.selfHosted}
				<section>
					<h2>{m.who_runs_fuiz()}</h2>
					<p>
						{beforeName}<!-- i18n-ignore --><Anchor href="https://beyondexpiry.org/">Beyond&nbsp;Expiry</Anchor
						>{afterName}
						{m.about_donations()}
					</p>
					<p>{m.beyond_expiry_desc()}</p>
					<a class="donate" href="https://opencollective.com/beyond-expiry/projects/fuiz">
						<Mug height="1.2em" width="1.2em" aria-hidden="true" />{m.donate()}
					</a>
				</section>
				<section>
					<h2>{m.privacy()}</h2>
					<p>{m.players_deleted()}</p>
					<ul class="links">
						<li><Anchor href={localizeHref('/help/player-data')}>{data.playerData}</Anchor></li>
						<li><Anchor href={localizeHref('/privacy')}>{m.privacy_policy()}</Anchor></li>
					</ul>
				</section>
			{/if}
			<section>
				<h2>{m.open_source()}</h2>
				<p>{m.open_source_desc()}</p>
				<ul class="links">
					<li><Anchor href="https://gitlab.com/fuiz">{m.source_code()}</Anchor></li>
					<li>
						<Anchor href="https://gitlab.com/fuiz/self-hosted">{m.run_your_own()}</Anchor>
					</li>
					<li>
						<Anchor href="https://gitlab.com/fuiz/fuiz/-/graphs/main"
							>{m.all_contributors()}</Anchor
						>
					</li>
				</ul>
				<p class="role version">
					{m.version_number({ version })}
					{#if __COMMIT__}
						<!-- i18n-ignore -->
						(<Anchor href="https://gitlab.com/fuiz/fuiz/-/commit/{__COMMIT__}"
							><bdi dir="ltr">{__COMMIT__}</bdi></Anchor
						>)
					{/if}
				</p>
			</section>
		</div>

		{#if !data.selfHosted}
			<section>
				<h2>{m.help_out()}</h2>
				<ul class="columns ways">
					<li>
						<Anchor href="mailto:info@fuiz.org">{m.fix_translation()}</Anchor>
						<p>{m.fix_translation_desc()}</p>
					</li>
					<li>
						<Anchor href={localizeHref('/help/publishing')}>{m.publish_a_quiz()}</Anchor>
						<p>{m.publish_a_quiz_desc()}</p>
					</li>
					<li>
						<Anchor href={localizeHref('/help/problems')}>{m.report_problem()}</Anchor>
						<p>{m.report_problem_desc()}</p>
					</li>
				</ul>
			</section>
		{/if}

		<div class="columns credits">
			<section>
				<h2>{m.contributors()}</h2>
				<ul>
					<li>
						<!-- i18n-ignore -->
						<Anchor href="https://bragefuglseth.dev/">Brage Fuglseth</Anchor>
						<span class="role">{m.designer()}</span>
					</li>
					<li>
						<!-- i18n-ignore -->
						<Anchor href="https://www.linkedin.com/in/zhironwu/">Zhiron Wu</Anchor>
						<span class="role">{m.translator()}</span>
					</li>
				</ul>
			</section>
			<section>
				<h2>{m.music()}</h2>
				<ul>
					<li>
						<!-- i18n-ignore -->
						<Anchor href="https://incompetech.com/wordpress/">Kevin MacLeod</Anchor>
						<!-- i18n-ignore -->
						<span class="role"><bdi lang="en" dir="ltr">“Thinking Music”, CC&nbsp;BY&nbsp;4.0</bdi></span>
					</li>
					<li>
						<!-- i18n-ignore -->
						<Anchor href="https://www.youtube.com/watch?v=_h47TNIKJYo">GroovyDominoes52</Anchor>
						<!-- i18n-ignore -->
						<span class="role"><bdi lang="en" dir="ltr">“bee. 3”</bdi></span>
					</li>
				</ul>
			</section>
			{#if !data.selfHosted}
				<section>
					<h2>{m.contact()}</h2>
					<ul>
						<!-- i18n-ignore -->
						<li><Anchor href="mailto:info@fuiz.org">info@fuiz.org</Anchor></li>
						<li>
							<!-- i18n-ignore -->
							<Anchor
								href="https://join.slack.com/t/fuiz/shared_invite/zt-2enihgtpy-C1KxJ96pEQN707msi~vNRg"
								>Slack</Anchor
							>
						</li>
					</ul>
				</section>
			{/if}
		</div>
	</div>
</TypicalPage>

<style>
	.page {
		display: grid;
		gap: 3.8em;
		padding: 1.8em 0 3em;
		line-height: 1.5;
	}

	p {
		margin: 0;
		text-wrap: pretty;
	}

	.what {
		max-width: 16em;
		margin-bottom: 0.4em;
		font-family: var(--alternative-font);
		font-size: 3.6em;
		font-weight: 800;
		line-height: 1.1;
		letter-spacing: -0.03em;
		text-wrap: balance;
	}

	.how {
		max-width: 32em;
		font-size: 1.35em;
		line-height: 1.45;
		text-wrap: balance;
	}

	h2 {
		margin: 0 0 0.5em;
		font-family: var(--alternative-font);
		font-size: 1.9em;
		line-height: 1.15;
		letter-spacing: -0.02em;
		text-wrap: balance;
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.team {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 1.4rem;
	}

	.team a {
		display: grid;
		border-radius: 1rem;
		color: inherit;
		line-height: 1.35;
		text-decoration: none;
	}

	.team a:focus-visible {
		outline: 3px solid var(--on-surface);
		outline-offset: 4px;
	}

	/* Stickers, which have a white edge to be seen by */
	.picture img {
		display: block;
		height: 13em;
		margin-bottom: 0.9em;
		filter: drop-shadow(0 0 1px rgb(0 0 0 / 35%)) drop-shadow(0 3px 5px rgb(0 0 0 / 18%));
		transition: transform var(--quick) var(--ease-out);
	}

	.team a:hover img {
		transform: rotate(-3deg) scale(1.03);
	}

	.name {
		font-size: 1.15em;
		font-weight: 700;
	}

	.team a:hover .name {
		text-decoration: underline;
		text-underline-offset: 0.2em;
	}

	.role {
		color: var(--on-surface-variant);
	}

	.numbers {
		display: flex;
		flex-wrap: wrap;
		gap: 0.2em 1.8em;
		margin-top: 1.1em;
		color: var(--on-surface-variant);
		font-size: 1.1em;
		font-weight: 600;
	}

	.columns {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 2.5rem clamp(1.6rem, 4vw, 3rem);
	}

	.columns:not(.credits) :is(p, .links),
	.ways > li > :global(a) {
		font-size: 1.05em;
	}

	.ways p {
		margin-top: 0.2em;
	}

	section > p + p {
		margin-top: 0.7em;
	}

	/* As the quiet buttons are elsewhere */
	.donate {
		display: inline-flex;
		align-items: center;
		gap: 0.5em;
		margin-top: 1.1em;
		padding: 0.5em 1em 0.65em;
		border-radius: 0.7em;
		background: var(--surface-container-high);
		box-shadow: inset 0 -0.15em color-mix(in srgb, var(--on-surface) 22%, transparent);
		color: inherit;
		font-weight: 600;
		line-height: 1.4;
		text-decoration: none;
	}

	.donate:hover {
		background-image: linear-gradient(var(--hover), var(--hover));
	}

	.donate:focus-visible {
		outline: 3px solid var(--on-surface);
		outline-offset: 2px;
	}

	.links {
		display: grid;
		gap: 0.45em;
		margin-top: 1em;
	}

	.columns .version {
		margin-top: 1em;
		font-size: 0.95em;
	}

	/* Small, as at the end of a film */
	.credits {
		padding-top: 2.2em;
		border-top: 1px solid var(--outline);
	}

	.credits h2 {
		margin-bottom: 0.6em;
		font-size: 1.15em;
		letter-spacing: 0;
	}

	.credits ul {
		display: grid;
		gap: 0.6em;
	}

	.credits .role {
		display: block;
		font-size: 0.95em;
	}

	@media (width <= 60rem) {
		.what {
			font-size: 2.8em;
		}

		.columns h2 {
			font-size: 1.55em;
		}

		.columns.credits h2 {
			font-size: 1.15em;
		}

		.team {
			gap: 1rem;
		}

		.picture img {
			height: min(13em, 22vw);
		}
	}

	@media (width <= 43.75rem) {
		.page {
			gap: 3.2em;
			padding-top: 1em;
		}

		.what {
			font-size: min(2.3em, 10.5vw);
			hyphens: auto;
		}

		.how {
			font-size: 1.15em;
		}

		.team {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 1.6rem 1rem;
		}

		.picture img {
			height: min(11em, 42vw);
		}

		.columns {
			grid-template-columns: minmax(0, 1fr);
		}

		.columns h2 {
			font-size: 1.9em;
		}

		.columns:is(.ways, .credits) {
			gap: 1.6em;
		}
	}
</style>
