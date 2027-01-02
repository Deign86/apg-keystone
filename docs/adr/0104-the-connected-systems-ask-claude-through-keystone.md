# 0104. The connected systems ask Claude through Keystone's server, on its key

Status: Accepted · Date: 2027-01-02 · Extends [0101](0101-claude-drafts-the-text-to-an-owner.md)

## Context

- **The ask** (2027-01-02): the connected systems use the one Claude API key kept in Keystone for whatever AI they have.
- Three of them use AI, each on a key of its own. **List-It** has a secret in this project, **Post-It** one in `apr-listing-live`, and **the
  website** asks Google's Gemini, for its chat and for screening job applications. The others have none.
- A key copied to three more places can leak from any of them, and has to be changed in all of them.

## Decision

- **The key stays where it is.** Keystone's server has one more function, `claudeForSystems`, which takes the question as Anthropic's Messages API
  does, adds the key and passes the answer back. A system changes the address it asks and what it signs in with. Its prompts, models, screens and
  own limits stay its own.
- **Only the systems' servers are answered.** Each signs in with a Google token of the service account it already runs as, made for this address
  alone and good for an hour at most. The function checks it with Google and looks the account up in the list in `apps/server/src/relay.ts`. No password or
  token is kept anywhere for this. A person's sign-in is refused, a member's too.
- **One answer in text, and no more:** no tools, files, streaming or fast mode, 16,000 tokens at the most.
- **Each system has a limit a month,** counted here at Anthropic's prices: $50 for List-It and for Post-It, as they have themselves, and $20 for the
  website, whose visitors are strangers. Post-It runs in two projects while it moves to this one; its two accounts share one limit. Here it runs as an account of its own, `post-it-functions`, and not as the project's default one, which other functions share. Past it, that system is refused until the next month in Manila, and the others go on.
- **Not chosen:** giving each system the key (above), or List-It reading it from Keystone's database, which IAM can only allow for the whole database.

## Consequences

- **Good:** a new key pasted in Settings is every system's from the next question, with nothing to deploy.
- **The functions are deployed first** (docs/FIREBASE.md, step 7), then each system. A system deployed before them cannot ask Claude.
- **When the key is removed or out of credit, AI stops in all of them,** and Keystone's server down is Claude down for them too.
- Answers asked for at the same moment can pass a limit by what they cost. The limit in the Claude Console is the last one.
- A system that moves to another service account, or is added, is a change to the list here and a deploy.
