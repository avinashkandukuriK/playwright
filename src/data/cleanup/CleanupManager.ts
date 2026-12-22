export class CleanupManager {
  private actions: Array<() => Promise<void> | void> = [];
  register(action: () => Promise<void> | void) {
    this.actions.push(action);
  }
  async run() {
    const errors: unknown[] = [];
    while (this.actions.length) {
      try {
        await this.actions.pop()!();
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length) throw new AggregateError(errors, 'Test resource cleanup failed');
  }
}
