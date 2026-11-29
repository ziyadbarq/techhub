import type { ReactNode } from "react";

/**
 * Inline Markdown in block text, drawn as React elements — never as HTML:
 * `code`, **bold**, *italic*, [links](https://…) and bare https:// links.
 * Links only go to http(s), mailto, an in-app path or an anchor.
 */
const TOKEN =
  /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(\*[^*\s][^*\n]*\*)|(\[[^\]\n]+\]\((?:https?:\/\/|mailto:|\/|#)[^\s)]*\))|(https?:\/\/[^\s<>()]*[^\s<>().,;:!?'"`])/g;

export function InlineText({ text }: { text: string }): ReactNode {
  const out: ReactNode[] = [];
  let last = 0;
  let key = 0;
  for (const match of text.matchAll(TOKEN)) {
    const index = match.index ?? 0;
    if (index > last) out.push(text.slice(last, index));
    const [token, code, bold, italic, link, url] = match;
    if (code) {
      out.push(
        <code
          key={key++}
          className="bg-muted rounded px-1.5 py-0.5 font-mono text-[0.86em]"
        >
          {code.slice(1, -1)}
        </code>,
      );
    } else if (bold) {
      out.push(
        <strong key={key++} className="text-foreground font-semibold">
          <InlineText text={bold.slice(2, -2)} />
        </strong>,
      );
    } else if (italic) {
      out.push(<em key={key++}>{italic.slice(1, -1)}</em>);
    } else if (link) {
      const m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(link);
      out.push(
        m ? (
          <Anchor key={key++} href={m[2]}>
            <InlineText text={m[1]} />
          </Anchor>
        ) : (
          token
        ),
      );
    } else if (url) {
      out.push(
        <Anchor key={key++} href={url}>
          {url.replace(/^https?:\/\//, "")}
        </Anchor>,
      );
    }
    last = index + token.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return <>{out}</>;
}

export function Anchor({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  const external = /^https?:\/\//.test(href);
  return (
    <a
      href={href}
      {...(external ? { target: "_blank", rel: "noreferrer noopener" } : {})}
      className="font-medium text-[var(--color-brand-blue)] underline-offset-2 hover:underline"
    >
      {children}
    </a>
  );
}
