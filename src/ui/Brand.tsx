import { SITE } from '../config'
import { Wordmark } from './Wordmark'

export function Brand() {
  return (
    <span className="brand">
      <a href={SITE} target="_blank" rel="noreferrer">
        <Wordmark />
      </a>
      <span>Uncensored</span>
    </span>
  )
}
