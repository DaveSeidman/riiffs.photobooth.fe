import { useEffect, useRef, useState } from "react";

const debounceMs = 350;
const minimumHoldMs = 850;

export default function BoothPrompt({ text, immediate = false }) {
  const [prompt, setPrompt] = useState(() => ({ current: text, previous: null }));
  const shownAt = useRef(performance.now());

  useEffect(() => {
    if (text === prompt.current) return;
    const delay = immediate ? 0 : Math.max(debounceMs, minimumHoldMs - (performance.now() - shownAt.current));
    const timer = setTimeout(() => {
      shownAt.current = performance.now();
      setPrompt({ current: text, previous: prompt.current });
    }, delay);
    return () => clearTimeout(timer);
  }, [text, prompt.current, immediate]);

  return <span className="mirror-prompt-stack">
    {prompt.previous && <span key={`out-${prompt.previous}`} className="mirror-prompt-out" aria-hidden="true">{prompt.previous}</span>}
    <span key={`in-${prompt.current}`} className="mirror-prompt-in">{prompt.current}</span>
  </span>;
}
