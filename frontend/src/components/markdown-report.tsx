"use client";

import React from "react";

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const pattern =
    /(\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|\*\*([^*]+)\*\*|(https?:\/\/[^\s)]+))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }

    if (match[2] && match[3]) {
      tokens.push(
        <a
          key={`${keyPrefix}-link-${idx++}`}
          href={match[3]}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-[#2563EB] underline decoration-[#BFDBFE] underline-offset-2 hover:decoration-[#2563EB]"
        >
          {match[2]}
        </a>
      );
    } else if (match[4]) {
      tokens.push(
        <strong
          key={`${keyPrefix}-bold-${idx++}`}
          className="font-semibold text-[#141413]"
        >
          {match[4]}
        </strong>
      );
    } else if (match[5]) {
      tokens.push(
        <a
          key={`${keyPrefix}-url-${idx++}`}
          href={match[5]}
          target="_blank"
          rel="noopener noreferrer"
          className="break-all font-medium text-[#2563EB] underline decoration-[#BFDBFE] underline-offset-2 hover:decoration-[#2563EB]"
        >
          {match[5]}
        </a>
      );
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }

  return tokens;
}

export function MarkdownReport({ content }: { content: string }) {
  const lines = content.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let listItems: { ordered: boolean; text: string }[] = [];

  function flushList(key: string) {
    if (listItems.length === 0) return;
    const isOrdered = listItems[0].ordered;
    const items = listItems.map((item, i) => (
      <li key={`${key}-li-${i}`} className="leading-relaxed">
        {renderInline(item.text, `${key}-li-${i}`)}
      </li>
    ));

    if (isOrdered) {
      blocks.push(
        <ol
          key={key}
          className="my-2 list-decimal space-y-1.5 pl-5 text-sm text-[#4A4843]"
        >
          {items}
        </ol>
      );
    } else {
      blocks.push(
        <ul
          key={key}
          className="my-2 list-disc space-y-1.5 pl-5 text-sm text-[#4A4843]"
        >
          {items}
        </ul>
      );
    }
    listItems = [];
  }

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    const key = `md-${index}`;

    if (!line) {
      flushList(`${key}-flush`);
      return;
    }

    const headingMatch = line.match(/^(#{1,3})\s+(.*)$/);
    if (headingMatch) {
      flushList(`${key}-flush`);
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      if (level === 1) {
        blocks.push(
          <h2
            key={key}
            className="mt-6 text-lg font-semibold tracking-tight text-[#141413] first:mt-0"
          >
            {renderInline(text, key)}
          </h2>
        );
      } else if (level === 2) {
        blocks.push(
          <h3
            key={key}
            className="mt-6 border-b border-[#DCD8D0] pb-1.5 text-sm font-semibold tracking-tight text-[#141413] first:mt-0"
          >
            {renderInline(text, key)}
          </h3>
        );
      } else {
        blocks.push(
          <h4
            key={key}
            className="mt-4 text-[11px] font-semibold uppercase tracking-widest text-[#7C7870]"
          >
            {renderInline(text, key)}
          </h4>
        );
      }
      return;
    }

    const bulletMatch = line.match(/^[-*]\s+(.*)$/);
    if (bulletMatch) {
      if (listItems.length > 0 && listItems[0].ordered) flushList(`${key}-flush`);
      listItems.push({ ordered: false, text: bulletMatch[1] });
      return;
    }

    const orderedMatch = line.match(/^\d+\.\s+(.*)$/);
    if (orderedMatch) {
      if (listItems.length > 0 && !listItems[0].ordered) flushList(`${key}-flush`);
      listItems.push({ ordered: true, text: orderedMatch[1] });
      return;
    }

    flushList(`${key}-flush`);
    blocks.push(
      <p key={key} className="my-2 text-sm leading-relaxed text-[#4A4843]">
        {renderInline(line, key)}
      </p>
    );
  });

  flushList("md-end");

  return <div className="space-y-1">{blocks}</div>;
}
