import type {
  DirectiveHandler,
} from '../reference.ts'
import { DIR_FULL } from '../../reference.ts'
import { logWarn } from '../../common.ts'

// Directives which have no effect on a `<meta>`, because it is removed after being walked.
export const _ignored: DirectiveHandler = (_ctx, _el, def) => {
  logWarn(`Directive '${def[DIR_FULL]}' is ignored on <meta>`)
}
