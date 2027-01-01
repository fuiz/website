import { serverLimits as server } from './client/generated/limits';

// What the server takes is written down in `shared/quiz/src/settings.rs`, and comes from there as
// `server`. Every number written here is the website's own: what the editor offers, which
// tests/limits.test.ts makes sure the server takes, and what it starts a new slide with.

/** How long an answer can take, in milliseconds. `null` waits for the host. */
const allowedTimeLimits = [10000, 20000, 30000, 60000, 120000, 240000, null] as const;

/** What every question has. */
const question = {
	maxTitleLength: server.question.max_title_length,
	introduceQuestion: 5000,
	allowedIntroduceQuestion: [0, 3000, 5000, 7000, 10000, 15000, null],
	allowedTimeLimits
} as const;

/** What a question has that something is right about. */
const scoredQuestion = {
	...question,
	pointsAwarded: 1000,
	allowedPointsAwarded: [0, 500, 1000, 2000]
} as const;

export const limits = {
	fuiz: {
		maxSlidesCount: server.fuiz.max_slides_count,
		maxTitleLength: server.fuiz.max_title_length,
		maxPlayerCount: server.fuiz.max_player_count,
		multipleChoice: {
			...scoredQuestion,
			defaultTimeLimit: 30000,
			maxAnswerCount: server.multiple_choice.max_answer_count
		},
		typeAnswer: {
			...scoredQuestion,
			defaultTimeLimit: 60000,
			maxAnswerCount: server.type_answer.max_answer_count
		},
		order: {
			...scoredQuestion,
			defaultTimeLimit: 60000,
			maxAnswerCount: server.order.max_answer_count,
			maxLabelLength: server.order.max_label_length
		},
		slider: {
			...scoredQuestion,
			defaultTimeLimit: 30000,
			maxUnitLength: server.slider.max_unit_length,
			maxSteps: server.slider.max_steps
		},
		scale: {
			...question,
			defaultTimeLimit: 30000,
			maxLabelLength: server.scale.max_label_length,
			// Agreement scales run 1..N; the NPS scale is fixed at 0..10.
			allowedAgreementMaximums: [3, 4, 5, 6, 7, 10],
			defaultAgreementMax: 5,
			npsMin: 0,
			npsMax: 10
		},
		poll: {
			...question,
			defaultTimeLimit: 30000,
			maxAnswerCount: server.poll.max_answer_count
		},
		pin: {
			...scoredQuestion,
			defaultTimeLimit: 30000,
			maxPolygonPoints: server.pin.max_polygon_points
		},
		freeText: {
			...question,
			defaultTimeLimit: 60000,
			allowedEntryCounts: [1, 2, 3, 4, 5],
			wordCloudEntries: 3,
			wordCloudEntryLength: 40,
			openEndedEntries: 1,
			openEndedEntryLength: server.free_text.max_entry_length
		},
		brainstorm: {
			...question,
			defaultIdeaTimeLimit: 120000,
			defaultVoteTimeLimit: 60000,
			maxIdeasPerPlayer: server.brainstorm.max_ideas_per_player,
			maxVotesPerPlayer: server.brainstorm.max_votes_per_player,
			maxIdeaLength: server.brainstorm.max_idea_length,
			allowedIdeaCounts: [1, 2, 3],
			allowedVoteCounts: [1, 2, 3]
		},
		infoSlide: {
			maxTitleLength: server.question.max_title_length,
			maxBodyLength: server.info_slide.max_body_length,
			allowedDurations: allowedTimeLimits,
			defaultDuration: null
		},
		maxAnswerTextLength: server.answer_text.max_length,
		maxExplanationLength: server.question.max_explanation_length,
		maxImageAltLength: server.corkboard.max_alt_length,
		// In bytes. What the self-hosted server takes of one picture, in images/mod.rs of
		// server/standalone. The one of fuiz.org takes up to 25 MiB.
		maxImageSize: 20_000_000
	}
} as const;

/** The most a share link or a quiz being published can hold, in bytes: what Cloudflare KV takes for one value */
export const MAX_SHARED_BYTES = 25 * 1024 * 1024;
