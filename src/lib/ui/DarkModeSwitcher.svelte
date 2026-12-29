<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import IconButton from '$lib/ui/IconButton.svelte';
	import { theme } from '$lib/ui/theme.svelte';
	import DarkModeOutline from '~icons/material-symbols/dark-mode-outline';
	import LightModeOutline from '~icons/material-symbols/light-mode-outline';

	let dark = $derived(theme.current === 'dark');
</script>

<!-- The server can't know the device's theme, so both icons are there and the styles, which
     do know, pick one: it is right before the page has started too. -->
<IconButton
	alt={dark ? m.switch_light() : m.switch_dark()}
	onclick={() => (theme.current = dark ? 'light' : 'dark')}
>
	<span class="sun"><LightModeOutline /></span>
	<span class="moon"><DarkModeOutline /></span>
</IconButton>

<style>
	.sun {
		display: contents;
	}

	.moon {
		display: none;
	}

	@media (prefers-color-scheme: dark) {
		.sun {
			display: none;
		}

		.moon {
			display: contents;
		}
	}

	:global(html[data-theme='light']) .sun,
	:global(html[data-theme='dark']) .moon {
		display: contents;
	}

	:global(html[data-theme='light']) .moon,
	:global(html[data-theme='dark']) .sun {
		display: none;
	}
</style>
