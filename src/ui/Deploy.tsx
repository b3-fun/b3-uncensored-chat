import { ArrowUpRight } from 'lucide-react'
import { REPO } from '../config'

export function Deploy() {
  return (
    <a className="btn btn-pale deploy" href={REPO} target="_blank" rel="noreferrer">
      Deploy your own
      <ArrowUpRight />
    </a>
  )
}
