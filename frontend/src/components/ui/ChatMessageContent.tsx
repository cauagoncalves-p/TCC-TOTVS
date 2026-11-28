// frontend/src/components/ui/ChatMessageContent.tsx
import React, { useState, useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import { Copy, Check } from 'lucide-react';
import { cn } from '../../lib/utils';

interface ChatMessageContentProps {
  content: string;
  isModel: boolean;
  animate?: boolean;
  onStreamTick?: () => void;
  onStreamFinish?: () => void;
}

export const ChatMessageContent: React.FC<ChatMessageContentProps> = ({
  content,
  isModel,
  animate = false,
  onStreamTick,
  onStreamFinish
}) => {
  const [displayedContent, setDisplayedContent] = useState<string>(animate ? '' : content);
  const [isStreaming, setIsStreaming] = useState<boolean>(animate);
  const [copied, setCopied] = useState<boolean>(false);
  const streamTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Efeito de streaming palavra por palavra para mensagens de IA
  useEffect(() => {
    const safeContent = content || '';

    if (!safeContent.trim()) {
      setDisplayedContent(safeContent);
      setIsStreaming(false);
      return;
    }

    if (!animate || !isModel) {
      setDisplayedContent(safeContent);
      setIsStreaming(false);
      return;
    }

    // Divide em tokens preservando espaços e quebras de linha
    const tokens = safeContent.match(/\S+|\s+/g) || [safeContent];
    let currentIndex = 1;
    setIsStreaming(true);
    setDisplayedContent(tokens[0]);

    if (tokens.length <= 1) {
      setDisplayedContent(safeContent);
      setIsStreaming(false);
      if (onStreamFinish) onStreamFinish();
      if (onStreamTick) onStreamTick();
      return;
    }

    const step = () => {
      currentIndex += 1;
      if (currentIndex >= tokens.length) {
        setDisplayedContent(safeContent);
        setIsStreaming(false);
        if (onStreamFinish) onStreamFinish();
        if (onStreamTick) onStreamTick();
        return;
      }

      setDisplayedContent(tokens.slice(0, currentIndex).join(''));
      if (onStreamTick) onStreamTick();

      // Varia ligeiramente o tempo para pontuações para parecer digitação humana
      const lastToken = tokens[currentIndex - 1] || '';
      const isPunctuation = /[.,!?;:\n]/.test(lastToken);
      const delay = isPunctuation ? 30 : 16;

      streamTimerRef.current = setTimeout(step, delay);
    };

    streamTimerRef.current = setTimeout(step, 18);

    return () => {
      if (streamTimerRef.current) clearTimeout(streamTimerRef.current);
    };
  }, [content, animate, isModel]);

  const handleCopy = () => {
    navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Se não for mensagem do modelo (ex: usuário), renderiza com quebra de linha simples
  if (!isModel) {
    return (
      <div className="whitespace-pre-wrap leading-relaxed select-text">
        {content}
      </div>
    );
  }

  return (
    <div className="group relative">
      {/* Conteúdo Markdown com estilo dos chats de IA convencionais */}
      <div className="prose prose-sm dark:prose-invert max-w-none text-foreground/90 leading-relaxed text-xs sm:text-sm">
        <ReactMarkdown
          components={{
            p: ({ children }) => (
              <p className="mb-2.5 last:mb-0 leading-relaxed text-foreground/90">{children}</p>
            ),
            h1: ({ children }) => (
              <h1 className="text-sm sm:text-base font-bold text-foreground mt-3 mb-1.5 first:mt-0">{children}</h1>
            ),
            h2: ({ children }) => (
              <h2 className="text-xs sm:text-sm font-bold text-foreground mt-2.5 mb-1 first:mt-0">{children}</h2>
            ),
            h3: ({ children }) => (
              <h3 className="text-xs sm:text-sm font-semibold text-foreground mt-2 mb-1 first:mt-0">{children}</h3>
            ),
            ul: ({ children }) => (
              <ul className="list-disc ml-4 my-2 space-y-1 text-foreground/90">{children}</ul>
            ),
            ol: ({ children }) => (
              <ol className="list-decimal ml-4 my-2 space-y-1 text-foreground/90">{children}</ol>
            ),
            li: ({ children }) => (
              <li className="leading-relaxed pl-0.5">{children}</li>
            ),
            strong: ({ children }) => (
              <strong className="font-semibold text-foreground">{children}</strong>
            ),
            em: ({ children }) => (
              <em className="italic text-foreground/90">{children}</em>
            ),
            blockquote: ({ children }) => (
              <blockquote className="border-l-3 border-primary/60 pl-3 py-1 my-2 bg-primary/5 rounded-r text-foreground/80 italic">
                {children}
              </blockquote>
            ),
            code: ({ className, children, ...props }: any) => {
              const codeText = String(children || '');
              const isBlock = Boolean(className) || codeText.includes('\n');
              if (!isBlock) {
                return (
                  <code className="px-1.5 py-0.5 rounded bg-muted/80 text-primary font-mono text-[11px] sm:text-xs font-semibold border border-border/40" {...props}>
                    {children}
                  </code>
                );
              }
              return (
                <pre className="p-3 my-2.5 rounded-lg bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto shadow-xs border border-slate-800">
                  <code className={className} {...props}>{children}</code>
                </pre>
              );
            },
            table: ({ children }) => (
              <div className="overflow-x-auto my-2.5 border border-border rounded-lg">
                <table className="min-w-full text-xs text-left divide-y divide-border">{children}</table>
              </div>
            ),
            thead: ({ children }) => (
              <thead className="bg-muted/60 text-foreground font-semibold">{children}</thead>
            ),
            tbody: ({ children }) => (
              <tbody className="divide-y divide-border bg-card">{children}</tbody>
            ),
            tr: ({ children }) => <tr>{children}</tr>,
            th: ({ children }) => <th className="px-3 py-1.5 text-xs font-semibold">{children}</th>,
            td: ({ children }) => <td className="px-3 py-1.5 text-xs text-foreground/90">{children}</td>,
            a: ({ href, children }) => (
              <a href={href} target="_blank" rel="noopener noreferrer" className="text-primary font-medium underline hover:text-primary/80">
                {children}
              </a>
            ),
            hr: () => <hr className="my-3 border-border" />
          }}
        >
          {displayedContent}
        </ReactMarkdown>

        {/* Cursor piscante durante o streaming estilo ChatGPT / Claude */}
        {isStreaming && (
          <span
            className="inline-block w-1.5 h-4 bg-primary align-middle ml-0.5 animate-pulse rounded-xs"
            aria-hidden="true"
          />
        )}
      </div>

      {/* Ações da resposta da IA (Copiar) - visíveis ao passar o mouse ou ao finalizar */}
      {!isStreaming && (
        <div className="mt-2.5 pt-1.5 flex items-center justify-between border-t border-border/40 text-[11px] text-muted-foreground">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
              title="Copiar resposta"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700 font-medium">Copiado!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copiar</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
