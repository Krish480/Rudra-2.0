"use client";

import React, { useState } from "react";

function highlightCode(code, lang) {
  const tokens = [];
  // Tokenizer pattern for keywords, comments, strings, numbers, functions, operators, and formatting
  const regex = /(\/\/.*|#.*|\/\*[\s\S]*?\*\/)|(["'`])(.*?)\2|\b(const|let|var|function|return|if|else|for|while|do|switch|case|break|continue|class|export|import|from|default|new|this|typeof|instanceof|await|async|try|catch|finally|throw|SELECT|INSERT|UPDATE|DELETE|FROM|WHERE|JOIN|CREATE|TABLE|INT|VARCHAR|PRIMARY|KEY|import|def|class|if|elif|else|print|in|is|not|and|or|return)\b|\b(\d+)\b|\b([a-zA-Z_]\w*)(?=\()|([+\-*\/=<>!&|^%]+)|(\s+)|([^\s]+)/g;

  let match;
  let key = 0;
  regex.lastIndex = 0;

  while ((match = regex.exec(code)) !== null) {
    const [
      text,
      comment,
      quote,
      strContent,
      keyword,
      number,
      func,
      op,
      spaces,
      other
    ] = match;

    if (comment) {
      tokens.push(
        <span key={key++} className="text-gray-500 italic">
          {text}
        </span>
      );
    } else if (quote) {
      tokens.push(
        <span key={key++} className="text-green-400">
          {text}
        </span>
      );
    } else if (keyword) {
      tokens.push(
        <span key={key++} className="text-[var(--accent-color)] font-semibold">
          {text}
        </span>
      );
    } else if (number) {
      tokens.push(
        <span key={key++} className="text-amber-400">
          {text}
        </span>
      );
    } else if (func) {
      tokens.push(
        <span key={key++} className="text-sky-400">
          {text}
        </span>
      );
    } else if (op) {
      tokens.push(
        <span key={key++} className="text-teal-400">
          {text}
        </span>
      );
    } else if (spaces) {
      tokens.push(text);
    } else {
      tokens.push(text);
    }
  }

  if (tokens.length === 0) return code;
  return tokens;
}

function CodeBlock({ code, language }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="my-4 rounded-xl border border-[var(--border-color)] bg-[var(--bg-sidebar)] overflow-hidden shadow-lg select-text">
      {/* Code Header */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-black/25 border-b border-[var(--border-color)] text-xs text-[var(--text-muted)] font-mono">
        <span className="font-semibold tracking-wider text-[var(--accent-color)] uppercase">
          {language || "code"}
        </span>
        <button
          onClick={handleCopy}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--bg-card)] hover:bg-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition duration-200 cursor-pointer"
        >
          {copied ? (
            <>
              <svg className="w-3.5 h-3.5 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" />
              </svg>
              <span className="text-green-400 font-medium">Copied!</span>
            </>
          ) : (
            <>
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" />
              </svg>
              <span className="font-medium">Copy code</span>
            </>
          )}
        </button>
      </div>

      {/* Code Content */}
      <pre className="p-4 overflow-x-auto text-xs sm:text-sm font-mono leading-relaxed bg-black/10">
        <code className="block text-[var(--text-secondary)]">
          {highlightCode(code, language)}
        </code>
      </pre>
    </div>
  );
}

function renderParagraph(text) {
  if (typeof text !== "string") return text;

  // Split by inline code blocks `code`
  const inlineCodeParts = text.split(/(`[^`]+`)/g);
  return inlineCodeParts.map((part, index) => {
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={index}
          className="px-1.5 py-0.5 rounded-md bg-[var(--bg-input)] text-[var(--accent-color)] text-xs font-mono border border-[var(--border-color)] font-semibold"
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    // Parse bold text **bold**
    const boldParts = part.split(/(\*\*[^*]+\*\*)/g);
    return boldParts.map((bPart, bIndex) => {
      if (bPart.startsWith("**") && bPart.endsWith("**")) {
        return (
          <strong key={bIndex} className="font-extrabold text-[var(--text-primary)]">
            {bPart.slice(2, -2)}
          </strong>
        );
      }
      return bPart;
    });
  });
}

export default function MarkdownRenderer({ content }) {
  if (!content) return null;

  // Split by backtick code blocks
  const parts = content.split(/```/g);

  return (
    <div className="space-y-2">
      {parts.map((part, index) => {
        // Odd index is a code block
        if (index % 2 !== 0) {
          const lines = part.split("\n");
          const firstLine = lines[0].trim();
          const language = firstLine || "code";
          const code = lines.slice(1).join("\n").trim();

          return <CodeBlock key={index} code={code} language={language} />;
        }

        // Even index is standard text block (split into lines for paragraphs/lists/headers)
        const lines = part.split("\n");
        return lines.map((line, lIndex) => {
          const trimmed = line.trim();

          if (trimmed.startsWith("# ")) {
            return (
              <h1 key={lIndex} className="text-2xl font-bold mt-4 mb-2 text-[var(--text-primary)] border-b border-[var(--border-color)] pb-1">
                {renderParagraph(trimmed.slice(2))}
              </h1>
            );
          }
          if (trimmed.startsWith("## ")) {
            return (
              <h2 key={lIndex} className="text-xl font-bold mt-3.5 mb-2 text-[var(--text-primary)]">
                {renderParagraph(trimmed.slice(3))}
              </h2>
            );
          }
          if (trimmed.startsWith("### ")) {
            return (
              <h3 key={lIndex} className="text-lg font-bold mt-3 mb-1 text-[var(--text-primary)]">
                {renderParagraph(trimmed.slice(4))}
              </h3>
            );
          }
          if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
            return (
              <ul key={lIndex} className="list-disc pl-5 my-1 space-y-1.5">
                <li className="text-[var(--text-secondary)] text-sm leading-relaxed">
                  {renderParagraph(trimmed.slice(2))}
                </li>
              </ul>
            );
          }
          if (/^\d+\.\s/.test(trimmed)) {
            const dotIndex = trimmed.indexOf(".");
            return (
              <ol key={lIndex} className="list-decimal pl-5 my-1 space-y-1.5">
                <li className="text-[var(--text-secondary)] text-sm leading-relaxed">
                  {renderParagraph(trimmed.slice(dotIndex + 2))}
                </li>
              </ol>
            );
          }
          if (trimmed === "") {
            return <div key={lIndex} className="h-1"></div>;
          }

          return (
            <p key={lIndex} className="text-[var(--text-secondary)] text-sm leading-relaxed my-1">
              {renderParagraph(line)}
            </p>
          );
        });
      })}
    </div>
  );
}
