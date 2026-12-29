<script lang="ts">
	import { getContext, tick, untrack } from 'svelte';
	import { cubicOut } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';
	import { MediaQuery } from 'svelte/reactivity';
	import { fly } from 'svelte/transition';
	import { env } from '$env/dynamic/public';
	import bee3 from '$lib/assets/music/bee3.mp3';
	import { copyText } from '$lib/clientOnly';
	import MorePlaces from '$lib/game/MorePlaces.svelte';
	import PlayersList from '$lib/game/PlayersList.svelte';
	import QrCode from '$lib/game/QRCode.svelte';
	import TeamsList from '$lib/game/TeamsList.svelte';
	import { musicWasOn, rememberMusic } from '$lib/gameOptions';
	import Fullscreen from '$lib/layout/Fullscreen.svelte';
	import NiceBackground from '$lib/layout/NiceBackground.svelte';
	import Audio from '$lib/media/Audio.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';
	import {
		type BindableGameInfo,
		HOST_TEAM_ROSTERS,
		type HostTeamRosters
	} from '$lib/question-types/host/types';
	import CopyOutcome from '$lib/ui/CopyOutcome.svelte';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import StatedIconButton from '$lib/ui/StatedIconButton.svelte';
	import { shrinkToFit } from '$lib/ui/shrinkToFit';
	import Groups3Outline from '~icons/material-symbols/groups-3-outline';
	import LockOpenRightOutline from '~icons/material-symbols/lock-open-right-outline';
	import LockOutline from '~icons/material-symbols/lock-outline';
	import PersonOutline from '~icons/material-symbols/person-outline';
	import VolumeOffOutline from '~icons/material-symbols/volume-off-outline';
	import VolumeUpOutline from '~icons/material-symbols/volume-up-outline';

	let {
		code,
		players: reported,
		bindableGameInfo = $bindable(),
		nextDisabled = false,
		onnext,
		onlock,
		onkick
	}: {
		code: string;
		players: string[];
		bindableGameInfo: BindableGameInfo;
		nextDisabled?: boolean;
		onnext?: () => void;
		onlock?: (locked: boolean) => void;
		onkick?: (name: string) => void;
	} = $props();

	if (!musicWasOn()) bindableGameInfo.volumeOn = false;

	// A phone that drops off and comes back before the server has noticed is reported twice.
	const players = $derived([...new Set(reported)]);

	/** The address to type, in parts so that a narrow screen breaks it between them. */
	let joinUrl = $derived((env.PUBLIC_DISPLAY_PLAY_URL + localizeHref('/play')).split('/'));

	let actualUrl = $derived(env.PUBLIC_PLAY_URL + localizeHref('/play?code=' + code));

	// Undefined outside a live game (the component gallery), where there is no
	// socket to ask and the control simply does not appear. Gated on `formed`
	// as well, because this same screen serves the lobby, before any team exists.
	const teamRosters = getContext<HostTeamRosters | undefined>(HOST_TEAM_ROSTERS);
	const showingTeams = $derived(teamRosters?.enabled === true && teamRosters.formed);
	/** The same button is pressed twice in a team game: to make the teams, and then to start. */
	const formsTeams = $derived(teamRosters?.enabled === true && !teamRosters.formed);

	// `players` holds team names once teams form. The rosters carry the same
	// teams with their members, so prefer them and fall back to bare names for
	// the moment before the first reply lands.
	const displayedTeams = $derived(
		teamRosters?.list?.length ? teamRosters.list : players.map((name) => ({ name, members: [] }))
	);

	// Who the count is of: a team that formed late is only in the rosters.
	const count = $derived(showingTeams ? displayedTeams.length : players.length);

	/** What a screen reader hears of the count. Not each new one: a class joins in a rush. */
	let spokenCount = $state('');
	const SPOKEN_EVERY_MS = 3000;
	let spokenAt = Number.NEGATIVE_INFINITY;

	$effect(() => {
		if (count === 0) {
			spokenCount = '';
			return;
		}
		const said = `${showingTeams ? m.teams() : m.number_of_players()}: ${count}`;
		const timer = setTimeout(
			() => {
				spokenAt = performance.now();
				spokenCount = said;
			},
			Math.max(0, spokenAt + SPOKEN_EVERY_MS - performance.now())
		);
		return () => clearTimeout(timer);
	});

	// The button that forms the teams stays in place to start the quiz, so the second press
	// of a double click would skip the teams before anyone had read them.
	const TEAMS_SHOWN_MS = 1000;
	let formedAt = Number.NEGATIVE_INFINITY;

	$effect.pre(() => {
		if (showingTeams) formedAt = performance.now();
	});

	function start() {
		if (performance.now() - formedAt < TEAMS_SHOWN_MS) return;
		onnext?.();
	}

	// Without motion, the screen still changes, just at once.
	const motion = $derived(prefersReducedMotion.current ? 0 : 1);

	/**
	 * What the lobby is about as it fills. Empty, it is about getting in: the
	 * way to join takes the middle of the screen. With a few players it is
	 * about who is here: the join block moves up into a header and the names
	 * take the stage, large. A group still fills the middle of the screen, a
	 * size down. With a crowd it is about the crowd: the count leads, and the
	 * names pack into a dense wall, the newest along the top; past what fits,
	 * a button says how many more there are and brings them onto the page. Once
	 * teams form, the same screen shows their rosters.
	 */
	type Stage = 'empty' | 'few' | 'group' | 'many' | 'rosters';

	/** Up to this many players, each name is shown large. */
	const FEW = 12;
	/** Up to this many, the names still fill the middle of the screen, a size down. */
	const GROUP = 30;
	/** In a crowd, no more names than this are drawn until the host asks for all of
	 *  them; far fewer ever fit. */
	const DRAWN = 150;
	const nextStage: Stage = $derived(
		showingTeams
			? 'rosters'
			: players.length === 0
				? 'empty'
				: players.length <= FEW
					? 'few'
					: players.length <= GROUP
						? 'group'
						: 'many'
	);

	// The players' names as the lobby last showed them. When teams form,
	// `players` turns into the team names at once; the lobby holds on to the
	// players until the switch to the rosters takes over, so the room can
	// watch their names sort into teams.
	let lobbyNames = $state(untrack(() => players));

	/** In a crowd, how long the names stay where they are before the next ones join them: laying
	 *  out a full wall anew for each of a whole school joining at once would freeze the screen. */
	const STEADY_MS = 400;
	let movedAt = Number.NEGATIVE_INFINITY;
	/** Those in the game, while they wait to be shown. */
	let waiting: string[] | undefined;

	$effect.pre(() => {
		const show = (names: string[]) => {
			waiting = undefined;
			movedAt = performance.now();
			lobbyNames = names;
		};
		if (showingTeams) {
			if (waiting) show(waiting);
			return;
		}
		const wait = players.length > GROUP ? movedAt + STEADY_MS - performance.now() : 0;
		if (wait <= 0) {
			show(players);
			return;
		}
		const names = players;
		waiting = names;
		const timer = setTimeout(() => show(names), wait);
		return () => clearTimeout(timer);
	});

	// Who is on which team comes in a reply just after the teams form. The
	// switch waits for it, so there are cards for the names to go to, but not
	// for long: without it, the rosters simply fade in.
	let rostersLate = $state(false);

	$effect(() => {
		if (!showingTeams || teamRosters?.list?.length) return;
		const timer = setTimeout(() => {
			rostersLate = true;
		}, 1500);
		return () => clearTimeout(timer);
	});

	// The stage the screen shows. It follows the players, but through a view
	// transition, so each part of the screen glides from where it was to where
	// the new stage puts it rather than jumping there. The browser still runs
	// the update of a transition a newer one cut short, possibly after the
	// newer one's, so each update takes the stage as it stands when it runs.
	let stage = $state<Stage>(untrack(() => nextStage));

	$effect(() => {
		const from = untrack(() => stage);
		if (nextStage === from) return;
		const sorting = nextStage === 'rosters';
		if (sorting && !teamRosters?.list?.length && !rostersLate) return;
		if (!motion || !document.startViewTransition) {
			stage = nextStage;
			return;
		}
		const paired = sorting ? pairNames() : undefined;
		const transition = document.startViewTransition(async () => {
			stage = nextStage;
			await tick();
			if (paired) paired.arrive();
		});
		// A newer change cuts this one short, as when several players join at
		// once; the screen still updates, so being skipped is no error.
		transition.ready.catch(() => {});
		if (paired) transition.finished.finally(paired.release);
	});

	// As the teams form, each player's tag in the lobby and their name on
	// their team's card share a view-transition name, so the browser glides
	// every name from where it sat into its team, while the cards fade in
	// round them.
	function pairNames() {
		const ids = new Map(untrack(() => lobbyNames).map((name, i) => [name, `lobby-name-${i}`]));
		const named: HTMLElement[] = [];
		const name = (element: HTMLElement, id: string | undefined) => {
			if (!id) return;
			element.style.setProperty('view-transition-name', id);
			element.style.setProperty('view-transition-class', 'lobby-name');
			named.push(element);
		};
		for (const tag of names?.querySelectorAll<HTMLElement>('[data-name]') ?? []) {
			name(tag, ids.get(tag.dataset.name ?? ''));
		}
		return {
			arrive() {
				for (const member of document.querySelectorAll<HTMLElement>('.lobby .member')) {
					name(member, ids.get(member.querySelector('bdi')?.textContent ?? ''));
				}
			},
			release() {
				for (const element of named) {
					element.style.removeProperty('view-transition-name');
					element.style.removeProperty('view-transition-class');
				}
			}
		};
	}

	/** Whether the host has asked for the whole crowd. */
	let open = $state(false);
	const setOpen = (value: boolean) => {
		open = value;
	};

	const shownPlayers = $derived(stage === 'many' && !open ? lobbyNames.slice(-DRAWN) : lobbyNames);

	let names = $state<HTMLElement>();

	/** How many of a crowd's names are in rows that fit, and how tall those rows are. */
	let wall = $state<{ names: number; height: number }>();

	const more = $derived(stage === 'many' && wall ? lobbyNames.length - wall.names : 0);

	// Where each name sat just before the players changed, and in which stage,
	// taken before the screen updates.
	let placed = new Map<string, DOMRect>();
	let placedStage: string | undefined;

	$effect.pre(() => {
		void shownPlayers;
		if (!names) return;
		placedStage = [...(names.closest('.lobby')?.classList ?? [])].find((c) =>
			['few', 'group', 'many', 'rosters'].includes(c)
		);
		placed = new Map(
			[...names.querySelectorAll<HTMLElement>('[data-name]')].map((tag) => [
				tag.dataset.name ?? '',
				tag.getBoundingClientRect()
			])
		);
	});

	// When someone joins or leaves, the names already there glide from where
	// they were to where they end up, the refit below included, rather than
	// jump; in a crowd that is the top row, and the wall stepping down a row
	// when a new one starts. Each glide starts from where the name is seen, so
	// a quick run of joins flows on. Not across a change of stage, which glides
	// on its own.
	function glide(node: HTMLElement) {
		if (!motion || placedStage !== stage) return;
		for (const tag of node.querySelectorAll<HTMLElement>('[data-name]')) {
			const from = placed.get(tag.dataset.name ?? '');
			if (!from) continue;
			const to = tag.getBoundingClientRect();
			const dx = from.left - to.left;
			const dy = from.top - to.top;
			const sx = from.width / to.width;
			const sy = from.height / to.height;
			if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 && Math.abs(sx - 1) < 0.01) continue;
			tag.animate(
				[
					{
						transformOrigin: 'top left',
						transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`
					},
					{ transformOrigin: 'top left', transform: 'none' }
				],
				{ duration: 250, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' }
			);
		}
	}

	// A name leaving shrinks away where it stands, but would hold its place in
	// the rows until it is gone, and the rest would then jump to close the gap.
	// Lifted out of the rows at once, it shrinks on top while the rest glide
	// together under it. Someone back before their name is gone gets it back in the rows.
	function liftLeaving(node: HTMLElement) {
		const here = new Set(shownPlayers);
		for (const tag of node.querySelectorAll<HTMLElement>('[data-name]')) {
			if (here.has(tag.dataset.name ?? '')) {
				for (const lifted of ['position', 'left', 'top', 'width', 'margin']) {
					tag.style.removeProperty(lifted);
				}
				continue;
			}
			const { offsetLeft, offsetTop, offsetWidth } = tag;
			tag.style.position = 'absolute';
			tag.style.left = `${offsetLeft}px`;
			tag.style.top = `${offsetTop}px`;
			tag.style.width = `${offsetWidth}px`;
			tag.style.margin = '0';
		}
	}

	/** How small the teams' cards get to fit on the screen, and how large they are when too
	 *  many do not fit even then. */
	const SMALLEST_TEAMS = 0.4;
	const ALL_TEAMS_TOO_MANY = 0.65;

	// A phone is scrolled anyway, and at the smallest size its cards could hardly be read.
	const phone = new MediaQuery('width < 480px');
	const smallestTeams = $derived(phone.current ? ALL_TEAMS_TOO_MANY : SMALLEST_TEAMS);

	/** The smallest a name is drawn, in pixels. */
	const SMALLEST_TEXT = 12;

	/** How far a crowd's names step down before the rest wait behind a button, in twentieths. */
	const SMALLEST_IN_CROWD = 11;

	/** The height the button under a crowd takes, in ems. */
	const BUTTON_ROOM = 3;

	/** The size the names had when they last fitted, in twentieths. */
	let fitted = 20;

	// No one can scroll a projector. When the names outgrow the space under the
	// header, which differs from screen to screen, they step down in size until
	// they fit, as they join and as the screen resizes. A crowd's names stay big
	// enough to read, and the rows that don't fit wait behind the button.
	function fitNames(node: HTMLElement) {
		void shownPlayers.length;
		void open;
		const area = node.parentElement;
		if (!area) return;
		const crowd = stage === 'many';
		// Even where all that are drawn fit, the button has to say that there are more.
		const undrawn = shownPlayers.length < lobbyNames.length;
		const roomAboveButton = () =>
			area.clientHeight - BUTTON_ROOM * parseFloat(getComputedStyle(area).fontSize);
		// Measured from the names' places on the page, which their animations
		// don't move, unlike the scroll height a popping or gliding name stretches.
		const fits = () => {
			const bottom = Math.max(
				0,
				...[...node.children].map((tag) =>
					tag instanceof HTMLElement ? tag.offsetTop + tag.offsetHeight : 0
				)
			);
			const room = undrawn ? roomAboveButton() : area.clientHeight;
			return bottom + parseFloat(getComputedStyle(node).paddingBottom) <= room + 1;
		};
		const fit = () => {
			// In steps of a twentieth, down to half size, or to the smallest text that can
			// still be read. On a small phone the rest of the names then scroll.
			node.style.setProperty('--fit', '1');
			const readable = (SMALLEST_TEXT / parseFloat(getComputedStyle(node).fontSize)) * 20;
			const smallest = Math.min(20, Math.max(crowd ? SMALLEST_IN_CROWD : 10, Math.ceil(readable)));
			// From the size they had, as each size tried lays out every name again and one more
			// or less seldom changes it
			const fitsAt = (steps: number) => {
				node.style.setProperty('--fit', String(steps / 20));
				return fits();
			};
			let steps = Math.max(smallest, fitted);
			let whole = fitsAt(steps);
			if (whole) {
				while (steps < 20 && fitsAt(steps + 1)) steps++;
			} else {
				while (steps > smallest && !whole) whole = fitsAt(--steps);
			}
			node.style.setProperty('--fit', String(steps / 20));
			fitted = steps;
			// Also once it is no longer a crowd, to show the names that waited behind the button
			fitRows(whole || !crowd);
		};
		// Keeps the rows that fit above the button, and hides the rest.
		const fitRows = (whole: boolean) => {
			const tags = [...node.querySelectorAll<HTMLElement>('[data-name]')].filter(
				(tag) => tag.style.position !== 'absolute'
			);
			const room = whole || open ? Infinity : roomAboveButton();
			let names = 0;
			let height = 0;
			for (const tag of tags) {
				const bottom = tag.offsetTop + tag.offsetHeight;
				const shown = bottom <= room;
				tag.style.visibility = shown ? '' : 'hidden';
				if (!shown) continue;
				names++;
				height = Math.max(height, bottom);
			}
			wall = whole && !undrawn ? undefined : { names: open ? 0 : names, height };
		};
		// Once the joining name is on the page, and any leaving one is out of
		// the rows: fit, then glide to where the names end up. A resize only
		// refits; no one came or went, so nothing glides.
		let current = true;
		tick().then(() => {
			if (!current) return;
			liftLeaving(node);
			fit();
			glide(node);
		});
		// It also reports the size the area starts with, which the names were just fitted to
		let size = `${area.clientWidth} ${area.clientHeight}`;
		const observer = new ResizeObserver(() => {
			const now = `${area.clientWidth} ${area.clientHeight}`;
			if (now === size) return;
			size = now;
			fit();
		});
		observer.observe(area);
		return () => {
			current = false;
			observer.disconnect();
		};
	}

	// Kept current while the screen is up: a member dropping raises no event, so
	// without this the roster silently rots in front of the room.
	$effect(() => {
		if (!showingTeams) return;
		teamRosters?.request();
		const id = setInterval(() => teamRosters?.request(), 4000);
		return () => clearInterval(id);
	});

	let outcome = $state<CopyOutcome>();
	let copyButton = $state<HTMLButtonElement>();
</script>

<Audio audioUrl={bee3} volumeOn={bindableGameInfo.volumeOn} />
<main class="container">
	<!-- The background sits behind the header too, so the waiting room reads as one surface. -->
	<NiceBackground>
		<div class={['lobby', stage, { open: open && more > 0 }]}>
			<h1 class="join-info" data-spoken>
				{m.join_at()}
				<span class="join-url" dir="ltr">{#each joinUrl as part, i (i)}{#if i > 0}/<wbr />{/if}{part}{/each}</span>
			</h1>
			<div class="code-block">
				<button
					class="code-button"
					bind:this={copyButton}
					onclick={async () => outcome?.show(await copyText(actualUrl))}
					title={m.copy_clipboard()}
					data-spoken
				>
					<span class="code-label">{m.game_code()}</span>
					<span class="code-value" aria-hidden="true">{code}</span>
					<!-- Digit by digit, or it is read as one large number -->
					<span class="for-screen-readers">{[...code].join(' ')}</span>
				</button>
				<CopyOutcome bind:this={outcome} source={copyButton} />
				<QrCode url={actualUrl} smallSize="var(--qr-size)">
					<div class="scan-url" dir="auto">{m.join_at()} <bdi><b>{joinUrl.join('/')}</b></bdi></div>
					<div class="scan-code">{code}</div>
				</QrCode>
			</div>
			<div class="start-button" data-next>
				<FancyButton onclick={start} disabled={nextDisabled}>
					<div class="start-label">{formsTeams ? m.make_teams() : m.start()}</div>
				</FancyButton>
			</div>
			<div class="controls">
				<div class="player-count">
					{#if showingTeams}
						<Groups3Outline title={m.team_rosters()} />
					{:else}
						<PersonOutline title={m.number_of_players()} />
					{/if}
					<!-- Each new count rolls up into place. -->
					<span class="count">
						{#key count}
							<span in:fly={{ y: '0.6em', duration: 250 * motion, easing: cubicOut }}>
								{count}
							</span>
						{/key}
					</span>
					<span class="for-screen-readers" data-spoken>{spokenCount}</span>
				</div>
				<!-- Before anyone is in, the line under the code says so. -->
				{#if bindableGameInfo.locked && stage !== 'empty'}
					<div class="locked" data-spoken>{m.joining_locked()}</div>
				{/if}
				<StatedIconButton
					icons={[
						{ component: LockOpenRightOutline, alt: m.lock_game() },
						{ component: LockOutline, alt: m.unlock_game() }
					]}
					bind:state={bindableGameInfo.locked}
					onchange={onlock}
				/>
				<StatedIconButton
					icons={[
						{ component: VolumeOffOutline, alt: m.turn_on_music() },
						{ component: VolumeUpOutline, alt: m.mute_music() }
					]}
					bind:state={bindableGameInfo.volumeOn}
					onchange={rememberMusic}
				/>
				<!-- The whole page, not this screen, which is gone once the quiz starts. -->
				<Fullscreen />
			</div>
			<div class="players-area">
				{#if stage === 'rosters'}
					<div class="players" {@attach shrinkToFit(smallestTeams, ALL_TEAMS_TOO_MANY)}>
						<div class="names">
							<TeamsList teams={displayedTeams} />
						</div>
					</div>
				{:else if stage === 'empty'}
					<div class={['waiting', { shut: bindableGameInfo.locked }]} data-spoken>
						{bindableGameInfo.locked ? m.joining_locked() : m.waiting_for_players()}
					</div>
				{:else}
					<div
						class="players"
						style:height={more > 0 && !open ? `${wall?.height}px` : undefined}
						bind:this={names}
						{@attach fitNames}
					>
						<div class="names">
							<PlayersList
								players={shownPlayers.map((n) => [n, false])}
								exactCount={shownPlayers.length}
								{onkick}
							/>
						</div>
					</div>
					{#if more > 0}
						<div class="more"><MorePlaces count={more} bind:open={() => open, setOpen} /></div>
					{/if}
				{/if}
			</div>
		</div>
	</NiceBackground>
</main>

<style>
	/* Grows with the screen, as the slides do. */
	.container {
		height: 100%;
		/* Stays the screen's height however many players there are. */
		container-type: size;
		font-size: clamp(1em, min(1.5625vw, 2.78vh), 2.4em);
	}

	/* One grid for the whole lobby. Each stage arranges the same five parts
	   differently, and each part carries a view-transition name so it glides
	   to its new place when the stage changes. */
	.lobby {
		height: 100%;
		box-sizing: border-box;
		display: grid;
		/* The sides give way to the code block rather than push the screen wider. */
		grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
		gap: 0.4em 1em;
		padding: 0.6em 0.8em;
		/* What doesn't fit scrolls with the whole screen, like any page. */
		overflow: hidden auto;
	}

	.lobby.few,
	.lobby.group,
	.lobby.many,
	.lobby.rosters {
		grid-template-rows: auto auto 1fr;
		grid-template-areas:
			'join code start'
			'controls controls controls'
			'players players players';
	}

	/* The way in, centred and large, with a line under it saying who is awaited. */
	.lobby.empty {
		grid-template-columns: minmax(0, 1fr) auto;
		grid-template-rows: auto 1fr auto auto auto 1fr;
		grid-template-areas:
			'controls start'
			'. .'
			'join join'
			'code code'
			'players players'
			'. .';
	}

	.join-info {
		grid-area: join;
		align-self: center;
		justify-self: start;
		margin: 0;
		/* Starts where the picture of the player count under it does. */
		padding: 0.2em 0.1em;
		font-size: 1.5em;
		font-weight: inherit;
		view-transition-name: lobby-join;
	}

	.empty .join-info {
		justify-self: center;
		text-align: center;
		font-size: 2.4em;
	}

	/* On a line of its own before it is broken. */
	.join-url {
		display: inline-block;
		font-weight: bold;
		overflow-wrap: anywhere;
	}

	.code-block {
		grid-area: code;
		justify-self: center;
		align-self: center;
		display: flex;
		align-items: center;
		padding: 0.5em;
		padding-inline-start: 0.6em;
		gap: 0.6em;
		border-radius: 0.6em;
		background: var(--surface-container);
		view-transition-name: lobby-code;
		/* Until the crowd, the header has room, and late arrivals still need
		   to scan, so the QR code stays big. */
		--qr-size: min(15em, 28vh, 25vw);
	}

	/* Everything in the block is sized in its ems, the QR code included. */
	.empty .code-block {
		font-size: 1.6em;
	}

	/* A crowd, or teams once they form, need the room the QR code takes. */
	.many .code-block,
	.rosters .code-block {
		--qr-size: min(9em, 28vh, 25vw);
	}

	.code-button {
		font: inherit;
		color: inherit;
		appearance: none;
		border: none;
		background: none;
		cursor: pointer;
		text-align: start;
	}

	.code-label {
		display: block;
		font-size: 1.3em;
		font-weight: bold;
	}

	/* Under the enlarged QR code, for those who can't scan it. */
	.scan-url {
		max-width: min(88vw, 76vh);
		margin: 0 auto 0.3em;
		font-size: min(4vmin, 2.4rem);
		line-height: 1.2;
		overflow-wrap: anywhere;
	}

	.scan-code {
		padding-bottom: 0.25em;
		font-size: min(12vmin, 7rem);
		line-height: 1;
		text-transform: uppercase;
		font-weight: 800;
		font-family: var(--alternative-font);
	}

	.code-value {
		display: block;
		font-size: 4.5em;
		line-height: 1em;
		text-transform: uppercase;
		font-weight: 800;
		font-family: var(--alternative-font);
	}

	.start-button {
		grid-area: start;
		justify-self: end;
		align-self: center;
		font-size: 1.5em;
		view-transition-name: lobby-start;
	}

	.start-label {
		padding: 0 1em;
		font-family: var(--alternative-font);
	}

	.controls {
		grid-area: controls;
		display: flex;
		gap: 0.1em;
		--icon-pad: 0.25em;
		/* The last picture, not the room round it, ends where the button above it does. */
		margin-inline-end: -0.25em;
		align-items: center;
		view-transition-name: lobby-controls;
	}

	.player-count {
		flex: 1;
		display: flex;
		align-items: center;
		gap: 0.2em;
		font-weight: bold;
	}

	.locked {
		margin-inline-end: 0.3em;
		text-align: end;
		font-weight: bold;
		line-height: 1.2;
	}

	.for-screen-readers {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	/* The more have come, the more how many is the news. */
	.group .player-count,
	.rosters .player-count {
		font-size: 1.5em;
	}

	.many .player-count {
		font-size: 2em;
	}

	.count {
		display: inline-grid;
		overflow: hidden;
		font-variant-numeric: tabular-nums;
	}

	.count > * {
		grid-area: 1 / 1;
	}

	.players-area {
		grid-area: players;
		min-height: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: safe center;
		view-transition-name: lobby-players;
	}

	.waiting {
		margin-block: 0.4em 1em;
		font-size: 1.6em;
		text-align: center;
		color: var(--on-surface-variant);
	}

	.shut {
		color: inherit;
		font-weight: bold;
	}

	/* Positioned, so the fit measures the names from its own top. */
	.players {
		position: relative;
		flex: none;
		display: flex;
		justify-content: center;
		align-items: center;
		width: 100%;
		box-sizing: border-box;
		padding: 0.2em;
		font-size: 1.5em;
	}

	.names {
		display: flex;
		justify-content: center;
		align-items: center;
		align-content: center;
		flex-wrap: wrap;
		gap: 0.3em;
	}

	/* A few players: each name large, with room round it. */
	.few .players {
		max-width: 94%;
		font-size: calc(2.2em * var(--fit, 1));
	}

	.few .names {
		gap: 0.4em;
	}

	/* A group: still in the middle, a size down and wider. */
	.group .players {
		max-width: 94%;
		font-size: calc(1.5em * var(--fit, 1));
	}

	.group .names {
		gap: 0.35em;
	}

	/* Teams: their cards side by side across the screen, a size down when
	   there are too many for the room under the header. */
	.rosters .players {
		height: 100%;
		/* As wide as what is above them. */
		padding-inline: 0;
		align-items: safe center;
		font-size: calc(1.54em * var(--fit, 1));
	}

	.rosters .names {
		width: 100%;
	}

	/* A crowd: a dense wall across the screen, as many rows of it as fit. */
	.many .players-area {
		justify-content: flex-start;
		/* On a phone the parts above can take the whole screen. */
		min-height: 9em;
	}

	.many .players {
		align-items: flex-start;
		font-size: calc(1.5em * var(--fit, 1));
	}

	/* The rows behind the button take no room; ones on their way in or out still show. */
	.many:not(.open) .players {
		overflow: clip;
		overflow-clip-margin: 0.4em;
	}

	/* As tall as the room the fit leaves for it. */
	.more {
		flex: none;
		height: 3em;
		display: grid;
		place-items: center;
	}

	.open .more {
		padding-bottom: 1em;
	}

	/* Its rows stack from the bottom up, so the row still filling is the top
	   one: a join only moves that row, and the rest of the wall steps down
	   only when a new row starts. Each row runs backwards too, so the newest
	   name starts the top row and the wall reads newest first. At their own
	   height, so nothing stacks out of reach above the top. */
	.many .names {
		flex-direction: row-reverse;
		flex-wrap: wrap-reverse;
		gap: 0.25em;
	}

	:global(
		::view-transition-group(lobby-join),
		::view-transition-group(lobby-code),
		::view-transition-group(lobby-start),
		::view-transition-group(lobby-controls),
		::view-transition-group(lobby-players)
	) {
		animation-duration: 450ms;
		animation-timing-function: var(--ease-out);
	}

	/* The names sorting into their teams take a little longer than the rest,
	   so they are still on their way as the cards settle round them. */
	:global(::view-transition-group(*.lobby-name)) {
		animation-duration: 650ms;
		animation-timing-function: var(--ease-out);
	}

	/* Between a phone and a wide screen, the code block with its QR code
	   leaves too little room beside it for the way in and Start, so with
	   players in, it takes a row of its own under them. */
	@media (700px < width < 1200px), (480px <= width <= 700px) and (height <= 480px) {
		.lobby.few,
		.lobby.group,
		.lobby.many,
		.lobby.rosters {
			grid-template-columns: minmax(0, 1fr) auto;
			grid-template-rows: auto auto auto 1fr;
			grid-template-areas:
				'join start'
				'code code'
				'controls controls'
				'players players';
		}
	}

	/* Once teams form, everyone is in: a small code fits beside the rest, and leaves the
	   teams the row it took. */
	@media (700px < width < 1200px) {
		.lobby.rosters {
			grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
			grid-template-rows: auto auto 1fr;
			grid-template-areas:
				'join code start'
				'controls controls controls'
				'players players players';
		}

		.lobby.rosters .code-block {
			font-size: 0.6em;
		}
	}

	/* So does a phone held sideways, which has no height for that row at any time. */
	@media (700px < width < 1200px) and (height <= 480px) {
		.lobby.few,
		.lobby.group,
		.lobby.many {
			grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
			grid-template-rows: auto auto 1fr;
			grid-template-areas:
				'join code start'
				'controls controls controls'
				'players players players';
		}

		.lobby:is(.few, .group, .many) .code-block {
			font-size: 0.6em;
		}

		.lobby:is(.few, .group, .many) .join-info {
			font-size: 1.1em;
		}
	}

	@media (700px < width < 900px) {
		.lobby.rosters .join-info {
			font-size: 1.1em;
		}
	}

	/* On a phone held sideways, empty, everything is on screen without scrolling. */
	@media (height <= 480px) {
		.empty .join-info {
			font-size: 1.5em;
		}

		.empty .code-block {
			font-size: 1em;
			--qr-size: 38vh;
		}

		.waiting {
			margin-block: 0.2em;
			font-size: 1.2em;
		}
	}

	@media (width <= 700px) and (height <= 480px) {
		.lobby {
			gap: 0.2em 1em;
			padding-block: 0.3em;
		}

		.start-button {
			font-size: 1.1em;
		}

		.lobby:not(.empty) .code-block {
			font-size: 0.6em;
		}
	}

	/* On a narrow screen the parts stack in one column. */
	@media (width < 480px), (width <= 700px) and (height > 480px) {
		.lobby,
		.lobby.empty {
			grid-template-columns: minmax(0, 1fr);
			gap: 0.5em;
			padding: 0.4em;
		}

		/* Room for a finger. */
		.controls {
			--icon-pad: 0.45em;
			flex-wrap: wrap;
		}

		/* Beside the buttons it would be a tall column of single words. */
		.locked {
			order: 1;
			flex-basis: 100%;
			margin-inline-end: 0.25em;
			text-align: center;
		}

		.lobby.few,
		.lobby.group,
		.lobby.many,
		.lobby.rosters {
			grid-template-rows: auto auto auto auto 1fr;
			grid-template-areas: 'join' 'code' 'start' 'controls' 'players';
		}

		.lobby.empty {
			grid-template-rows: auto 1fr auto auto auto auto 1fr;
			grid-template-areas: 'controls' '.' 'join' 'code' 'start' 'players' '.';
		}

		.join-info,
		.empty .join-info {
			justify-self: center;
			text-align: center;
			font-size: min(1.3em, 7vw);
		}

		.code-block,
		.empty .code-block {
			justify-self: stretch;
			justify-content: space-between;
			font-size: 1em;
		}

		/* Empty, there is height to spare: the QR code goes above the code, as
		   wide as the screen allows. */
		.empty .code-block {
			flex-direction: column-reverse;
			--qr-size: min(70vw, 32vh);
		}

		.code-value {
			font-size: min(3em, 15vw);
		}

		/* A short phone keeps the line at the bottom on the screen. */
		@media (height < 700px) {
			.empty .code-block {
				--qr-size: min(70vw, 24vh);
			}
		}

		.start-button {
			justify-self: stretch;
			text-align: center;
		}

		.players,
		.waiting {
			font-size: 1.2em;
		}

		.few .players {
			font-size: calc(1.2em * var(--fit, 1));
		}

		.group .players {
			font-size: calc(1.1em * var(--fit, 1));
		}

		.many .players {
			font-size: calc(1.2em * var(--fit, 1));
		}
	}
</style>
