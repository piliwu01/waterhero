import type { SceneId } from './ultimateScenes';
import type { SoldierJob } from './soldierJobs';
import type { Weapon } from '../ui/sfx';

// 音檔前 42 格為 7 種兵器 × 一般／重擊 × 3 次不同錄音混合，後 5 格為合成質感。
export const bases = ['blade','spear','staff','fist','arrow','magic','claw'] as const;
export const textures = { water:42, growl:43, hoof:44, wind:45, bell:46 } as const;
type Base = typeof bases[number];
export type Accent = Base | keyof typeof textures;
export interface Voice {
  base: Base;
  rate: number;
  accent?: Accent;
  delay: number;
}
const voice = (base:Base, rate=1, accent?:Accent, delay=0): Voice => ({base,rate,accent,delay});

// delay 以命中為零點，單位為秒。雙兵器的第二擊只加聲響，不增加傷害。
export const heroVoices = {
  wusong:voice('fist'), luzhishen:voice('staff'), likui:voice('blade',.78,'blade',.137),
  yangzhi:voice('blade',1.24,'bell',.032), shixiu:voice('blade',1.39,'blade',.079),
  xiezhen:voice('spear',.85,'blade',.046), linchong:voice('spear'),
  qinming:voice('staff',.73,'claw',.042), huyanzhuo:voice('blade',1.13,'blade',.173),
  guansheng:voice('blade'), suochao:voice('blade',.7,'staff',.026),
  dongping:voice('spear',1.13,'spear',.105),
  ruanxiaoer:voice('blade',.96,'water'), ruanxiaowu:voice('fist',.91,'water',.045),
  ruanxiaoqi:voice('spear',1.31,'water',.039), zhangshun:voice('fist',1.16,'water'),
  lijun:voice('staff',.76,'water'), zhangheng:voice('staff',1.23,'water',.088),
  songjiang:voice('magic',.74,'staff',.052), wuyong:voice('magic',1.2,'wind'),
  gongsunsheng:voice('magic'), huarong:voice('arrow'), yanqing:voice('arrow',1.32,'arrow',.084),
  daizong:voice('spear',1.36,'wind'), shiqian:voice('blade',1.48,'arrow',.035),
  andaoquan:voice('arrow',1.52,'bell',.021),
} satisfies Record<SceneId,Voice>;

export const soldierVoices = {
  shield:voice('staff',.98,'blade'), spear:voice('spear',1.08), lancer:voice('spear',.91,'hoof'),
  horseArcher:voice('arrow',1.09,'hoof'), cutter:voice('blade',1.13,'water'),
  warship:voice('arrow',.84,'water'), archer:voice('arrow',1.06), crossbow:voice('arrow',.8,'staff'),
} satisfies Record<SoldierJob,Voice>;

export const enemyVoices:Record<string,Voice> = {
  wolf:voice('claw',1.13,'growl'), boar:voice('fist',.82,'growl'), villager:voice('staff',1.2),
  raider:voice('blade',1.32), archer:voice('arrow',.97), ambusher:voice('spear',1.23),
  shield:voice('staff',.92,'blade'), cavalry:voice('spear',.96,'hoof'), guard:voice('blade',.93),
  ship:voice('arrow',.79,'water'),
  tiger:voice('claw',.74,'growl'), leopard:voice('claw',1.04,'growl'),
  zhubiao:voice('spear',.94,'blade'), husanniang:voice('blade',1.19,'blade',.103),
  huyan:voice('blade',.89,'blade',.16), hantao:voice('staff',.97,'hoof'),
  gaoqiu:voice('magic',.84,'bell'), liumenglong:voice('arrow',.94,'water'),
  yanshou:voice('spear',1.05,'hoof'), wuyanguang:voice('staff',.72,'hoof'),
  qiaodaoqing:voice('magic',1.24,'wind'), tianhu:voice('blade',.7,'growl'),
  dubo:voice('spear',.82,'hoof'), wangqing:voice('blade',.86,'staff'),
  fangtianding:voice('arrow',.98,'arrow',.135), fangla:voice('magic',.68,'blade',.12),
};

const defaults:Record<Weapon,Voice> = {
  blade:voice('blade'), spear:voice('spear'), blunt:voice('staff'),
  arrow:voice('arrow'), magic:voice('magic'), claw:voice('claw'),
};
export function friendlyVoice(id:string|null, job:SoldierJob|undefined, fallback:Weapon, faction:string) {
  if(id && Object.hasOwn(heroVoices,id)) return heroVoices[id as SceneId];
  if(job) return soldierVoices[job];
  if(faction==='ma') return soldierVoices.lancer;
  if(faction==='shui') return soldierVoices.warship;
  return defaults[fallback];
}
export const hostileVoice = (id:string, fallback:Weapon) => enemyVoices[id] ?? defaults[fallback];
