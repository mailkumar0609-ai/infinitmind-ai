import katex from "katex";
import "katex/contrib/mhchem";
import "katex/dist/katex.min.css";
import { Fragment } from "react";

/**
 * Text with maths between $ signs and **bold** (src/content/jee, JEE solutions). Use it in server components only, so the
 * maths library is not sent to the phone. Long formulas wrap at = and + signs.
 */
export function MathText({ children, className = "" }: { children: string; className?: string }) {
  return (
    <span className={`block whitespace-pre-line [overflow-wrap:anywhere] ${className}`}>
      {children.split("$").map((part, i) =>
        i % 2 ? (
          <span key={i} dangerouslySetInnerHTML={{ __html: katex.renderToString(part, { throwOnError: false, output: "html" }) }} />
        ) : (
          <Fragment key={i}>{part.split("**").map((b, j) => (j % 2 ? <strong key={j}>{b}</strong> : b))}</Fragment>
        ),
      )}
    </span>
  );
}
