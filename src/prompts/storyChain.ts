/**
 * The "but / therefore" story method, adapted for music videos from the and-then-but skill by Noah Morriz
 * (https://github.com/noahmorriz/and-then-but, MIT License, Copyright (c) Noah Morriz). The rule itself is credited there to
 * Trey Parker and Matt Stone. Used in the blueprint's system prompt and in Check the story on Setup.
 */
export const STORY_CHAIN_RULES = `- Plan the story as a chain of cause, not a list. Every big beat (a section of the song, or a run of scenes) connects to the next with BUT (something gets in the way, or goes wrong) or THEREFORE (so the character does something because of what just happened). MEANWHILE is allowed for a second line of story. AND THEN (one thing simply after another) is the weak joint to avoid.
- The swap test: if two beats could trade places and nothing would change, the joint between them is "and then". The cut test: if a beat could be cut and nothing later would break, it is not part of the chain yet. Fix the story, not the wording: cut it, merge it, move it, or find the cause that links it. Adding the word "but" fixes nothing.
- The spine in one sentence: [someone] wants [something], but [what is in the way], therefore [what they do], but [what that costs or breaks], therefore [how it ends].
- Start at the trouble, not before it. Let the trouble grow from beat to beat. Put the worst moment about three quarters of the way through (in most songs, the bridge or the build to the last chorus). Keep one question open until near the end.
- The song keeps the time: beats follow its sections and the lyric timestamps, and choruses can repeat an image as long as each return shows what has changed since the last one.
- Facts stay real: with real people, places or events, choose and order what is true, and never invent a problem, a quote or a number.`;
