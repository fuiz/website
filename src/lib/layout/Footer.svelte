<script lang="ts">
	import { page } from '$app/state';
	import Anchor from '$lib/navigation/Anchor.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';
	import DarkModeSwitcher from '$lib/ui/DarkModeSwitcher.svelte';
	import LanguageSwitcher from '$lib/ui/LanguageSwitcher.svelte';
	import Balance from '~icons/material-symbols/balance';
	import Description from '~icons/material-symbols/description';
	import Diversity1 from '~icons/material-symbols/diversity-1';
	import Policy from '~icons/material-symbols/policy';

	// Leaving these would lose a game, its results or a filled-in form.
	let newTab = $derived(/\/(host|play|publish)(\/|$)/.test(page.route.id ?? ''));
</script>

<div class="footer">
	<Anchor plain {newTab} href={localizeHref('/credits')}>
		<div class="link">
			<Diversity1 height="1em" width="1em" aria-hidden="true" />
			<div>{m.community()}</div>
		</div>
	</Anchor>
	<Anchor plain href="https://gitlab.com/fuiz/website">
		<div class="link">
			<Balance height="1em" width="1em" aria-hidden="true" />
			<!-- i18n-ignore -->
			<div>GNU AGPLv3</div>
		</div>
	</Anchor>
	<Anchor plain {newTab} href={localizeHref('/privacy')}>
		<div class="link">
			<Policy height="1em" width="1em" aria-hidden="true" />
			<div>{m.privacy_policy()}</div>
		</div>
	</Anchor>
	<Anchor plain {newTab} href={localizeHref('/terms')}>
		<div class="link">
			<Description height="1em" width="1em" aria-hidden="true" />
			<div>{m.terms_of_service()}</div>
		</div>
	</Anchor>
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
