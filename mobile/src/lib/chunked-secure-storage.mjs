const INDEX_PREFIX = "univery-secure-v1";

function parseIndex(value) {
  if (value === null) return null;
  const match = /^univery-secure-v1:([a-z0-9]+):(\d+)$/.exec(value);
  if (!match) throw new Error("Stored sign-in data has an invalid index.");
  const count = Number(match[2]);
  if (!Number.isSafeInteger(count) || count > 100) {
    throw new Error("Stored sign-in data has an invalid size.");
  }
  return { id: match[1], count };
}

function utf8ByteLength(value) {
  let length = 0;
  for (const character of value) {
    const codePoint = character.codePointAt(0);
    length += codePoint <= 0x7f ? 1 : codePoint <= 0x7ff ? 2 : codePoint <= 0xffff ? 3 : 4;
  }
  return length;
}

function splitValue(value, maxChunkBytes) {
  const chunks = [];
  let chunk = "";
  let chunkBytes = 0;
  for (const character of value) {
    const characterBytes = utf8ByteLength(character);
    if (chunk && chunkBytes + characterBytes > maxChunkBytes) {
      chunks.push(chunk);
      chunk = "";
      chunkBytes = 0;
    }
    chunk += character;
    chunkBytes += characterBytes;
  }
  if (chunk) chunks.push(chunk);
  return chunks;
}

export function createChunkedSecureStorage(secureStore, maxChunkBytes = 1500) {
  if (
    !secureStore ||
    typeof secureStore.getItemAsync !== "function" ||
    typeof secureStore.setItemAsync !== "function" ||
    typeof secureStore.deleteItemAsync !== "function"
  ) {
    throw new TypeError("Secure storage must provide asynchronous get, set, and delete methods.");
  }
  if (!Number.isSafeInteger(maxChunkBytes) || maxChunkBytes < 32 || maxChunkBytes > 1800) {
    throw new RangeError("Secure storage chunk size must be between 32 and 1800 bytes.");
  }

  const indexKey = (key) => `${key}:index`;
  const chunkKey = (key, id, index) => `${key}:${id}:${index}`;
  const removeChunks = async (key, index) => {
    if (!index) return;
    await Promise.all(
      Array.from({ length: index.count }, (_, part) =>
        secureStore.deleteItemAsync(chunkKey(key, index.id, part))
      )
    );
  };

  return Object.freeze({
    async getItem(key) {
      const index = parseIndex(await secureStore.getItemAsync(indexKey(key)));
      if (!index) return null;
      const parts = await Promise.all(
        Array.from({ length: index.count }, (_, part) =>
          secureStore.getItemAsync(chunkKey(key, index.id, part))
        )
      );
      if (parts.some((part) => part === null)) {
        throw new Error("Stored sign-in data is incomplete. Sign in again to continue.");
      }
      return parts.join("");
    },

    async setItem(key, value) {
      if (typeof value !== "string") throw new TypeError("Secure storage values must be strings.");
      const previousIndex = parseIndex(await secureStore.getItemAsync(indexKey(key)));
      const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
      const chunks = splitValue(value, maxChunkBytes);
      if (chunks.length > 100) throw new RangeError("Stored sign-in data is too large.");
      for (let part = 0; part < chunks.length; part += 1) {
        await secureStore.setItemAsync(chunkKey(key, id, part), chunks[part]);
      }
      await secureStore.setItemAsync(indexKey(key), `${INDEX_PREFIX}:${id}:${chunks.length}`);
      await removeChunks(key, previousIndex);
    },

    async removeItem(key) {
      const keyForIndex = indexKey(key);
      const previousIndex = parseIndex(await secureStore.getItemAsync(keyForIndex));
      await secureStore.deleteItemAsync(keyForIndex);
      await removeChunks(key, previousIndex);
    },
  });
}
