/**
 * 可复现种子随机器（Mulberry32）
 * 保证相同 seed 在相同操作序列下产出一致的随机构筑与掉落
 */
export class SeededRNG {
  constructor(seed = Date.now()) {
    this.initialSeed = (Number(seed) >>> 0) || 1;
    this.state = this.initialSeed;
  }

  getSeed() {
    return this.initialSeed;
  }

  setState(state) {
    this.state = (Number(state) >>> 0) || 1;
  }

  getState() {
    return this.state >>> 0;
  }

  next() {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  range(min, max) {
    return min + this.next() * (max - min);
  }

  int(min, max) {
    return Math.floor(this.range(min, max + 1));
  }

  chance(p) {
    return this.next() < p;
  }

  pick(list) {
    if (!list || list.length === 0) return undefined;
    return list[Math.floor(this.next() * list.length)];
  }

  weightedPick(list, weightFn = (x) => x.weight || 1) {
    if (!list || list.length === 0) return undefined;
    let total = 0;
    for (let i = 0; i < list.length; i++) {
      total += Math.max(0, weightFn(list[i]));
    }
    if (total <= 0) return this.pick(list);
    let r = this.next() * total;
    for (let i = 0; i < list.length; i++) {
      r -= Math.max(0, weightFn(list[i]));
      if (r <= 0) return list[i];
    }
    return list[list.length - 1];
  }

  shuffle(list) {
    const arr = list.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
}

export function generateRunSeed() {
  return ((Math.floor(Date.now() % 100000000) ^ Math.floor(Math.random() * 0xffffff)) >>> 0) || 1337;
}
