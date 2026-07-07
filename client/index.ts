export class SessionReceiptsClient {
  constructor({ server = "http://localhost:8088", token }) {
    this.server = server;
    this.token = token;
  }

  async getReceipt(session_id) {
    const response = await fetch(`${this.server}/sessions/${encodeURIComponent(session_id)}`, {
      headers: { authorization: `Bearer ${this.token}` }
    });
    if (!response.ok) throw new Error(`session-receipts ${response.status}`);
    return response.json();
  }

  async search(q) {
    const response = await fetch(`${this.server}/search?q=${encodeURIComponent(q)}`, {
      headers: { authorization: `Bearer ${this.token}` }
    });
    if (!response.ok) throw new Error(`session-receipts ${response.status}`);
    return response.json();
  }
}
