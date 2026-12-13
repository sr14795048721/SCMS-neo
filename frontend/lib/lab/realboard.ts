/** Web Serial wrapper for talking to a real Arduino/mPython board from the browser. */

export type RealboardStatus = "connecting" | "connected" | "disconnected" | "error";

export interface RealboardEvents {
  /** Called for each complete line received from the board. */
  onLine(line: string): void;
  onStatus(status: RealboardStatus, detail?: string): void;
}

export interface RealboardConnection {
  /** Toggles DTR to auto-reset an Arduino UNO (restarts the running sketch). */
  reset(): Promise<void>;
  disconnect(): Promise<void>;
}

export function serialSupported(): boolean {
  return typeof navigator !== "undefined" && "serial" in navigator;
}

/** Opens a user-chosen serial port and starts pumping lines to `events`. */
export async function connectRealboard(
  baudRate: number,
  events: RealboardEvents
): Promise<RealboardConnection> {
  if (!serialSupported()) {
    throw new Error("Web Serial is not supported by this browser.");
  }
  const port = await navigator.serial.requestPort();
  await port.open({
    baudRate,
    dataBits: 8,
    stopBits: 1,
    parity: "none",
    bufferSize: 4096,
    flowControl: "none"
  });
  events.onStatus("connected");

  let closing = false;
  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  const emitLines = () => {
    let index = buffer.search(/\r?\n/);
    while (index >= 0) {
      const line = buffer.slice(0, index).trim();
      buffer = buffer.slice(index).replace(/^\r?\n/, "");
      if (line) {
        events.onLine(line);
      }
      index = buffer.search(/\r?\n/);
    }
  };

  const pump = async () => {
    try {
      while (port.readable && !closing) {
        const activeReader = port.readable.getReader();
        reader = activeReader;
        try {
          for (;;) {
            const { value, done } = await activeReader.read();
            if (done) {
              break;
            }
            buffer += decoder.decode(value, { stream: true });
            emitLines();
          }
        } finally {
          activeReader.releaseLock();
          reader = null;
        }
      }
    } catch (error) {
      if (!closing) {
        events.onStatus("error", String(error));
      }
    }
  };
  void pump();

  return {
    async reset() {
      await port.setSignals({ dataTerminalReady: false, requestToSend: true });
      await new Promise((resolve) => setTimeout(resolve, 250));
      await port.setSignals({ dataTerminalReady: true });
    },
    async disconnect() {
      closing = true;
      try {
        if (reader) {
          await reader.cancel();
        }
      } catch {
        // Port may already be gone.
      }
      try {
        await port.close();
      } catch {
        // Port may already be gone.
      }
      events.onStatus("disconnected");
    }
  };
}
