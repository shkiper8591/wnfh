const TOKEN = /(`[^`]+`|\*\*[^*]+\*\*)/g;

/** Безопасная inline-разметка из knowledge.json: только code и strong. */
export function InlineText({ text }: { text: string }) {
  return (
    <>
      {text
        .split(TOKEN)
        .filter(Boolean)
        .map((part, index) => {
          if (part.startsWith("`") && part.endsWith("`")) {
            return <code key={index}>{part.slice(1, -1)}</code>;
          }
          if (part.startsWith("**") && part.endsWith("**")) {
            return <strong key={index}>{part.slice(2, -2)}</strong>;
          }
          return part;
        })}
    </>
  );
}
