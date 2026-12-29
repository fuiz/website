/**
 * Base AI abstract class
 * Provides a simple interface for text generation with structured output
 */

export abstract class BaseAI {
	/** Gives `null` when it can't: a quiz is published without keywords rather than not at all. */
	async generateKeywords(systemPrompt: string, userContent: string): Promise<string | null> {
		try {
			return await this.ask(systemPrompt, userContent);
		} catch (error) {
			console.error('AI request failed:', error);
			return null;
		}
	}

	protected abstract ask(systemPrompt: string, userContent: string): Promise<string | null>;
}
