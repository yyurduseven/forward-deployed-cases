import { readFile, rename, writeFile } from 'node:fs/promises';
import { MemoryStore, emptyData } from './store.ts';
import type { StoreData } from './store.ts';

/** Keeps everything in one JSON file. Good enough for the office computer. */
export class FileStore extends MemoryStore {
  readonly #path: string;
  #saving: Promise<void> = Promise.resolve();

  private constructor(path: string, data: StoreData) {
    super(data);
    this.#path = path;
  }

  static async open(path: string): Promise<FileStore> {
    let data = emptyData();
    try {
      data = { ...data, ...(JSON.parse(await readFile(path, 'utf8')) as Partial<StoreData>) };
    } catch (err) {
      // a new file is fine, a broken one is not
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
    }
    return new FileStore(path, data);
  }

  protected override changed(): Promise<void> {
    // one after the other, and an old failure must not stop the next save
    this.#saving = this.#saving.catch(() => {}).then(() => this.#save());
    return this.#saving;
  }

  async #save(): Promise<void> {
    const temporary = `${this.#path}.tmp`;
    await writeFile(temporary, JSON.stringify(this.data, null, 2));
    await rename(temporary, this.#path);
  }
}
