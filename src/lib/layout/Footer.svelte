<script lang="ts">
	import { page } from '$app/state';
	import Anchor from '$lib/navigation/Anchor.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';
	import DarkModeSwitcher from '$lib/ui/DarkModeSwitcher.svelte';
	import LanguageSwitcher from '$lib/ui/LanguageSwitcher.svelte';
	import Bubbles from '~icons/ui/bubbles';
	import Diversity1 from '~icons/ui/community';
	import OpenBook from '~icons/ui/open-book';
	import Policy from '~icons/ui/privacy';
	import Balance from '~icons/ui/scales';
	import Description from '~icons/ui/sheet';

	/** With where to talk to the others who use it, which the main page has */
	let { community = false }: { community?: boolean } = $props();

	// Leaving these would lose a game, its results or a filled-in form.
	let newTab = $derived(/\/(host|play|publish)(\/|$)/.test(page.route.id ?? ''));
</script>

<div class="footer">
	<Anchor plain {newTab} href={localizeHref('/help')}>
		<div class="link">
			<OpenBook height="1.15em" width="1.15em" aria-hidden="true" />
			<div>{m.help()}</div>
		</div>
	</Anchor>
	<Anchor plain {newTab} href={localizeHref('/credits')}>
		<div class="link">
			<Diversity1 height="1.15em" width="1.15em" aria-hidden="true" />
			<div>{m.community()}</div>
		</div>
	</Anchor>
	<Anchor plain href="https://gitlab.com/fuiz/website">
		<div class="link">
			<Balance height="1.15em" width="1.15em" aria-hidden="true" />
			<!-- i18n-ignore -->
			<div>GNU AGPLv3</div>
		</div>
	</Anchor>
	<Anchor plain {newTab} href={localizeHref('/privacy')}>
		<div class="link">
			<Policy height="1.15em" width="1.15em" aria-hidden="true" />
			<div>{m.privacy_policy()}</div>
		</div>
	</Anchor>
	<Anchor plain {newTab} href={localizeHref('/terms')}>
		<div class="link">
			<Description height="1.15em" width="1.15em" aria-hidden="true" />
			<div>{m.terms_of_service()}</div>
		</div>
	</Anchor>
	{#if community}
		<Anchor plain href="https://join.slack.com/t/fuiz/shared_invite/zt-2enihgtpy-C1KxJ96pEQN707msi~vNRg">
			<div class="link">
				<Bubbles height="1.15em" width="1.15em" aria-hidden="true" />
				<!-- i18n-ignore -->
				<div>Slack</div>
			</div>
		</Anchor>
	{/if}
	<div class="switchers">
		<LanguageSwitcher id="footer" up={true} />
		<DarkModeSwitcher />
	</div>
</div>

<style>
	.footer {
		text-align: center;
		width: 100%;
		box-sizing: border-box;
		padding: 8px;
		display: flex;
		align-items: center;
		gap: 0.3em 0.9em;
		justify-content: center;
		flex-wrap: wrap;
	}

	/* One item, so a wrap never leaves the theme button alone on a line. */
	.switchers {
		display: inline-flex;
		align-items: center;
		gap: 0.2em;
		--icon-pad: 0.35em;
	}

	/* On a phone the links wrap into rows of their own, and the switchers sit below them. */
	@media (max-width: 30em) {
		.switchers {
			flex-basis: 100%;
			justify-content: center;
		}

		.link {
			padding-block: 0.2em;
		}
	}

	.link {
		font-size: 0.8em;
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
	}
</style>
