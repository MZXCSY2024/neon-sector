/**
 * 轻量对象池：减少 iPad Safari 频繁 GC 引起的掉帧
 */
export class ObjectPool {
  constructor(factory, initialSize = 0) {
    this.factory = factory;
    this.items = [];
    for (let i = 0; i < initialSize; i++) {
      const obj = this.factory();
      obj.active = false;
      this.items.push(obj);
    }
  }

  acquire() {
    for (let i = 0; i < this.items.length; i++) {
      if (!this.items[i].active) {
        this.items[i].active = true;
        return this.items[i];
      }
    }
    const obj = this.factory();
    obj.active = true;
    this.items.push(obj);
    return obj;
  }

  release(obj) {
    obj.active = false;
  }

  clear() {
    for (let i = 0; i < this.items.length; i++) {
      this.items[i].active = false;
    }
  }

  forEachActive(fn) {
    for (let i = 0; i < this.items.length; i++) {
      const item = this.items[i];
      if (item.active) fn(item, i);
    }
  }
}
