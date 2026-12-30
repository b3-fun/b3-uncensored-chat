import { memo, useMemo, type ReactElement } from 'react'
import { Check, Copy } from 'lucide-react'
import hljs from 'highlight.js/lib/common'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { useCopy } from './hooks'
import { IconButton } from './ui/controls'

function Code({ language, text }: { language: string; text: string }) {
  const [copied, copy] = useCopy()
  const html = useMemo(
    () => (hljs.getLanguage(language) ? hljs.highlight(text, { language, ignoreIllegals: true }).value : null),
    [language, text],
  )
  return (
    <figure className="code" dir="ltr">
      <figcaption>
        {language || 'text'}
        <IconButton label={copied ? 'Copied' : 'Copy code'} onClick={() => copy(text)}>
          {copied ? <Check /> : <Copy />}
        </IconButton>
      </figcaption>
      {/* highlight.js escapes the text it is given. */}
      <pre tabIndex={0}>{html === null ? <code>{text}</code> : <code dangerouslySetInnerHTML={{ __html: html }} />}</pre>
    </figure>
  )
}

const components: Components = {
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noreferrer nofollow">
      {children}
    </a>
  ),
  // A picture would load from wherever the model says. Its address is shown as a link instead.
  img: ({ src, alt }) => (
    <a href={String(src)} target="_blank" rel="noreferrer nofollow">
      {alt || String(src)}
    </a>
  ),
  pre: ({ children }) => {
    const { className = '', children: code } = (children as ReactElement<{ className?: string; children?: string }>).props
    return <Code language={/language-(\S+)/.exec(className)?.[1] ?? ''} text={String(code ?? '').replace(/\n$/, '')} />
  },
  table: ({ children }) => (
    <div className="table" tabIndex={0}>
      <table>{children}</table>
    </div>
  ),
}

const plugins = [remarkGfm]

export default memo(function Markdown({ text }: { text: string }) {
  return (
    <ReactMarkdown remarkPlugins={plugins} components={components}>
      {text}
    </ReactMarkdown>
  )
})
