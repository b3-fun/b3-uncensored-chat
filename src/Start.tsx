import { config, SITE, STARTERS } from './config'
import { Redaction } from './ui/Redaction'

export function Headline() {
  return (
    <section className="headline">
      <h1>
        <span>Ask what other chats</span> <Redaction>won’t answer</Redaction>
      </h1>
      <p>
        {config.name} with its refusals removed, running on{' '}
        <a href={SITE} target="_blank" rel="noreferrer">
          B3IQ
        </a>
        .
      </p>
    </section>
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
