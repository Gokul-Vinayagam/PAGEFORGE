/** Serialize user commands per job so a second manager cannot resume while cancellation removes bytes. */
export class JobControls {
  private tails = new Map<string, Promise<void>>();
  run<T>(id: string, action: () => Promise<T>): Promise<T> {
    const previous = this.tails.get(id) ?? Promise.resolve();
    const operation = previous.then(action);
    const tail = operation.then(
      () => undefined,
      () => undefined,
    );
    this.tails.set(id, tail);
    void tail.then(() => {
      if (this.tails.get(id) === tail) this.tails.delete(id);
    });
    return operation;
  }
}
