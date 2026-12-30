# Upstream

This is a fork of [NextChat](https://github.com/ChatGPTNextWeb/NextChat) at commit
[`5d91d55e008ead1ed775eb5c20afd7cd92028c5f`](https://github.com/ChatGPTNextWeb/NextChat/commit/5d91d55e008ead1ed775eb5c20afd7cd92028c5f)
(30 Dec 2026). NextChat's MIT licence is kept in [LICENSE](LICENSE).

What this fork changes:

- **B3IQ inference:** `app/api/common.ts` calls `/v1/infer/chat/completions` when the base URL is B3IQ's
  in-sandbox endpoint, which has no second `/v1`. With `B3IQ_THINKING=off`, it also adds
  `chat_template_kwargs.enable_thinking=false` to every chat.
- **Thinking quote:** `app/utils/chat.ts` starts every line of thinking with `> `, so a list in the thinking no longer
  ends the quote.
- **Minimal chat:** `app/styles/b3iq.scss` hides everything but the chat list, New Chat, the conversation and the
  message box. `app/store/config.ts` turns off the mask screen, built-in masks and model-written titles, and
  `app/store/chat.ts` names a chat after its first question. The greeting is gone, and the message box says "Message…".
- **Branding:** the name, the logo, the favicons and the repository links.
- **Removed:**
  - the links to NextChat's paid service;
  - the default Google Analytics ID (set `GA_ID` to turn analytics on);
  - the upstream workflows that deploy to Vercel and Docker Hub, build the desktop app, or sync from upstream every day.
- **Added:** `b3iq.yaml`, the workflow that builds its release file, and `assets/` (the template's preview and demo).
