# Uncensored Chat

A chat app for a model that had its refusals removed. It runs on [B3IQ](https://b3iq.org), and you can have your own copy with one command. **[Try it](https://uncensored-chat.b3iq.app)**

![The start of a new chat, with four example questions](assets/preview.png)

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

[`server.js`](server.js) also reads `MAX_TOKENS` (the longest reply, 4,096), `VISITOR_LIMIT` (messages from one visitor in ten minutes, 60) and `REPLIES_AT_ONCE` (4, of which one visitor gets at most half).

## The model

`b3iq/qwen3.8-27b-abliterated` is Qwen3.8 27B with the refusals edited out of its weights. It rarely says no. It can still be wrong, and it can write things you'd rather not read, so think about who you give the link to.

Chats are saved in the visitor's browser and nowhere else. The server passes messages on and stores none.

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
| [`src/Start.tsx`](src/Start.tsx) | The headline |
| [`src/store.ts`](src/store.ts) | Chats, saving and streaming |
| [`server.js`](server.js) | The server, with no dependencies |

Run `npm run build` and commit `dist/` with your change: a deploy runs those files as they are, which is why it needs no build. `npm test` checks the server, and `npm run e2e` checks the page in a browser on a desktop and a phone size.

## Licence

[MIT](LICENSE). The first version was a fork of [NextChat](https://github.com/ChatGPTNextWeb/NextChat). This one is written from scratch.
