export function createRng(seed = 1337) {
  let state = seed >>> 0;
  return {
    next() {
      state = (state * 1664525 + 1013904223) >>> 0;
      return state / 0x100000000;
    },
    int(min, max) {
      return min + Math.floor(this.next() * (max - min + 1));
    },
    bool(prob = 0.5) {
      return this.next() < prob;
    },
    pick(arr) {
      return arr[Math.floor(this.next() * arr.length)];
    },
    intArray(len, min, max) {
      const out = [];
      for (let i = 0; i < len; i++) out.push(this.int(min, max));
      return out;
    },
    str(len, alphabet = 'abcdefghijklmnopqrstuvwxyz') {
      let s = '';
      for (let i = 0; i < len; i++) s += alphabet[Math.floor(this.next() * alphabet.length)];
      return s;
    },
    shuffle(arr) {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(this.next() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    },
  };
}
