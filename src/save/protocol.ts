import type {SaveData} from './save';
import type {Album,Pull} from '../core/recruit';

export type Credit =
 | {kind:'answer';question:string;choice:number;wave:string;position:number}
 | {kind:'review';question:string;choice:number}
 | {kind:'finish';volume:number}
 | {kind:'weekly';week:number}
 | {kind:'raid';room:string;code:string};
export type Order =
 | {kind:'draw';count:1|10}
 | {kind:'choose';id:string}
 | {kind:'wild'}
 | {kind:'solve';id:string;choice:number}
 | {kind:'exchange';id:string;item:'tie'|'rare'|'heaven'}
 | {kind:'wear';id:string;item:'rare'|'heaven'|'off'};
export type Entry={seq:number;time:number;label:string;change:number;balance:number;pulls?:Pull[];reason?:string};
export interface Snapshot { save:SaveData; revision:number; serial:number; updated:number; conflict?:boolean; repeated?:boolean }
export type Student={key:string;name:string;className:string;username:string};
export type Report={book:Pick<Album,'cards'|'tales'|'solved'|'tickets'|'total'|'tokens'>;cleared:number[];updated:number;history:Entry[]};
/** 學習報告的一列：wrong 是還沒訂正完成的題號與答錯次數。 */
export type StudyRow={key:string;wrong:Record<string,number>;reviewed:number;cleared:number;updated:number};
export type CloudAction =
 | {op:'load'}
 | {op:'import';legacy:SaveData;device:string}
 | {op:'save';save:SaveData;credits:Credit[]}
 | {op:'order';order:Order}
 | {op:'history';before?:number};
export type StaffAction =
 | {op:'students'}
 | {op:'study';targets:string[]}
 | {op:'report';target:string;before?:number}
 | {op:'grant';targets:string[];amount:number;reason:string;batch:string};
export type QuestStaff =
 | {op:'questMake';title:string;classes:string[];ids:string[];due:string;batch:string}
 | {op:'questList'}
 | {op:'questReport';quest:string}
 | {op:'questClose';quest:string;closed:boolean};
export type QuestPlay =
 | {op:'quests'}
 | {op:'questOpen';quest:string;again?:boolean}
 | {op:'questAnswer';quest:string;round:number;pos:number;choice:number};
export type QuestCommand=QuestStaff|QuestPlay;
export type Command=(CloudAction|StaffAction|QuestCommand)&{key:string;nonce?:string;revision?:number;serial?:number};
