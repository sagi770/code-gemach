import { messageText, tell } from '../../src/daily/tell.js';
import type { GitHub } from '../../src/github/client.js';

const LINK = 'https://github.com/example-owner/hebrew-dates/issues/1';
const messages = [
  { repo: 'example-owner/hebrew-dates', text: 'example-owner/hebrew-dates is archived, so nobody can contribute to it.' },
  { repo: 'example-owner/hebrew-dates', task: 'Dates *in* Adar @dana', issue: LINK, text: 'A maintainer wrote in the issue.', link: `${LINK}#issuecomment-5` },
];

it('one comment with everything, that mentions only Sagi and leaves no trace in the other issue', () => {
  const text = messageText(messages);
  expect(text).toBe(`@sagi770, the daily check found something for you.

**example-owner/hebrew-dates**

- example-owner/hebrew-dates is archived, so nobody can contribute to it.
- [Dates \\*in\\* Adar @\u200bdana](https://redirect.github.com/example-owner/hebrew-dates/issues/1): A maintainer wrote in the issue. [See it](https://redirect.github.com/example-owner/hebrew-dates/issues/1#issuecomment-5)
`);
  expect(text).not.toContain('https://github.com/');
});

it('a link inside the text leaves no trace either', () => {
  const [message] = messages;
  expect(messageText([{ ...message!, text: `This issue isn't a sub-issue of ${LINK}, where the project keeps its tasks.` }])).toContain('of https://redirect.github.com/example-owner/hebrew-dates/issues/1, where');
});

/** A made-up GitHub that remembers what was written to it. */
function github(open: { number: number; title: string; pull_request?: object }[]) {
  const written: [string, unknown][] = [];
  const gh = {
    get: async () => open,
    send: async (_method: string, path: string, body: unknown) => { written.push([path, body]); return { number: 7 }; },
  } as unknown as GitHub;
  return { gh, written };
}

it('writes a new comment on the open issue', async () => {
  const { gh, written } = github([{ number: 3, title: 'Something else' }, { number: 4, title: 'The daily check needs you' }]);
  await tell(gh, messages);
  expect(written).toEqual([['repos/sagi770/code-gemach/issues/4/comments', { body: messageText(messages) }]]);
});

it('opens the issue when there is none', async () => {
  const { gh, written } = github([{ number: 4, title: 'The daily check needs you', pull_request: {} }]);
  await tell(gh, messages);
  expect(written.map(([path]) => path)).toEqual(['repos/sagi770/code-gemach/issues', 'repos/sagi770/code-gemach/issues/7/comments']);
  expect(written[0]?.[1]).toMatchObject({ title: 'The daily check needs you' });
});

it('writes nothing when there is nothing to say', async () => {
  const { gh, written } = github([]);
  await tell(gh, []);
  expect(written).toEqual([]);
});
