/**
 * Leaves out of a shader what none of its entry points reaches. The passes share their helpers by pasting them all in, so
 * most of a shader's text is never run; but a phone's browser reads, keeps and translates every line of it, sixty times
 * over, in a process that may hold 300 MB (docs/scene/phone-memory.md).
 */

/** One declaration at the top level of a shader. */
interface Decl {
  name: string;
  text: string;
  /** An entry point: something a pipeline can ask for. */
  entry: boolean;
  /** Stays whether it is used or not. */
  stays: boolean;
  /** Names it mentions. */
  uses: Set<string>;
}

/** Without comments: block comments nest in WGSL. */
export function plain(code: string): string {
  let out = "";
  for (let i = 0; i < code.length; ) {
    const two = code.slice(i, i + 2);
    if (two === "//") {
      const end = code.indexOf("\n", i);
      i = end < 0 ? code.length : end;
    } else if (two === "/*") {
      let depth = 1;
      for (i += 2; i < code.length && depth > 0; ) {
        const at = code.slice(i, i + 2);
        if (at === "/*") depth++;
        else if (at === "*/") depth--;
        i += at === "/*" || at === "*/" ? 2 : 1;
      }
      out += " ";
    } else out += code[i++];
  }
  return out;
}

const WORD = /[A-Za-z_][A-Za-z0-9_]*/g;
const NAME = /\b(?:fn|struct|alias|const|override|var(?:\s*<[^>]*>)?)\s+([A-Za-z_][A-Za-z0-9_]*)/;

function split(code: string): Decl[] | null {
  const list: Decl[] = [];
  let depth = 0;
  let from = 0;
  const add = (to: number) => {
    const text = code.slice(from, to).trim();
    from = to;
    if (!text || text === ";") return;
    // Rules for the whole shader (enable, requires, diagnostic) and const_assert have no name: they stay. So do the constants a
    // pipeline can set (override): it may set one that this shader does not read, and one that is not there is an error.
    const name = NAME.exec(text)?.[1] ?? "";
    list.push({ name, text, entry: /@(?:compute|vertex|fragment)\b/.test(text), stays: !name || /^(?:@id\([^)]*\)\s*)?override\b/.test(text), uses: new Set(text.match(WORD)) });
  };
  for (let i = 0; i < code.length; i++) {
    const c = code[i];
    if (c === "{" || c === "(") depth++;
    else if (c === ")") depth--;
    else if (c === "}") {
      if (--depth === 0) add(i + 1);
    } else if (c === ";" && depth === 0) add(i + 1);
    if (depth < 0) return null;
  }
  // Something was left open or over: not a shader this can read.
  return depth === 0 && code.slice(from).trim() === "" ? list : null;
}

/** The names a shader declares outside its functions. */
export const declared = (code: string) => (split(plain(code)) ?? []).flatMap((d) => (d.name ? [d.name] : []));

/** The shader with only what its entry points need. One that cannot be read comes back whole. */
export function trim(code: string, entries?: readonly string[]): string {
  const list = split(plain(code));
  if (!list) return code;
  const by = new Map<string, Decl[]>();
  for (const d of list) if (d.name) by.set(d.name, [...(by.get(d.name) ?? []), d]);
  const kept = new Set<Decl>();
  const wait = list.filter((d) => d.stays || (d.entry && (!entries || entries.includes(d.name))));
  // Nothing to start from: a wrong name is the pipeline's to complain about.
  if (!wait.some((d) => d.entry)) return code;
  while (wait.length) {
    const d = wait.pop()!;
    if (kept.has(d)) continue;
    kept.add(d);
    for (const word of d.uses) for (const next of by.get(word) ?? []) if (!kept.has(next)) wait.push(next);
  }
  return list
    .filter((d) => kept.has(d))
    .map((d) => d.text.replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n"))
    .join("\n");
}
