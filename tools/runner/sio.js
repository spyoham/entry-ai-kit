/**
 * A socket.io connection (the protocol of socket.io 3 and 4: Engine.IO 4 over one WebSocket),
 * as much of it as a work's socket needs, with the face of a WebSocket: readyState,
 * bufferedAmount, send(text or bytes), close(), onopen, onmessage({ data }), onclose, onerror.
 *
 * A text goes out as the event 'say', bytes as the event 'pic'; the same two come in. The address
 * is the server's (http:// or https://); its path is handed over as the room's name and a ?key=
 * as the key, in the handshake's auth ({ room, key }).
 */
export class SocketIo {
    constructor(href) {
        const url = new URL(href);
        this.room = decodeURIComponent(url.pathname.replace(/^\/+|\/+$/g, '')) || 'jpeg';
        this.key = url.searchParams.get('key') ?? undefined;
        this.readyState = 0;
        this.onopen = this.onmessage = this.onclose = this.onerror = null;
        this.pending = null; // an event whose bytes come in the next frame
        this.timer = null;
        this.wait = 45000;
        const ws = (this.ws = new WebSocket(`${url.protocol === 'https:' ? 'wss:' : 'ws:'}//${url.host}/socket.io/?EIO=4&transport=websocket`));
        ws.binaryType = 'arraybuffer';
        ws.onmessage = (event) => this.receive(event.data);
        ws.onclose = () => this.ended();
        ws.onerror = () => { this.onerror?.({}); };
    }
    get bufferedAmount() { return this.ws.bufferedAmount; }

    /** The server is heard of at least every pingInterval + pingTimeout; if not, it is gone. */
    alive() {
        clearTimeout(this.timer);
        this.timer = setTimeout(() => { try { this.ws.close(); } catch { /* gone */ } this.ended(); }, this.wait);
    }
    ended() {
        clearTimeout(this.timer);
        if (this.readyState === 3) return;
        this.readyState = 3;
        this.onclose?.({});
    }
    receive(data) {
        if (typeof data !== 'string') {
            const name = this.pending;
            this.pending = null;
            if (name === 'pic') this.onmessage?.({ data });
            return;
        }
        const type = data[0];
        if (type === '0') { // the engine is open: ask for the namespace, with the room
            let open = {};
            try { open = JSON.parse(data.slice(1)); } catch { /* as it is */ }
            this.wait = (Number(open.pingInterval) || 25000) + (Number(open.pingTimeout) || 20000);
            this.alive();
            this.ws.send('40' + JSON.stringify({ room: this.room, key: this.key }));
        } else if (type === '2') { // ping
            this.alive();
            this.ws.send('3');
        } else if (type === '1') this.ended();
        else if (type === '4') this.packet(data.slice(1));
    }
    packet(text) {
        const kind = text[0];
        if (kind === '0') { // connected to the namespace
            if (this.readyState === 0) { this.readyState = 1; this.onopen?.({}); }
        } else if (kind === '4' || kind === '1') { // refused (a wrong key, a full room), or sent away
            this.onerror?.({});
            try { this.ws.close(); } catch { /* gone */ }
            this.ended();
        } else if (kind === '2') { // an event
            let event;
            try { event = JSON.parse(text.slice(text.indexOf('['))); } catch { return; }
            if (Array.isArray(event) && event[0] === 'say' && typeof event[1] === 'string') this.onmessage?.({ data: event[1] });
        } else if (kind === '5') { // an event with bytes, which follow
            let event;
            try { event = JSON.parse(text.slice(text.indexOf('['))); } catch { return; }
            this.pending = Array.isArray(event) && text.startsWith('51-') ? event[0] : null;
        }
    }
    send(data) {
        if (this.readyState !== 1) return;
        if (typeof data === 'string') this.ws.send('42' + JSON.stringify(['say', data]));
        else {
            this.ws.send('451-["pic",{"_placeholder":true,"num":0}]');
            this.ws.send(data);
        }
    }
    close() {
        clearTimeout(this.timer);
        this.onopen = this.onmessage = this.onclose = this.onerror = null;
        this.readyState = 3;
        try { this.ws.close(); } catch { /* gone */ }
    }
}
