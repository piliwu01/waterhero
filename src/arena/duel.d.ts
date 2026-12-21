export interface Squad {ids:string[];pos:{x:number;y:number}[]}
export type Action=[number,'assault'|'heal'|'guard']
export interface Match extends Squad {
  ring?:number
  seed:number;score:number;op:number;foe?:Squad;name:string;attacker:string;actions:Action[]
}
export const roster:string[]
export const enemies:string[][]
export function formation(ids:string[]):Squad['pos']
export const commands:Record<Action[1],string>
export class Duel {
  constructor(record:Match)
  frame:number
  done:boolean
  result:number
  tick():unknown[]
  order(id:Action[1]):boolean
}
