import {schema,type Data} from '@/types/model'
export interface Repository{load():Data|null;save(data:Data):void}
export function localRepository(storage:Pick<Storage,'getItem'|'setItem'>):Repository{
const key="bhubaneswar.planner"
return {load(){const value=storage.getItem(key);return value===null?null:schema.parse(JSON.parse(value))},save(value){storage.setItem(key,JSON.stringify(schema.parse(value)))}}
}
