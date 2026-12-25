/**
 * Gives back the memory of bytes that are no longer needed. Otherwise a reader
 * that goes through a large file leaves tens of MB behind before the browser
 * collects them. All views of the same buffer become empty.
 */
export const release = (bytes: ArrayBufferView<ArrayBuffer>) => void bytes.buffer.transfer(0)
