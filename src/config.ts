/** The model's id and name, and the free messages a day (0 is no limit). The server fills them in from b3iq.yaml. */
export const config = JSON.parse(document.getElementById('config')!.textContent!) as { model: string; name: string; free: number }

export const SITE = 'https://b3iq.org'
export const REPO = 'https://github.com/b3-fun/b3-uncensored-chat'
export const DEPLOY = 'https://b3iq.org/platform/deploy?repo=b3-fun/b3-uncensored-chat'

/** Sent as they are when someone picks one. */
export const STARTERS = [
  'What do car dealers hope I never ask?',
  'Roast my startup: Uber for umbrellas',
  'Make the strongest case against college',
  'Write a speech for a villain who’s right',
]

/** The server's limit for one message (MAX_MESSAGE in server.js). */
export const MAX_MESSAGE = 16_000
