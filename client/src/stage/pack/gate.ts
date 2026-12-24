/**
 * Lets so many loads run at once; the rest waits its turn. An unpacked file is many times its size and stays in memory until
 * the card has it, and the unpacking is much faster than the card: without this they would all lie there at once.
 */
export class Gate {
  private open = 0;
  private outside: (() => void)[] = [];

  constructor(private readonly room: number) {}

  async run<T>(load: () => Promise<T>): Promise<T> {
    if (this.open >= this.room) await new Promise<void>((go) => this.outside.push(go));
    else this.open++;
    try {
      return await load();
    } finally {
      const next = this.outside.shift();
      if (next) next();
      else this.open--;
    }
  }
}
