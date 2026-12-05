import React from 'react';
import katex from 'katex';

// Turns raw LaTeX like "\frac{x^2 + 1}{2}" into crisp, textbook-quality math HTML
export default function MathRenderer({ latex, displayMode = false, className = '' }) {
  if (!latex) return null;

  // Strip stray $ delimiters if the AI ever includes them
  const cleaned = latex.trim().replace(/^\$\$?|\$\$?$/g, '');

  let html = '';
  try {
    html = katex.renderToString(cleaned, {
      displayMode,
      throwOnError: false,
      strict: false,
    });
  } catch {
    return <span className={className}>{cleaned}</span>;
  }

  return (
    <span
      className={`math-render ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
