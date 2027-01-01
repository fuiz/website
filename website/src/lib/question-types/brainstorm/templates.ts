import { limits } from '$lib/limits';
import * as m from '$lib/paraglide/messages.js';
import Brainstorm from '~icons/custom/slide-brainstorm';
import type { SlideTemplate } from '../common/slideTemplate';

const usual = limits.fuiz.brainstorm;

export const brainstorm: SlideTemplate[] = [
	{
		key: 'brainstorm',
		group: 'opinion',
		icon: Brainstorm,
		label: m.brainstorm,
		description: m.brainstorm_desc,
		create: (id) => ({
			Brainstorm: {
				title: '',
				introduce_question: usual.introduceQuestion,
				idea_time_limit: usual.defaultIdeaTimeLimit,
				vote_time_limit: usual.defaultVoteTimeLimit,
				points_awarded: 0,
				max_ideas_per_player: usual.maxIdeasPerPlayer,
				max_votes_per_player: usual.maxVotesPerPlayer,
				max_idea_length: usual.maxIdeaLength
			},
			id
		})
	}
];
