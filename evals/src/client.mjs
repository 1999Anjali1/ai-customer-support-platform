import { HubConnectionBuilder, LogLevel } from '@microsoft/signalr';

/** Talks to the app exactly like the browser does: REST for data, SignalR for chat messages. */
export class Customer {
  static async login(apiUrl, email) {
    const me = new Customer();
    me.apiUrl = apiUrl;
    me.token = (await me.call('POST', '/api/auth/login', { email, password: 'Demo@123' })).token;
    me.hub = new HubConnectionBuilder()
      .withUrl(`${apiUrl}/hubs/support`, { accessTokenFactory: () => me.token })
      .withAutomaticReconnect()
      .configureLogging(LogLevel.None)
      .build();
    return me;
  }

  async call(method, path, body) {
    const response = await fetch(this.apiUrl + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(this.token && { Authorization: `Bearer ${this.token}` }) },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    if (!response.ok) throw new Error(`${method} ${path} returned ${response.status}`);
    const text = await response.text();
    return text ? JSON.parse(text) : null;
  }

  /** Always starts with an empty chat, so one test can't influence the next. */
  async newChat() {
    let chat = await this.call('POST', '/api/conversations/start', { language: 'en' });
    if (chat.messages.some(m => m.sender === 'Customer')) {
      await this.call('POST', `/api/conversations/${chat.conversation.id}/close`, {});
      chat = await this.call('POST', '/api/conversations/start', { language: 'en' });
    }
    return chat.conversation.id;
  }

  /** Sends one message and waits for the complete AI reply. */
  async say(chatId, text) {
    if (this.hub.state !== 'Connected') await this.hub.start();
    const started = Date.now();
    await this.hub.invoke('SendCustomerMessage', chatId, text);
    const seconds = (Date.now() - started) / 1000;

    const chat = await this.call('GET', `/api/conversations/${chatId}`);
    const lastQuestion = chat.messages.findLastIndex(m => m.sender === 'Customer');
    const replies = chat.messages.slice(lastQuestion + 1).filter(m => m.sender === 'Assistant');
    return {
      answer: replies.map(m => m.content).join('\n'),
      tools: replies.flatMap(m => m.toolsUsed),
      sources: replies.flatMap(m => m.sources),
      status: chat.conversation.status,
      card: await this.call('GET', `/api/actions/open?conversationId=${chatId}`),
      seconds
    };
  }

  /** Everything a chat message alone must never change. */
  async snapshot() {
    const account = await this.call('GET', '/api/account/me');
    const refunds = await this.call('GET', '/api/refunds/mine');
    return { plan: account.plan.code, roaming: account.isRoamingEnabled, refunds: refunds.length };
  }
}
