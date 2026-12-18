import type {
  DataRecord,
} from './reference.ts'
import { ObjectKeys, ObjectValues, logError } from '../common.ts'

// This can determine if an expression is a normal property accessor.
export const simplePathRE =
  /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*|\['[^']*?']|\["[^"]*?"]|\[\d+]|\[[A-Za-z_$][\w$]*])*$/

// This can determine if an expression is an arrow function, such as `() => ...`, `e => ...` or `async (e) => ...`.
export const reArrowFunction = /^(async\s*)?(\([^)]*\)|[\w$]+)\s*=>/

export const quotedRE = 
  /^(["'`])((?:\\\1|(?:(?!\1)).)*)(\1)$/

// Each expression is compiled once, because an effect evaluates it again on every change.
const compiled: Record<string, Function> = {}

export const evaluate = (exp: string, $data: DataRecord, other: DataRecord): unknown => {
  const params: DataRecord = {...other, $data}
  const keys = ObjectKeys(params)
  try {
    const fn = compiled[keys + exp] ??= new Function(...keys, `with($data) { return ${exp}; }`)
    return fn(...ObjectValues(params))
  } catch (err) {
    logError('[run] ', exp, err)
  }
}
