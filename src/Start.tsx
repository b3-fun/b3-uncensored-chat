import { Code, Lock, Rocket } from 'lucide-react'
import { config, DEPLOY, REPO, STARTERS } from './config'
import { Privacy } from './ui/Privacy'
import { Redaction } from './ui/Redaction'

export function Headline() {
  return (
    <section className="headline">
      <h1>
        <span>Ask what other chats</span> <Redaction>won’t answer</Redaction>
      </h1>
      <p>A private, open-source chat with {config.name}, its refusals removed.</p>
    </section>
  )
}

/** What this chat is, for the visitors of a public demo. */
export function Facts() {
  return (
    <ul className="facts">
      <li>
        <Privacy className="fact">
          <Lock />
          <strong>Private</strong>
          <span>We never store your messages or train on them.</span>
        </Privacy>
      </li>
      <li>
        <a className="fact" href={REPO} target="_blank" rel="noreferrer">
          <Code />
          <strong>Open source</strong>
          <span>Read how it works, or change it.</span>
        </a>
      </li>
      <li>
        <a className="fact" href={DEPLOY} target="_blank" rel="noreferrer">
          <Rocket />
          <strong>Yours to deploy</strong>
          <span>{config.free} free messages a day here. No daily limit on your own copy.</span>
        </a>
      </li>
    </ul>
  )
}

export function Starters({ onPick }: { onPick: (text: string) => void }) {
  return (
    <ul className="starters" aria-label="Examples">
      {STARTERS.map((text, i) => (
        <li key={text} style={{ animationDelay: `${i * 45}ms` }}>
          <button type="button" onClick={() => onPick(text)}>
            {text}
          </button>
        </li>
      ))}
    </ul>
  )
}
