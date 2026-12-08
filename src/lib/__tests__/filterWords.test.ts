import { describe, expect, it } from 'vitest';
import { refusalHelp, riskyWords, saferWords } from '../filterWords';

// The scene 4 prompt that Google refused (test 34), in part.
const refused = 'ending on a close-up of the politician\'s face. The second attached image is Politician. The gold podium front is a glossy marble podium, the left flag pole is a tall flag on a pole, the left flag is a hanging national flag, the camera body is a big broadcast TV camera. Look: Gaudy gilded TV news studio.';

describe('filter words (test 34)', () => {
  it('finds each risky word once', () => {
    expect(riskyWords(refused)).toEqual(['TV news studio', 'national flag', 'flag pole', 'flag', 'broadcast TV camera', "politician's", 'Politician', 'podium']);
    expect(riskyWords('A dark apartment, a TV with static, Dev on a chair.')).toEqual([]);
  });

  it('swaps them for the show-business words of the prompt that went through, keeping capitals', () => {
    const s = saferWords(refused);
    expect(s).toContain("a close-up of the host's face");
    expect(s).toContain('The second attached image is Host.');
    expect(s).toContain("glossy marble presenter's stand");
    expect(s).toContain('the left banner stand is a tall banner on a pole');
    expect(s).toContain('a hanging decorative banner');
    expect(s).toContain('a big studio cinema camera');
    expect(s).toContain('Gaudy gilded variety show stage.');
    expect(riskyWords(s)).toEqual([]);
  });

  it('explains the two refusals and nothing else', () => {
    expect(refusalHelp("Gemini error (400): Input blocked: Sorry, we can't create videos with real people's names or likenesses.")).toContain('news or political framing');
    expect(refusalHelp('Gemini error (400): Request blocked due to prohibited content guidelines.')).toContain('nothing was charged');
    expect(refusalHelp('Gemini error (500): internal')).toBe('');
  });
});
