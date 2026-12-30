import type { DataRecord } from '../reference.ts'
import { logError, ObjectCreate } from '../common.ts'
import { HOST } from '../helpers.ts'

// This can determine if an expression is a normal property accessor.
export const simplePathRE =
  /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*|\['[^']*?']|\["[^"]*?"]|\[\d+]|\[[A-Za-z_$][\w$]*])*$/

// This can determine if an expression is an arrow function, such as `() => ...`, `e => ...` or `async (e) => ...`.
export const reArrowFunction = /^(async\s*)?(\([^)]*\)|[\w$]+)\s*=>/

// Turn the value of an event or effect directive into a simple path or a function expression.
// A path such as `obj.save` is kept and gives whatever it holds, and an arrow function is kept too.  Anything
// else, such as `a++; b++`, is wrapped in an arrow function with `param` as its parameter.
export const toSimpleOrFunctionExp = (exp: string, param = '()') =>
  simplePathRE.test(exp) || reArrowFunction.test(exp) ? exp : `${param} => { ${exp} }`

// Each expression is compiled once, because an effect evaluates it again on every change.
// It has no prototype, so that an expression such as `valueOf` is not found in it.
const compiled: Record<string, Function> = ObjectCreate(null)

export const evaluate = (exp: string, $data: DataRecord = {}): unknown => {
  try {
    const fn = compiled[exp] ??= new Function('$data', `with($data) { return ${exp}; }`)
    // `this` is the component, as in its script.
    return fn.call($data[HOST], $data)
  } catch (err) {
    logError('[eval] ', exp, err)
  }
}
