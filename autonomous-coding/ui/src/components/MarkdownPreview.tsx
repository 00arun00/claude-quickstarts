import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { cn } from '../lib/utils'

interface MarkdownPreviewProps {
  content: string
  className?: string
}

/**
 * Renders markdown content with GitHub Flavored Markdown support.
 * Uses theme-aware colors that work in both light and dark modes.
 */
export function MarkdownPreview({ content, className }: MarkdownPreviewProps) {
  if (!content) {
    return (
      <p className={cn('text-[hsl(var(--muted-foreground))] italic text-sm', className)}>
        No description
      </p>
    )
  }

  return (
    <div className={cn('markdown-preview', className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          // Headers
          h1: ({ children }) => (
            <h1 className="text-xl font-bold text-[hsl(var(--foreground))] mt-4 mb-2 first:mt-0">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="text-lg font-semibold text-[hsl(var(--foreground))] mt-3 mb-2 first:mt-0">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="text-base font-semibold text-[hsl(var(--foreground))] mt-3 mb-1 first:mt-0">
              {children}
            </h3>
          ),
          h4: ({ children }) => (
            <h4 className="text-sm font-semibold text-[hsl(var(--foreground))] mt-2 mb-1 first:mt-0">
              {children}
            </h4>
          ),
          h5: ({ children }) => (
            <h5 className="text-sm font-medium text-[hsl(var(--foreground))] mt-2 mb-1 first:mt-0">
              {children}
            </h5>
          ),
          h6: ({ children }) => (
            <h6 className="text-sm font-medium text-[hsl(var(--muted-foreground))] mt-2 mb-1 first:mt-0">
              {children}
            </h6>
          ),
          // Paragraphs
          p: ({ children }) => (
            <p className="text-[hsl(var(--muted-foreground))] text-sm leading-relaxed mb-2 last:mb-0">
              {children}
            </p>
          ),
          // Lists
          ul: ({ children }) => (
            <ul className="list-disc list-inside text-[hsl(var(--foreground))] text-sm space-y-1 mb-2 ml-2">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal list-inside text-[hsl(var(--foreground))] text-sm space-y-1 mb-2 ml-2">
              {children}
            </ol>
          ),
          li: ({ children }) => (
            <li className="text-[hsl(var(--foreground))]">{children}</li>
          ),
          // Code
          code: ({ className, children }) => {
            const isInline = !className
            if (isInline) {
              return (
                <code className="bg-[hsl(var(--muted))] text-[hsl(var(--primary))] px-1.5 py-0.5 rounded text-sm font-mono">
                  {children}
                </code>
              )
            }
            return (
              <code className="block bg-[hsl(var(--muted))] text-[hsl(var(--foreground))] p-3 rounded-md text-sm font-mono overflow-x-auto">
                {children}
              </code>
            )
          },
          pre: ({ children }) => (
            <pre className="bg-[hsl(var(--muted))] rounded-md mb-2 overflow-hidden">
              {children}
            </pre>
          ),
          // Links
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[hsl(var(--primary))] hover:opacity-80 underline underline-offset-2"
            >
              {children}
            </a>
          ),
          // Strong and emphasis
          strong: ({ children }) => (
            <strong className="font-semibold text-[hsl(var(--foreground))]">{children}</strong>
          ),
          em: ({ children }) => (
            <em className="italic text-[hsl(var(--foreground))]">{children}</em>
          ),
          // Blockquote
          blockquote: ({ children }) => (
            <blockquote className="border-l-2 border-[hsl(var(--primary))] pl-3 my-2 text-[hsl(var(--muted-foreground))] italic">
              {children}
            </blockquote>
          ),
          // Horizontal rule
          hr: () => <hr className="border-[hsl(var(--border))] my-4" />,
          // Tables (GFM)
          table: ({ children }) => (
            <div className="overflow-x-auto mb-2">
              <table className="w-full text-sm text-[hsl(var(--foreground))] border-collapse">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-[hsl(var(--muted))] text-[hsl(var(--foreground))]">{children}</thead>
          ),
          tbody: ({ children }) => <tbody>{children}</tbody>,
          tr: ({ children }) => (
            <tr className="border-b border-[hsl(var(--border))]">{children}</tr>
          ),
          th: ({ children }) => (
            <th className="px-3 py-2 text-left font-semibold">{children}</th>
          ),
          td: ({ children }) => (
            <td className="px-3 py-2">{children}</td>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
}
