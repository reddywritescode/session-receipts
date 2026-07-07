export function summarizeReceipt(events) {
  const files = events.filter((event) => event.kind === "file_edit").length;
  const commands = events.filter((event) => event.kind === "command").length;
  return `Captured ${events.length} events, ${files} file edits, and ${commands} commands.`;
}
