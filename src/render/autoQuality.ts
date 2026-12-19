/** 只調整畫布和裝飾，不更動模擬步長與遊戲時間。 */
const profiles = [
  { maxDpr: 2, particles: 1 },
  { maxDpr: 1.5, particles: .6 },
  { maxDpr: 1, particles: .3 },
] as const;

export class AutoQuality {
  private index: number;
  // 圖集只選一次。幀率變化調整畫布與粒子，避免多份圖集滯留快取。
  constructor(readonly initial: 0|1|2 = 0) { this.index = initial; }

  static forDevice(device: Pick<Navigator,'hardwareConcurrency'|'maxTouchPoints'> & {deviceMemory?:number} = navigator) {
    const {deviceMemory:gb=0,hardwareConcurrency:cores,maxTouchPoints:touch}=device;
    if ((gb>0 && gb<=2) || (cores>0 && cores<=2)) return new AutoQuality(2);
    if ((gb>0 && gb<=4) || (cores>0 && cores<=4) || (!gb && touch>0)) return new AutoQuality(1);
    return new AutoQuality();
  }
  private elapsed = 0;
  private frames = 0;
  private slow = 0;
  private slowSpan = 0;
  private smoothTail = 0;
  private stable = 0;
  private recoveryWindows = 8;
  private sinceUpgrade = Infinity;
  private warmup = 600;

  get level() { return this.index; }
  get particles() { return profiles[this.index].particles; }
  ratio(dpr:number) { return Math.min(dpr || 1, profiles[this.index].maxDpr); }

  /** 波次、尺寸或顯示狀態改變時，保留畫質，重新觀察。 */
  reset() {
    this.elapsed = this.frames = this.slow = this.stable = 0;
    this.slowSpan = this.smoothTail = 0;
    this.warmup = 600;
  }

  /** 傳入兩次實際繪製之間的毫秒數，回傳是否需要重設畫布。 */
  sample(ms:number) {
    if (!Number.isFinite(ms) || ms <= 0 || ms >= 500) {
      this.reset();
      return false;
    }
    if (this.warmup > 0) {
      this.warmup -= ms;
      return false;
    }
    // 單次長停頓不應主導整個觀察區間。
    const delta = Math.min(ms, 100);
    this.elapsed += delta;
    // 一段短暫的特寫可能恰好跨兩個區間，另確認慢幀確實持續足夠久。
    if (delta > 1000 / 23) {
      this.slowSpan += delta + (this.slowSpan ? this.smoothTail : 0);
      this.smoothTail = 0;
    } else {
      this.smoothTail += delta;
      if (this.smoothTail >= 250) this.slowSpan = 0;
    }
    this.frames++;
    if (this.elapsed < 1000) return false;
    const fps = 1000 * this.frames / this.elapsed;
    this.elapsed = this.frames = 0;
    this.sinceUpgrade++;
    this.slow = fps < 23 ? this.slow+1 : 0;
    this.stable = fps >= 27 ? this.stable+1 : 0;
    if (this.slow >= 2 && this.slowSpan >= 1800 && this.index < profiles.length-1) {
      // 剛升級就又卡頓，延長下一次恢復前的觀察期。
      this.recoveryWindows = this.sinceUpgrade <= 4 ? Math.min(32,this.recoveryWindows*2) : 8;
      this.sinceUpgrade = Infinity;
      this.index++;
    } else if (this.stable >= this.recoveryWindows && this.index > 0) {
      this.index--;
      this.sinceUpgrade = 0;
    } else return false;
    this.reset();
    return true;
  }
}
