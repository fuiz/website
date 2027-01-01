import type { Outcome, TeamRoster as Roster, Task } from '$lib/client';
import { createOptionalContext } from '$lib/context';
import type { OpenSlide, OutcomeOf, TaskOf } from '../types';

export type SharedGameInfo = {
	gameCode: string;
	questionIndex: number;
	questionTotalCount: number;
	// True while a host "Next" is in flight (the screen hasn't advanced yet),
	// used to disable the advance button against duplicate clicks.
	nextDisabled?: boolean;
	/** Why the right answer is right, shown with the results. */
	explanation?: string | null;
};

export type BindableGameInfo = {
	volumeOn: boolean;
	locked: boolean;
};

/** What every screen about a question gets */
type QuestionProps = {
	bindableGameInfo: BindableGameInfo;
	gameInfo: SharedGameInfo;
	questionText: string;
	media: OpenSlide['asked']['media'];
	onlock: (locked: boolean) => void;
	onnext: () => void;
};

/** What the screen of an open question gets, such as `AnswersProps<'Slider'>` */
export type AnswersProps<K extends Task['kind']> = QuestionProps & {
	task: TaskOf<K>;
	timeLeft: number | null;
	timeStarted: number | null;
	answeredCount: number;
};

/** What the screen of its results gets */
export type StatisticsProps<K extends Outcome['kind']> = QuestionProps & {
	outcome: OutcomeOf<K>;
};

/** What the topbar's responses control shows. */
export type ResponseSummary = {
	/** How many players have answered so far. */
	count: number;
};

/**
 * How the topbar asks for, and reads, the per-player answers.
 *
 * Passed by context rather than through props: the topbar sits under a dozen
 * screen components that have no interest in this, and threading it through all
 * of them would be noise. When absent, as on the component gallery, the topbar
 * falls back to the aggregate it was given.
 */
export type HostResponses = {
	/** Ask the server for the current slide's answers. */
	request: () => void;
	/** The reply, once it arrives. */
	readonly list: { name: string; answer: string }[] | undefined;
};

export const [getHostResponses, setHostResponses] = createOptionalContext<HostResponses>();

/**
 * Whether the game moves past host-paced screens on its own, the switch for
 * it, and how long until the screen on show is advanced.
 *
 * By context for the same reason as {@link HostResponses}. Absent on the
 * component gallery, where the control simply does not appear.
 */
export type HostAutoAdvance = {
	/** Whether auto-advance is on. Setting it switches it on or off. */
	running: boolean;
	/** The countdown to advancing the screen on show, if one is running. */
	readonly countdown:
		| {
				/** Milliseconds the whole countdown runs. */
				delay: number;
				/** When it runs out, on the `performance.now()` clock. */
				endsAt: number;
		  }
		| undefined;
};

export const [getHostAutoAdvance, setHostAutoAdvance] = createOptionalContext<HostAutoAdvance>();

/** One team and who is on it, as the host's roster list shows it. */
export type TeamRoster = Roster;

/**
 * Ends the quiz early, for everyone. Takes what to do when there are no results to
 * stay for. Absent outside a live game.
 */
export type HostEnd = (leave: () => void) => void;

export const [getHostEnd, setHostEnd] = createOptionalContext<HostEnd>();

/**
 * How a host screen asks for, and reads, who is playing and on which team.
 *
 * By context for the same reason as {@link HostResponses}. Absent on the
 * component gallery, where the control simply does not appear.
 */
export type HostTeamRosters = {
	/** Ask the server who is playing. */
	request: () => void;
	/** Take a player out of the game, by name. */
	remove: (name: string) => void;
	/** The reply, once it arrives. Undefined until the first one lands. Without teams, everyone
	 *  is in one group that has no name. */
	readonly list: TeamRoster[] | undefined;
	/** Whether this game plays in teams at all. */
	readonly enabled: boolean;
	/** Whether teams have been formed yet. */
	readonly formed: boolean;
};

export const [getHostTeamRosters, setHostTeamRosters] = createOptionalContext<HostTeamRosters>();
