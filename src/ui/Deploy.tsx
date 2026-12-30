import { ArrowUpRight } from 'lucide-react'
import { DEPLOY } from '../config'

export function Deploy({ tone = 'pale' }: { tone?: 'pale' | 'blue' }) {
  return (
    <a className={`btn btn-${tone} deploy`} href={DEPLOY} target="_blank" rel="noreferrer">
      Deploy your own
      <ArrowUpRight />
    </a>
  )
}
