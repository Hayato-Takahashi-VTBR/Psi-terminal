import * as React from 'react';
import { useState } from 'react';
import { playClick } from '../utils/soundEngine';

interface RedactedTextProps {
  text: string;
  forceReveal?: boolean;
  className?: string;
}

const REDACTED_REGEX = /(\|\|([^|\n]+)\|\||\[CENSURADO:\s*([^\]\n]+)\])/gi;

export const hasRedactedSegments = (text?: string): boolean => {
  if (!text) return false;
  REDACTED_REGEX.lastIndex = 0;
  return REDACTED_REGEX.test(text);
};

interface RedactedTokenProps {
  secret: string;
  forceReveal?: boolean;
}

const RedactedToken: React.FC<RedactedTokenProps> = ({ secret, forceReveal }) => {
  const [revealed, setRevealed] = useState(false);
  const isVisible = Boolean(forceReveal || revealed);

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        playClick();
        setRevealed((prev) => !prev);
      }}
      title={isVisible ? 'Clique para ocultar novamente' : 'Trecho censurado — clique para revelar'}
      aria-pressed={isVisible}
      className={`inline font-mono px-1 mx-0.5 rounded-[1px] transition-all cursor-pointer align-baseline ${
        isVisible
          ? 'bg-green-950/50 text-green-200 border-b border-dashed border-green-400/70'
          : 'bg-green-400 text-green-400 select-none hover:bg-green-300 hover:text-green-300 shadow-[0_0_6px_rgba(74,222,128,0.28)]'
      }`}
    >
      {isVisible ? secret : '\u2588'.repeat(Math.max(4, Math.min(18, secret.length)))}
    </button>
  );
};

export const RedactedText: React.FC<RedactedTextProps> = ({
  text,
  forceReveal,
  className,
}) => {
  if (!text) return <span className={className}>{'\u00A0'}</span>;

  const nodes: React.ReactNode[] = [];
  REDACTED_REGEX.lastIndex = 0;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyCounter = 0;

  while ((match = REDACTED_REGEX.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const secret = (match[2] ?? match[3] ?? '').trim();
    if (secret) {
      nodes.push(
        <RedactedToken key={`r_${keyCounter++}`} secret={secret} forceReveal={forceReveal} />
      );
    } else {
      nodes.push(match[0]);
    }
    lastIndex = match.index + match[0].length;
  }

  if (nodes.length === 0) {
    return <span className={className}>{text}</span>;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return <span className={className}>{nodes}</span>;
};
