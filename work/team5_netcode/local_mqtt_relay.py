#!/usr/bin/env python3
"""
Lightweight Zero-Dependency Standard MQTT 3.1.1 over WebSocket (RFC 6455) Relay Server.
Used by Team 5 (`test_online_2tab.py`) to verify the game's real pure-JS binary MQTT 3.1.1
framing (CONNECT/CONNACK, SUBSCRIBE/SUBACK, PUBLISH, PINGREQ/PINGRESP, DISCONNECT) across
two completely independent Playwright BrowserContexts over real localhost TCP sockets.

Can also be run standalone for local multiplayer testing:
    python3 local_mqtt_relay.py --host 127.0.0.1 --port 18883
"""

import argparse
import asyncio
import base64
import hashlib
import struct
import threading
import time
from collections import defaultdict

WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"


def _encode_rem_len(n: int) -> bytes:
    out = bytearray()
    while True:
        b = n % 128
        n //= 128
        if n > 0:
            b |= 128
        out.append(b)
        if n == 0:
            break
    return bytes(out)


def _decode_rem_len(buf: bytes, off: int):
    mult = 1
    rlen = 0
    while off < len(buf):
        b = buf[off]
        off += 1
        rlen += (b & 127) * mult
        mult *= 128
        if (b & 128) == 0:
            return rlen, off
    return None, off


def _make_ws_frame(opcode: int, payload: bytes) -> bytes:
    hdr = bytearray([0x80 | (opcode & 0x0F)])
    n = len(payload)
    if n < 126:
        hdr.append(n)
    elif n < 65536:
        hdr.append(126)
        hdr.extend(struct.pack("!H", n))
    else:
        hdr.append(127)
        hdr.extend(struct.pack("!Q", n))
    return bytes(hdr) + payload


class LocalMqttWsRelay:
    """In-process threaded asyncio RFC 6455 WebSocket + MQTT 3.1.1 broker."""

    def __init__(self, host: str = "127.0.0.1", port: int = 0, verbose: bool = False):
        self.host = host
        self.requested_port = port
        self.port = port
        self.verbose = verbose
        self.topics = defaultdict(set)  # topic -> set of StreamWriter
        self.client_topics = defaultdict(set)  # writer -> set of topic
        self.stats = {
            "WS_HANDSHAKES": 0,
            "CONNECT": 0,
            "SUBSCRIBE": 0,
            "UNSUBSCRIBE": 0,
            "PUBLISH": 0,
            "PINGREQ": 0,
            "DISCONNECT": 0,
            "BYTES_IN": 0,
            "BYTES_OUT": 0,
        }
        self.client_ids = []
        self._loop = None
        self._server = None
        self._thread = None
        self._ready = threading.Event()
        self._lock = threading.Lock()

    @property
    def ws_url(self) -> str:
        return f"ws://{self.host}:{self.port}/mqtt"

    def snapshot_stats(self) -> dict:
        with self._lock:
            return dict(self.stats)

    def _inc(self, key: str, delta: int = 1):
        with self._lock:
            self.stats[key] = self.stats.get(key, 0) + delta

    async def _read_ws_frame(self, reader: asyncio.StreamReader):
        try:
            b12 = await reader.readexactly(2)
        except (asyncio.IncompleteReadError, ConnectionResetError, OSError):
            return None, None
        fin = (b12[0] & 0x80) != 0
        opcode = b12[0] & 0x0F
        masked = (b12[1] & 0x80) != 0
        length = b12[1] & 0x7F
        if length == 126:
            length = struct.unpack("!H", await reader.readexactly(2))[0]
        elif length == 127:
            length = struct.unpack("!Q", await reader.readexactly(8))[0]
        mask = await reader.readexactly(4) if masked else None
        raw = await reader.readexactly(length) if length else b""
        if mask is not None and raw:
            payload = bytes(b ^ mask[i & 3] for i, b in enumerate(raw))
        else:
            payload = raw
        return (fin, opcode), payload

    async def _send_ws_binary(self, writer: asyncio.StreamWriter, payload: bytes):
        if writer.is_closing():
            return
        frame = _make_ws_frame(0x02, payload)
        writer.write(frame)
        self._inc("BYTES_OUT", len(payload))
        await writer.drain()

    async def _handle_mqtt_stream(self, writer: asyncio.StreamWriter, buf: bytearray):
        off = 0
        while off + 2 <= len(buf):
            start_off = off
            hdr = buf[off]
            off += 1
            rlen, off = _decode_rem_len(buf, off)
            if rlen is None or off + rlen > len(buf):
                off = start_off
                break
            end = off + rlen
            ptype = hdr & 0xF0

            if ptype == 0x10:  # CONNECT
                self._inc("CONNECT")
                # Parse protocol name & clientId (best-effort)
                try:
                    p = off
                    plen = (buf[p] << 8) | buf[p + 1]
                    p += 2 + plen + 4  # protoLevel + flags + keepAlive(2)
                    if p + 2 <= end:
                        cid_len = (buf[p] << 8) | buf[p + 1]
                        cid = buf[p + 2:p + 2 + cid_len].decode("utf-8", errors="ignore")
                        with self._lock:
                            self.client_ids.append(cid)
                        if self.verbose:
                            print(f"[MQTT] CONNECT client_id={cid}")
                except Exception:
                    pass
                # CONNACK: SessionPresent=0, ReturnCode=0 (Accepted)
                await self._send_ws_binary(writer, bytes([0x20, 0x02, 0x00, 0x00]))

            elif ptype == 0x80:  # SUBSCRIBE
                self._inc("SUBSCRIBE")
                pid_hi, pid_lo = buf[off], buf[off + 1]
                p = off + 2
                ret_codes = bytearray()
                while p + 2 <= end:
                    tlen = (buf[p] << 8) | buf[p + 1]
                    topic = buf[p + 2:p + 2 + tlen].decode("utf-8", errors="ignore")
                    p += 2 + tlen + 1  # + requested QoS byte
                    self.topics[topic].add(writer)
                    self.client_topics[writer].add(topic)
                    ret_codes.append(0x00)
                    if self.verbose:
                        print(f"[MQTT] SUBSCRIBE topic={topic} subs={len(self.topics[topic])}")
                suback_body = bytes([pid_hi, pid_lo]) + bytes(ret_codes)
                await self._send_ws_binary(
                    writer, bytes([0x90]) + _encode_rem_len(len(suback_body)) + suback_body
                )

            elif ptype == 0xA0:  # UNSUBSCRIBE
                self._inc("UNSUBSCRIBE")
                pid_hi, pid_lo = buf[off], buf[off + 1]
                p = off + 2
                while p + 2 <= end:
                    tlen = (buf[p] << 8) | buf[p + 1]
                    topic = buf[p + 2:p + 2 + tlen].decode("utf-8", errors="ignore")
                    p += 2 + tlen
                    self.topics[topic].discard(writer)
                    self.client_topics[writer].discard(topic)
                await self._send_ws_binary(writer, bytes([0xB0, 0x02, pid_hi, pid_lo]))

            elif ptype == 0x30:  # PUBLISH
                self._inc("PUBLISH")
                tlen = (buf[off] << 8) | buf[off + 1]
                topic = buf[off + 2:off + 2 + tlen].decode("utf-8", errors="ignore")
                qos = (hdr & 0x06) >> 1
                payload_start = off + 2 + tlen + (2 if qos > 0 else 0)
                payload_bytes = bytes(buf[payload_start:end])
                # Build clean QoS 0 PUBLISH packet for all subscribers on topic
                tbytes = topic.encode("utf-8")
                body = struct.pack("!H", len(tbytes)) + tbytes + payload_bytes
                pkt = bytes([0x30]) + _encode_rem_len(len(body)) + body
                peers = list(self.topics.get(topic, ()))
                for peer in peers:
                    try:
                        await self._send_ws_binary(peer, pkt)
                    except Exception:
                        pass

            elif ptype == 0xC0:  # PINGREQ
                self._inc("PINGREQ")
                await self._send_ws_binary(writer, bytes([0xD0, 0x00]))

            elif ptype == 0xE0:  # DISCONNECT
                self._inc("DISCONNECT")
                return False

            off = end

        if off > 0:
            del buf[:off]
        return True

    async def _handle_client(self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter):
        try:
            raw_hdr = await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), timeout=5.0)
        except Exception:
            writer.close()
            return

        hdr_text = raw_hdr.decode("utf-8", errors="ignore")
        headers = {}
        for line in hdr_text.split("\r\n")[1:]:
            if ":" in line:
                k, v = line.split(":", 1)
                headers[k.strip().lower()] = v.strip()

        ws_key = headers.get("sec-websocket-key")
        if not ws_key:
            writer.write(b"HTTP/1.1 400 Bad Request\r\nContent-Length: 0\r\n\r\n")
            await writer.drain()
            writer.close()
            return

        accept = base64.b64encode(hashlib.sha1((ws_key + WS_GUID).encode()).digest()).decode()
        proto_hdr = ""
        req_protos = [p.strip().lower() for p in headers.get("sec-websocket-protocol", "").split(",") if p.strip()]
        if "mqtt" in req_protos:
            proto_hdr = "Sec-WebSocket-Protocol: mqtt\r\n"

        resp = (
            "HTTP/1.1 101 Switching Protocols\r\n"
            "Upgrade: websocket\r\n"
            "Connection: Upgrade\r\n"
            f"Sec-WebSocket-Accept: {accept}\r\n"
            f"{proto_hdr}\r\n"
        ).encode("utf-8")
        writer.write(resp)
        await writer.drain()
        self._inc("WS_HANDSHAKES")

        mqtt_buf = bytearray()
        frag_buf = bytearray()
        frag_opcode = None

        try:
            while True:
                meta, payload = await self._read_ws_frame(reader)
                if meta is None:
                    break
                fin, opcode = meta
                if opcode == 0x08:  # CLOSE
                    writer.write(_make_ws_frame(0x08, b""))
                    await writer.drain()
                    break
                elif opcode == 0x09:  # WS PING
                    writer.write(_make_ws_frame(0x0A, payload))
                    await writer.drain()
                    continue
                elif opcode == 0x0A:  # WS PONG
                    continue

                if opcode == 0x00:  # Continuation
                    frag_buf.extend(payload)
                    if not fin:
                        continue
                    msg_bytes = bytes(frag_buf)
                    frag_buf.clear()
                    frag_opcode = None
                else:
                    if not fin:
                        frag_opcode = opcode
                        frag_buf.clear()
                        frag_buf.extend(payload)
                        continue
                    msg_bytes = payload

                if msg_bytes:
                    self._inc("BYTES_IN", len(msg_bytes))
                    mqtt_buf.extend(msg_bytes)
                    keep_going = await self._handle_mqtt_stream(writer, mqtt_buf)
                    if not keep_going:
                        break
        except Exception:
            pass
        finally:
            for t in list(self.client_topics.pop(writer, ())):
                self.topics[t].discard(writer)
                if not self.topics[t]:
                    self.topics.pop(t, None)
            try:
                writer.close()
                await writer.wait_closed()
            except Exception:
                pass

    async def _run_loop(self):
        self._server = await asyncio.start_server(
            self._handle_client, self.host, self.requested_port
        )
        sock = self._server.sockets[0]
        self.port = sock.getsockname()[1]
        self._ready.set()
        async with self._server:
            try:
                await self._server.serve_forever()
            except asyncio.CancelledError:
                pass

    def start(self):
        def target():
            self._loop = asyncio.new_event_loop()
            asyncio.set_event_loop(self._loop)
            try:
                self._loop.run_until_complete(self._run_loop())
            finally:
                self._loop.close()

        self._thread = threading.Thread(target=target, daemon=True)
        self._thread.start()
        if not self._ready.wait(timeout=5.0):
            raise RuntimeError("LocalMqttWsRelay failed to start within 5s")
        return self

    def stop(self):
        if self._loop and self._server:
            def _shutdown():
                self._server.close()
                for task in asyncio.all_tasks(self._loop):
                    task.cancel()
            try:
                self._loop.call_soon_threadsafe(_shutdown)
            except Exception:
                pass
        if self._thread:
            self._thread.join(timeout=3.0)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="Local MQTT 3.1.1 over WebSocket Relay")
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=18883)
    ap.add_argument("--verbose", action="store_true")
    args = ap.parse_args()
    relay = LocalMqttWsRelay(host=args.host, port=args.port, verbose=args.verbose).start()
    print(f"Local MQTT-WS Relay listening on {relay.ws_url}")
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        relay.stop()
