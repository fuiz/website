<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { cubicOut } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';
	import { MediaQuery } from 'svelte/reactivity';
	import { fly } from 'svelte/transition';
	import { env } from '$env/dynamic/public';
	import { carryOver } from '$lib/animation/carryOver.svelte';
	import { leave } from '$lib/animation/leave';
	import bee3 from '$lib/assets/music/bee3.mp3';
	import { copyText } from '$lib/browser/copyText';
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
	import EndDialog from '$lib/question-types/common/host/EndDialog.svelte';
	import { type BindableGameInfo, getHostTeamRosters } from '$lib/question-types/common/host/types';
	import CopyOutcome from '$lib/ui/CopyOutcome.svelte';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import IconButton from '$lib/ui/IconButton.svelte';
	import StatedIconButton from '$lib/ui/StatedIconButton.svelte';
	import { shrinkToFit } from '$lib/ui/shrinkToFit';
	import Close from '~icons/ui/close';
	import LockOutline from '~icons/ui/locked';
	import PersonOutline from '~icons/ui/person';
	import PlayArrow from '~icons/ui/play';
	import VolumeOffOutline from '~icons/ui/sound-off';
	import VolumeUpOutline from '~icons/ui/sound-on';
	import Groups3Outline from '~icons/ui/team-list';
	import LockOpenRightOutline from '~icons/ui/unlocked';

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
	/** In letters, of the parts it can be broken between, each with its slash */
	let longestPart = $derived(Math.max(...joinUrl.map((part) => part.length + 1)));

	let actualUrl = $derived(env.PUBLIC_PLAY_URL + localizeHref('/play?code=' + code));

	// Undefined outside a live game (the component gallery), where there is no
	// socket to ask and the control simply does not appear. Gated on `formed`
	// as well, because this same screen serves the lobby, before any team exists.
	const teamRosters = getHostTeamRosters();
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
	/** How many more may come before the oldest are left out, all at once: the rows are laid out
	 *  from the oldest up, so each one left out moves every other name. */
	const DRAWN_SPARE = 50;
	const stageFor = (count: number): Stage =>
		count === 0 ? 'empty' : count <= FEW ? 'few' : count <= GROUP ? 'group' : 'many';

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
	// for long, nor when the page is loaded with the teams already there.
	let rostersLate = $state(untrack(() => showingTeams));

	$effect(() => {
		if (!showingTeams || teamRosters?.list?.length) return;
		const timer = setTimeout(() => {
			rostersLate = true;
		}, 1500);
		return () => clearTimeout(timer);
	});

	const stage: Stage = $derived(
		showingTeams && (teamRosters?.list?.length || rostersLate)
			? 'rosters'
			: stageFor(lobbyNames.length)
	);

	// Each part of the screen glides from where it was to where the new stage puts it. Nothing
	// waits for it, so the lobby can be used meanwhile, and a next change carries on from there.
	let lobby = $state<HTMLElement>();
	carryOver(
		() => stage,
		() => 'lobby',
		() => lobby
	);

	/** Whether the host has asked for the whole crowd. */
	let open = $state(false);
	const setOpen = (value: boolean) => {
		open = value;
	};

	const undrawn = $derived(
		stage === 'many' && !open && lobbyNames.length > DRAWN
			? Math.floor((lobbyNames.length - DRAWN) / DRAWN_SPARE) * DRAWN_SPARE
			: 0
	);
	const shownPlayers = $derived(lobbyNames.slice(undrawn));

	let names = $state<HTMLElement>();

	/** How many of a crowd's names are in rows that fit, and how tall those rows are. */
	let wall = $state<{ names: number; height: number }>();

	const more = $derived(stage === 'many' && wall ? lobbyNames.length - wall.names : 0);

	// Where each name sat just before the players or the stage changed, taken before the
	// screen updates.
	let placed = new Map<string, DOMRect>();
	let placedStage: Stage | undefined;
	let drawnStage: Stage | undefined;
	let codeBack = $state<HTMLElement>();
	let codeWas: DOMRect | undefined;

	$effect.pre(() => {
		void shownPlayers;
		placedStage = drawnStage;
		drawnStage = stage;
		const [card, node] = untrack(() => [codeBack, names]);
		codeWas = placedStage === stage ? undefined : card?.getBoundingClientRect();
		placed = new Map(
			[...(node?.querySelectorAll<HTMLElement>('[data-name]') ?? [])].map((tag) => [
				tag.dataset.name ?? '',
				tag.getBoundingClientRect()
			])
		);
	});

	const EASE = 'cubic-bezier(0.2, 0.7, 0.2, 1)';

	/** Moves something from where it was seen to where it is now. */
	function glideFrom(element: HTMLElement, from: DOMRect, to: DOMRect, duration = 300) {
		const [dx, dy] = [from.left - to.left, from.top - to.top];
		const [sx, sy] = [from.width / to.width, from.height / to.height];
		if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 && Math.abs(sx - 1) < 0.01) return;
		element.animate(
			[
				{
					transformOrigin: 'top left',
					transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`
				},
				{ transformOrigin: 'top left', transform: 'none' }
			],
			{ duration, easing: EASE }
		);
	}

	// What is on the code's card is carried over by itself, so the card behind it can change
	// its shape without squeezing it.
	$effect(() => {
		void stage;
		if (!motion || document.hidden || !codeWas || !codeBack) return;
		glideFrom(codeBack, codeWas, codeBack.getBoundingClientRect(), 380);
	});

	// When someone joins or leaves, the names already there glide from where
	// they were to where they end up, the refit below included, rather than
	// jump; in a crowd that is the top row, and the wall stepping down a row
	// when a new one starts. Each glide starts from where the name is seen, so
	// a quick run of joins flows on. In a crowd, a name that lands at the other
	// end of another row fades in there, as it would cross all the others.
	function glide(node: HTMLElement) {
		if (!motion || document.hidden || placedStage === undefined) return;
		const isNew = placedStage === 'empty';
		// A crowd is laid out the other way round
		if (isNew || (placedStage === 'many') !== (stage === 'many')) {
			node.animate({ opacity: [0, 1] }, { duration: 220, easing: EASE });
			if (!isNew) return;
			node.animate({ transform: ['scale(0.9)', 'none'] }, { duration: 220, easing: EASE });
			return;
		}
		// Measured before any is moved, or each would be laid out anew after the last
		const moves = [...node.querySelectorAll<HTMLElement>('[data-name]')].flatMap((tag) => {
			const from = placed.get(tag.dataset.name ?? '');
			return from && tag.style.visibility !== 'hidden'
				? [{ tag, from, to: tag.getBoundingClientRect() }]
				: [];
		});
		const across = stage === 'many' ? node.clientWidth / 4 : Infinity;
		for (const { tag, from, to } of moves) {
			const isOtherRow = Math.abs(from.top - to.top) > to.height / 2;
			if (isOtherRow && Math.abs(from.left - to.left) > across) {
				tag.animate({ opacity: [0, 1] }, { duration: 220, easing: EASE });
			} else {
				glideFrom(tag, from, to);
			}
		}
	}

	/** How tall a name of one line is, in ems. */
	const LINE_OF_NAME = 1.85;

	// As the teams form, every name goes from where it sat in the lobby into its team, while the
	// cards come up round them. They take a little longer than the rest, for the room to follow.
	// On a narrow card a name may break, so it is sized by its text rather than its box.
	function sortIntoTeams(node: HTMLElement) {
		const from = untrack(() => new Map(placed));
		// Once the cards have been fitted to the screen
		tick().then(() => {
			if (!prefersReducedMotion.current && !document.hidden) {
				const moves = [...node.querySelectorAll<HTMLElement>('.member')].flatMap((member) => {
					const was = from.get(member.querySelector('bdi')?.textContent ?? '');
					return was?.width ? [{ member, was, to: member.getBoundingClientRect() }] : [];
				});
				for (const { member, was, to } of moves) {
					const lineHeight = LINE_OF_NAME * parseFloat(getComputedStyle(member).fontSize);
					const size = was.height / lineHeight;
					const [width, height] = [to.width * size, to.height * size];
					const [x, y] = [was.left + was.width / 2, was.top + was.height / 2];
					glideFrom(member, new DOMRect(x - width / 2, y - height / 2, width, height), to, 600);
				}
			}
		});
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
			// Rounded down, a name of two words would break
			tag.style.width = `${offsetWidth + 1}px`;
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
		const isPart = undrawn > 0;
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
			const room = isPart ? roomAboveButton() : area.clientHeight;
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
			wall = whole && !isPart ? undefined : { names: open ? 0 : names, height };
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

	let endDialog = $state<EndDialog>();
	let outcome = $state<CopyOutcome>();
	let copyButton = $state<HTMLButtonElement>();
</script>

<Audio audioUrl={bee3} volumeOn={bindableGameInfo.volumeOn} />
<main class="container" out:leave|global>
	<!-- The background sits behind the header too, so the waiting room reads as one surface. -->
	<NiceBackground pinned={false}>
		<div class={['lobby', stage, { open: open && more > 0 }]} bind:this={lobby}>
			{#if stage !== 'empty'}<div class="code-back ticket" bind:this={codeBack}></div>{/if}
			<h1 class="join-info" data-spoken data-appear data-keep={stage === 'empty' ? 'join-large' : 'join'}>
				{m.join_at()}
				<span class="join-url" dir="ltr" style:--longest={longestPart}>{#each joinUrl as part, i (i)}<span class="url-part">{part}{i < joinUrl.length - 1 ? '/' : ''}</span><wbr />{/each}</span>
			</h1>
			<div class="code-block">
				{#if stage === 'empty'}<div class="code-back" bind:this={codeBack}></div>{/if}
				<button type="button"
					data-keep="code"
					class="code-button"
					bind:this={copyButton}
					onclick={async () => outcome?.show(await copyText(actualUrl))}
					title={m.copy_clipboard()}
					data-spoken
				>
					<span class="code-label">{m.game_code()}</span>
					<span class="code-value" aria-hidden="true">
						{#each code as digit, i (i)}<span class="digit">{digit}</span>{/each}
					</span>
					<!-- Digit by digit, or it is read as one large number -->
					<span class="sr-only">{[...code].join(' ')}</span>
				</button>
				<CopyOutcome bind:this={outcome} source={copyButton} />
				<QrCode url={actualUrl} smallSize="var(--qr-size)">
					<div class="scan-url" dir="auto">{m.join_at()} <bdi><b>{joinUrl.join('/')}</b></bdi></div>
					<div class="scan-code">{code}</div>
				</QrCode>
			</div>
			<div class="start-button" data-next data-appear data-keep={stage === 'empty' ? 'start-top' : 'start'}>
				<FancyButton onclick={start} disabled={nextDisabled} height="100%">
					<span class="start-label">
						{#if formsTeams}<Groups3Outline />{:else}<PlayArrow />{/if}
						<span>{formsTeams ? m.make_teams() : m.start()}</span>
					</span>
				</FancyButton>
			</div>
			<div class="controls">
				<!-- They would cross the ticket on their way under it, so there they come up in place. -->
				<div class="player-count" data-appear data-keep={stage === 'empty' ? 'count-top' : 'count'}>
					{#if showingTeams}
						<Groups3Outline title={m.team_rosters()} />
					{:else}
						<PersonOutline title={m.number_of_players()} />
					{/if}
					<!-- Each new count comes up into place, never out of sight as many join in a row. -->
					<span class="count">
						{#key count}
							<span in:fly={{ y: '0.4em', opacity: 0.4, duration: 200 * motion, easing: cubicOut }}>
								{count}
							</span>
						{/key}
					</span>
					<span class="counted" aria-hidden="true">
						{showingTeams ? m.teams_counted({ count }) : m.players_counted({ count })}
					</span>
					<span class="sr-only" data-spoken>{spokenCount}</span>
				</div>
				<!-- Before anyone is in, the line under the code says so. -->
				{#if bindableGameInfo.locked && stage !== 'empty'}
					<div class="locked" data-spoken>{m.joining_locked()}</div>
				{/if}
				<div class="toggles" data-appear data-keep={stage === 'empty' ? 'toggles-top' : 'toggles'}>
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
				<IconButton alt={m.end()} onclick={() => endDialog?.open()}><Close /></IconButton>
				</div>
			</div>
			<div class="players-area">
				{#if stage === 'rosters'}
					<div class="players" {@attach shrinkToFit(smallestTeams, ALL_TEAMS_TOO_MANY)}>
						<div class="names" {@attach sortIntoTeams}>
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
<EndDialog bind:this={endDialog} message={m.end_lobby_detail()} />

<style>
	/* Grows with the screen, as the slides do. */
	.container {
		--beyond: 1;
		height: 100%;
		/* Stays the screen's height however many players there are. */
		container: lobby / size;
		font-size: clamp(1em, min(1.5625vw, 2.78vh), 2.4em);
	}

	/* On its way out, over the next screen, by the attribute it has until it is gone. */
	.container:global([inert]) {
		position: fixed;
		inset: var(--safe);
		z-index: 5;
	}

	/* One grid for the whole lobby. Each stage arranges the same five parts
	   differently, and each part glides to its new place when the stage
	   changes. */
	.lobby {
		--room-y: 0.6em;
		--room-x: 0.8em;
		/* To the edges of the screen, so that what scrolls isn't cut off before them */
		position: relative;
		top: calc(-1 * var(--safe-top));
		height: calc(100% + var(--safe-y));
		margin-left: calc(-1 * var(--safe-left));
		margin-right: calc(-1 * var(--safe-right));
		box-sizing: border-box;
		display: grid;
		/* The sides give way to the code block rather than push the screen wider. */
		grid-template-columns: minmax(0, 1fr) auto auto;
		gap: 0.4em 0.8em;
		padding: calc(var(--safe-top) + var(--room-y)) calc(var(--safe-right) + var(--room-x))
			calc(var(--safe-bottom) + var(--room-y)) calc(var(--safe-left) + var(--room-x));
		/* What is behind the way in stays above the page's own background. */
		isolation: isolate;
		/* What doesn't fit scrolls with the whole screen, like any page. */
		overflow: hidden auto;
		animation: appear var(--appear) var(--ease-out);
		--ticket-corner: 0.84em;
	}

	@keyframes appear {
		from {
			opacity: 0;
		}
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
		container-type: inline-size;
		margin: 0;
		/* Starts where the picture of the player count under it does. */
		padding: 0.2em 0.1em;
		font-size: 1.5em;
		font-weight: inherit;
	}

	.empty .join-info {
		text-align: center;
		font-size: 2.4em;
	}

	/* On a line of its own before it is broken, and smaller before one of its parts is. */
	.join-url {
		--size: 1em;
		display: inline-block;
		font-size: clamp(0.6em, 100cqi / (var(--longest) * 0.7), var(--size));
		font-family: var(--alternative-font);
		font-weight: 800;
		overflow-wrap: anywhere;
	}

	/* Broken between its parts before one of them is, as at the dash in pt-br. */
	.url-part {
		display: inline-block;
		max-width: 100%;
	}

	/* With players in, the way in is one ticket across the top: the address, the code and the
	   picture to scan. */
	:where(.lobby:not(.empty)) .join-info {
		padding-inline-start: 0.7em;
		font-size: 1.55em;
		line-height: 1.2;
		color: var(--on-secondary);
	}

	:where(.lobby:not(.empty)) .join-url {
		--size: 1.25em;
		display: block;
		margin-top: 0.1em;
		/* Written from the left, but in its place on the side the page starts from. */
		text-align: match-parent;
	}

	.ticket {
		grid-row: join-start / code-end;
		grid-column: join-start / code-end;
	}

	.code-block {
		grid-area: code;
		justify-self: center;
		align-self: center;
		display: flex;
		align-items: center;
		padding: 0.8em 0.8em 1.05em;
		gap: 1.4em;
		position: relative;
		isolation: isolate;
		/* Until the crowd, the header has room, and late arrivals still need
		   to scan, so the QR code stays big. */
		--qr-size: min(12.5em, 28vh, 25vw);
	}

	:where(.lobby:not(.empty)) .code-block {
		justify-self: end;
	}

	.code-back {
		z-index: -1;
		border-radius: var(--ticket-corner);
		background: var(--secondary);
		box-shadow: inset 0 -0.25em 0 #363b5c;
	}

	.empty .code-back {
		position: absolute;
		inset: 0;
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
		color: var(--on-secondary);
		appearance: none;
		border: none;
		background: none;
		cursor: pointer;
		text-align: start;
		padding: 0;
		border-radius: 0.4em;
	}

	.code-button:focus-visible {
		outline: 3px solid var(--on-secondary);
		outline-offset: 0.25em;
	}

	.code-label {
		display: block;
		margin-bottom: 0.2em;
		font-size: 1.6em;
		line-height: 1.2;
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

	/* Each digit on a tile of its own, white in both themes like the picture beside it. */
	.code-value {
		display: flex;
		/* The first digit comes first in every language. */
		direction: ltr;
		gap: 0.12em;
		font-size: 3.7em;
		line-height: 1;
		font-weight: 800;
		font-family: var(--alternative-font);
	}

	.digit {
		display: grid;
		place-items: center;
		width: 0.95em;
		height: 1.25em;
		box-sizing: border-box;
		padding-bottom: 0.08em;
		border-radius: 0.16em;
		background: #ffffff;
		color: #241f31;
		box-shadow: inset 0 -0.08em 0 #cbc7d4;
	}

	.empty .code-value {
		font-size: 4.2em;
	}

	/* As tall as the ticket beside it: the one thing here for the host to press. */
	.start-button {
		grid-area: start;
		justify-self: end;
		align-self: stretch;
		font-size: 1.2em;
		/* The button sits a little below its own top, and its front level with the ticket's. */
		margin-top: -0.15em;
		/* No wider than its longest word asks for, as the address needs the room. */
		width: min-content;
		min-width: 8em;
	}

	.start-label {
		height: 100%;
		box-sizing: border-box;
		padding: 0 0.6em;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.1em;
		font-family: var(--alternative-font);
		font-weight: 800;
		font-size: 1.75em;
		line-height: 1.15;
		text-align: center;
	}

	.start-label > :global(svg) {
		flex: none;
		width: 2em;
		height: 2em;
	}

	/* Before anyone is in there is nothing to start, and no ticket beside it. */
	.empty .start-button {
		align-self: center;
		margin-top: 0;
		width: auto;
		min-width: 0;
	}

	.empty .start-label {
		flex-direction: row;
		font-size: 1.3em;
	}

	.empty .start-label > :global(svg) {
		width: 1.2em;
		height: 1.2em;
		margin-inline-start: -0.2em;
	}

	.controls {
		grid-area: controls;
		display: flex;
		gap: 0.1em;
		--icon-pad: 0.25em;
		/* The last picture, not the room round it, ends where the button above it does. */
		margin-inline-end: -0.25em;
		align-items: center;
	}

	.toggles {
		display: flex;
		align-items: center;
		gap: 0.1em;
	}

	.player-count {
		margin-inline-end: auto;
		display: flex;
		align-items: center;
		gap: 0.25em;
		font-size: 1.4em;
		font-weight: bold;
	}

	.counted {
		font-weight: normal;
	}

	.locked {
		margin-inline-end: 0.3em;
		text-align: end;
		font-weight: bold;
		line-height: 1.2;
	}

	/* The more have come, the more how many is the news. */
	.group .player-count,
	.rosters .player-count {
		font-size: 1.6em;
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
		min-height: 8.5em;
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

	/* Sizes are those of the lobby, which a phone's camera leaves less than the screen.
	   Between a phone and a wide screen, the code block with its QR code
	   leaves too little room beside it for the way in, so with players in,
	   it takes a row of its own under it, on the same ticket. */
	@container lobby (700px < width < 1000px) or ((480px <= width <= 700px) and (height <= 480px)) {
		.lobby.few,
		.lobby.group,
		.lobby.many,
		.lobby.rosters {
			grid-template-columns: minmax(0, 1fr) auto;
			grid-template-rows: auto auto auto 1fr;
			grid-template-areas:
				'join start'
				'code start'
				'controls controls'
				'players players';
			row-gap: 0;
		}

		:where(.lobby:not(.empty)) .join-info {
			padding-top: 0.5em;
		}

		/* Starts where the address above it does. */
		:where(.lobby:not(.empty)) .code-block {
			justify-self: stretch;
			justify-content: space-between;
			padding-inline-start: 1.36em;
			font-size: 0.8em;
			--qr-size: min(10em, 28vh, 25vw);
		}

		:where(.lobby:not(.empty)) .controls {
			margin-top: 0.4em;
		}
	}

	/* A little narrower than it needs at full size, it is all a size down. */
	@container lobby (1000px <= width < 1200px) {
		.lobby:not(.empty) .join-info {
			font-size: 1.12em;
		}

		.lobby:not(.empty) .code-block {
			font-size: 0.82em;
		}
	}

	/* Once teams form, everyone is in: a small code fits beside the rest, and leaves the
	   teams the row it took. */
	@container lobby ((700px < width < 1000px) and (height > 480px)) or (840px < width < 1000px) {
		.lobby.rosters {
			grid-template-columns: minmax(0, 1fr) auto auto;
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

	/* So does a large phone held sideways, which has no height for that row at any time. A
	   smaller one has no width for the address without it. */
	@container lobby (840px < width < 1000px) and (height <= 480px) {
		.lobby.few,
		.lobby.group,
		.lobby.many {
			grid-template-columns: minmax(0, 1fr) auto auto;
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

		.lobby:not(.empty) .start-button {
			min-width: 6em;
		}
	}

	@container lobby ((700px < width < 900px) and (height > 480px)) or (840px < width < 900px) {
		.lobby.rosters .join-info {
			font-size: 1.1em;
		}
	}

	/* On a phone held sideways, empty, everything is on screen without scrolling. */
	@container lobby (height <= 480px) {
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

	@container lobby (width <= 840px) and (height <= 480px) {
		.lobby {
			gap: 0.2em 1em;
			--room-y: 0.3em;
		}

		.start-button {
			font-size: 1em;
		}

		.lobby:not(.empty) .code-block {
			font-size: 0.56em;
			padding-inline-start: 1.9em;
		}
	}

	/* On a narrow screen the parts stack in one column. */
	@container lobby (width < 480px) or ((width <= 700px) and (height > 480px)) {
		.lobby,
		.lobby.empty {
			grid-template-columns: minmax(0, 1fr);
			gap: 0.5em;
			--room-y: 0.4em;
			--room-x: 0.4em;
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

		.empty .join-info {
			font-size: min(1.4em, 7vw);
		}

		:where(.lobby:not(.empty)) .join-info {
			padding: 0.5em 0.7em 0;
			font-size: min(1.3em, 7vw);
		}

		.code-block,
		.empty .code-block {
			justify-self: stretch;
			justify-content: space-between;
			gap: 0.8em;
			padding-inline: 0.9em;
			font-size: 1em;
			--qr-size: min(6em, 25vw);
		}

		.code-label {
			font-size: 1.2em;
		}

		/* Empty, there is height to spare: the QR code goes above the code, as
		   wide as the screen allows. */
		.empty .code-block {
			flex-direction: column-reverse;
			justify-content: center;
			text-align: center;
			--qr-size: min(70vw, 32vh);
		}

		.code-value {
			font-size: min(2.6em, 10.5vw);
		}

		.empty .code-value {
			font-size: min(3.4em, 15vw);
		}

		.empty .code-button {
			text-align: center;
		}

		/* A short phone keeps the line at the bottom on the screen. */
		@container lobby (height < 700px) {
			.empty .code-block {
				--qr-size: min(70vw, 24vh);
			}
		}

		.start-button,
		.empty .start-button {
			justify-self: stretch;
			margin-top: 0;
			width: auto;
		}

		/* On a wide, low button the sign goes beside the word. */
		.start-label,
		.empty .start-label {
			flex-direction: row;
			padding-block: 0.15em;
			font-size: 1.4em;
		}

		.start-label > :global(svg) {
			width: 1.2em;
			height: 1.2em;
			margin-inline-start: -0.2em;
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
