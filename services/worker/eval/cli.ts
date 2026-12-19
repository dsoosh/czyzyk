/** Minimal argument parsing for the evaluation scripts: `--name value` and `--flag`. */
export function option(name: string, argv = process.argv): string | undefined {
  const i = argv.indexOf(`--${name}`);
  return i === -1 ? undefined : argv[i + 1];
}

export function flag(name: string, argv = process.argv): boolean {
  return argv.includes(`--${name}`);
}

export function intOption(name: string, fallback: number, argv = process.argv): number {
  const value = option(name, argv);
  if (value === undefined) return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) throw new Error(`--${name}: oczekiwano liczby całkowitej ≥ 1, jest ${value}`);
  return n;
}
