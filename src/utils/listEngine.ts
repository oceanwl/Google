import type {NoteItem, NoteLineAnalysis, NumberedListEntry, ResolvedNoteView} from '../types';

function parseLine(rawLine: string): {name: string; isTarget: boolean} {
  const trimmed = rawLine.trim();
  const hasTrailingHash = /\s*#$/.test(trimmed);
  const hasLeadingHash = /^#\s+/.test(trimmed);
  const hasStandaloneHash = /(?:^|\s)#(?:\s|$)/.test(trimmed);
  const isTarget = hasTrailingHash || hasLeadingHash || hasStandaloneHash;

  const cleanedName = trimmed
    .replace(/\s*#+\s*$/, '')
    .replace(/^#+\s+/, '')
    .replace(/\s+#(?=\s|$)/g, '')
    .trim();

  return {
    name: cleanedName || trimmed,
    isTarget,
  };
}

export function getNonEmptyLines(content: string): string[] {
  return content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

export function analyzeNoteLines(content: string): NoteLineAnalysis {
  const lines = getNonEmptyLines(content);
  const parsed = lines.map(parseLine);
  const targetNames = parsed
    .filter((item) => item.isTarget)
    .map((item) => item.name);
  return {
    totalNonEmptyLines: lines.length,
    isSpecial99List:
      lines.length > 0 && (targetNames.length > 0 || lines.length === 99),
    targetNames,
  };
}

function fisherYatesShuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function resolveNoteForUserMode(
  note: NoteItem,
  secretNumber: number | null,
): ResolvedNoteView {
  const lines = getNonEmptyLines(note.content);
  const parsedItems = lines.map(parseLine);
  const firstTargetIdx = parsedItems.findIndex((item) => item.isTarget);
  const isSecretList =
    lines.length > 0 && (firstTargetIdx !== -1 || lines.length === 99);

  if (!isSecretList) {
    return {
      note,
      isSpecial99List: false,
      entries: [],
    };
  }

  const count = lines.length;
  const validSecret =
    secretNumber !== null &&
    Number.isInteger(secretNumber) &&
    secretNumber >= 1 &&
    secretNumber <= 99;

  const allNumbers = Array.from({length: count}, (_, idx) => idx + 1);
  let assignedEntries: NumberedListEntry[];

  if (validSecret && firstTargetIdx !== -1 && secretNumber !== null) {
    const pool =
      secretNumber <= count
        ? allNumbers.filter((num) => num !== secretNumber)
        : Array.from({length: Math.max(0, count - 1)}, (_, idx) => idx + 1);
    const remainingNumbers = fisherYatesShuffle(pool);

    let poolIdx = 0;
    assignedEntries = parsedItems.map((item, idx) => {
      if (idx === firstTargetIdx) {
        return {
          number: secretNumber,
          name: item.name,
          isTarget: true,
        };
      }
      const num = remainingNumbers[poolIdx++];
      return {
        number: num,
        name: item.name,
        isTarget: false,
      };
    });
  } else {
    const shuffled = fisherYatesShuffle(allNumbers);
    assignedEntries = parsedItems.map((item, idx) => ({
      number: shuffled[idx],
      name: item.name,
      isTarget: item.isTarget,
    }));
  }

  assignedEntries.sort((a, b) => a.number - b.number);

  return {
    note,
    isSpecial99List: true,
    entries: assignedEntries,
  };
}

export function build99Template(): string {
  return Array.from({length: 99}, (_, i) => {
    const num = String(i + 1).padStart(2, '0');
    return i === 24 ? `Item ${num} #` : `Item ${num}`;
  }).join('\n');
}
