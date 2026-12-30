# Uncensored Chat

A private, open-source chat with a model that had its refusals removed. Use [ours](https://uncensored-chat.b3iq.app), or put your own copy on [B3IQ](https://b3iq.org).

[![Deploy on B3IQ](https://b3iq.org/button.svg)](https://b3iq.org/deploy?repo=b3-fun/b3-uncensored-chat)

![The start of a new chat, with four example questions](assets/preview.png)

Or from a terminal:

```bash
npm install -g b3iq
b3iq login
b3iq deploy b3-fun/b3-uncensored-chat
```

You get an address that only people with your link can open. There is no API key to set up. Your organization pays for the tokens, up to $25 a month. Both are set in [`b3iq.yaml`](b3iq.yaml):

| To change | Edit |
|---|---|
| Who can open it | `access`: `link`, or `public` for everyone |
| What it may spend in a month | `spend_cap_usd` |
| The model | `MODEL` and `MODEL_NAME`, and its id under `infer.models` and `uses` |
| How it answers | `SYSTEM_PROMPT` |
| Free messages a day, for a public demo | `FREE_MESSAGES`: no limit unless you set it |

[`server.js`](server.js) also reads `MAX_TOKENS` (the longest reply, 4,096), `VISITOR_LIMIT` (messages from one visitor in ten minutes, 60) and `REPLIES_AT_ONCE` (4, of which one visitor gets at most half).

## The model

`b3iq/qwen3.8-27b-abliterated` is Qwen3.8 27B with the refusals edited out of its weights. It rarely says no. It can still be wrong, and it can write things you'd rather not read, so think about who you give the link to.

## Privacy

- Chats are saved in the visitor's browser and nowhere else ([`src/store.ts`](src/store.ts)). There is no account, no tracker and no database.
- The server ([`server.js`](server.js)) passes messages on and stores none. When an answer fails, its log gets the error's code and none of the words.
- The model runs on B3IQ, which [doesn't store prompts or answers](https://docs.b3iq.org/trust/privacy) or train on them. Your organization can turn on prompt logging for itself. This app asks for it to be off with every message, so its chats stay out of that log too.
- B3IQ does count tokens, to bill them. The server holds visitors' network addresses in memory, for the limits below.

## Limits for a public demo

[`demo.yaml`](demo.yaml) is what runs at [uncensored-chat.b3iq.app](https://uncensored-chat.b3iq.app): open to everyone, with 20 free messages a day. The browser counts them, so nobody needs an account. When they're used up, the message box makes way for a link to deploy a copy, and a button that saves the chats to a file which the copy can open.

One network address gets three times as many, since a home or an office shares one. Emptying the browser doesn't get around that.

## Make it yours

```bash
npm install
npm run build
INFER_URL=https://api.b3iq.org/v1/infer B3IQ_API_KEY=<your key> npm start  # http://localhost:3000
npm run dev  # in a second terminal: the page again, updating as you edit
```

| File | What's in it |
|---|---|
| [`src/style/tokens.css`](src/style/tokens.css) | Colours, type and buttons, light and dark |
| [`src/config.ts`](src/config.ts) | The example questions |
| [`src/Start.tsx`](src/Start.tsx) | The headline, and the three facts below it on a public demo |
| [`src/UsedUp.tsx`](src/UsedUp.tsx) | What a public demo says when the free messages are used up |
| [`src/store.ts`](src/store.ts) | Chats, saving and streaming |
| [`server.js`](server.js) | The server, with no dependencies |

Run `npm run build` and commit `dist/` with your change: a deploy runs those files as they are, which is why it needs no build. `npm test` checks the server, and `npm run e2e` checks the page in a browser on a desktop and a phone size.

## Licence

[MIT](LICENSE). The first version was a fork of [NextChat](https://github.com/ChatGPTNextWeb/NextChat). This one is written from scratch.
