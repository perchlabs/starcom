import type {
  DataRecord,
} from './reference.ts'
import { logError, ObjectCreate } from '../common.ts'

// This can determine if an expression is a normal property accessor.
export const simplePathRE =
  /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*|\['[^']*?']|\["[^"]*?"]|\[\d+]|\[[A-Za-z_$][\w$]*])*$/

// This can determine if an expression is an arrow function, such as `() => ...`, `e => ...` or `async (e) => ...`.
export const reArrowFunction = /^(async\s*)?(\([^)]*\)|[\w$]+)\s*=>/

// Turn the value of an event or effect directive into an expression which gives a function.
// A path such as `obj.save` or an arrow function is kept.  Anything else, such as `a++; b++`, is
// wrapped in an arrow function with `param` as its parameter.
export const toFunctionExp = (exp: string, param = '()') =>
  simplePathRE.test(exp) || reArrowFunction.test(exp) ? exp : `${param} => { ${exp} }`

// Each expression is compiled once, because an effect evaluates it again on every change.
// It has no prototype, so that an expression such as `valueOf` is not found in it.
const compiled: Record<string, Function> = ObjectCreate(null)

export const evaluate = (exp: string, $data: DataRecord = {}): unknown => {
  try {
    const fn = compiled[exp] ??= new Function('$data', `with($data) { return ${exp}; }`)
    return fn($data)
  } catch (err) {
    logError('[eval] ', exp, err)
  }
}
