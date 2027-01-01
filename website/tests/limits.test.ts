import { describe, expect, it } from 'bun:test';
import { serverLimits as server } from '../src/lib/client/generated/limits';
import { limits } from '../src/lib/limits';

const { fuiz } = limits;
const questions = [
	fuiz.multipleChoice,
	fuiz.typeAnswer,
	fuiz.order,
	fuiz.slider,
	fuiz.scale,
	fuiz.poll,
	fuiz.pin,
	fuiz.freeText,
	fuiz.brainstorm
];

/** Whether the server takes each of these times. It counts in seconds, and `null` is always fine. */
function expectBetween(times: readonly (number | null)[], from: number, to: number) {
	for (const time of times) {
		if (time === null) continue;
		expect(time).toBeWithin(from * 1000, to * 1000 + 1);
	}
}

describe('what the editor offers', () => {
	it('has only times the server takes', () => {
		const { min_time_limit, max_time_limit, min_introduce_question, max_introduce_question } =
			server.question;
		for (const question of questions) {
			expectBetween(question.allowedTimeLimits, min_time_limit, max_time_limit);
			expectBetween(
				question.allowedIntroduceQuestion,
				min_introduce_question,
				max_introduce_question
			);
		}
		expectBetween(fuiz.infoSlide.allowedDurations, min_time_limit, max_time_limit);
	});

	it('has only numbers the server takes', () => {
		const { free_text, brainstorm, scale } = server;
		const { allowedEntryCounts, wordCloudEntries, openEndedEntries } = fuiz.freeText;
		expect(Math.max(...allowedEntryCounts)).toBeLessThanOrEqual(free_text.max_entries_per_player);
		expect(allowedEntryCounts).toContain(wordCloudEntries);
		expect(allowedEntryCounts).toContain(openEndedEntries);
		expect(fuiz.freeText.wordCloudEntryLength).toBeLessThanOrEqual(free_text.max_entry_length);

		const { allowedIdeaCounts, allowedVoteCounts } = fuiz.brainstorm;
		expect(Math.max(...allowedIdeaCounts)).toBeLessThanOrEqual(brainstorm.max_ideas_per_player);
		expect(Math.max(...allowedVoteCounts)).toBeLessThanOrEqual(brainstorm.max_votes_per_player);

		const { allowedAgreementMaximums, npsMin, npsMax } = fuiz.scale;
		expect(Math.max(...allowedAgreementMaximums)).toBeLessThanOrEqual(scale.max_points_count);
		expect(npsMax - npsMin + 1).toBeLessThanOrEqual(scale.max_points_count);
	});

	it('has what a new slide starts with', () => {
		for (const question of questions) {
			expect(question.allowedIntroduceQuestion).toContain(question.introduceQuestion);
			if ('defaultTimeLimit' in question) {
				expect(question.allowedTimeLimits).toContain(question.defaultTimeLimit);
			}
			if ('pointsAwarded' in question) {
				expect(question.allowedPointsAwarded).toContain(question.pointsAwarded);
			}
		}
		const { allowedTimeLimits, defaultIdeaTimeLimit, defaultVoteTimeLimit } = fuiz.brainstorm;
		expect(allowedTimeLimits).toContain(defaultIdeaTimeLimit);
		expect(allowedTimeLimits).toContain(defaultVoteTimeLimit);
		expect(fuiz.infoSlide.allowedDurations).toContain(fuiz.infoSlide.defaultDuration);
		expect(fuiz.scale.allowedAgreementMaximums).toContain(fuiz.scale.defaultAgreementMax);
	});
});
