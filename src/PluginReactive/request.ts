import { ObjectDefineProperty, ObjectEntriesEach, ObjectHasOwn, ObjectKeys } from '../common.ts'
import { DATA, helpers } from '../helpers.ts'
import { INVALID } from '../directive.ts'
import type { DataRecord, ModFlag } from '../reference.ts'
import type { PassiveDirective } from './directive_handlers.ts'

// Fetch settings, such as `+headers`, are passed down through the scopes.  The fetch directives and the helpers,
// such as `$post`, use those of the scope they are in.

type Settings = RequestInit | null | undefined

type SettingMods = {
  // Also send the headers to other sites, such as with `+headers.remote`.
  remote?: ModFlag
}

// Where a scope has the function which gives its settings for a request, which is either to this site or to another.
// Like a variable, it is inherited from the scope around it.
const SETTINGS = Symbol()

// Later headers replace earlier ones of the same name, and keep the others.  Without `canAdd` they are only removed.
const mergeHeaders = (outer: Settings, inner: Settings, canAdd: boolean) => {
  const headers = new Headers(outer?.headers)
  const added = inner?.headers || {}
  if (canAdd) {
    new Headers(added).forEach((value, name) => headers.set(name, value))
  }
  // One without a value is removed, such as for a token which is not there yet.  It was added as the text "null".
  ObjectEntriesEach(added as DataRecord, ([name, value]) => value ?? headers.delete(name))
  return headers
}

const mergeSettings = (outer: Settings, inner: Settings, canAdd = true): RequestInit => ({
  ...outer,
  ...inner,
  headers: mergeHeaders(outer, inner, canAdd),
})

// `+cache="'no-store'"` is one setting, and `+options` has several.  They are evaluated for each request, so a fetch
// directive runs again when their data changes.  Headers can have a secret, so they are only sent to other sites with
// `.remote`.
export const _setting = {
  ops: '+',
  prepare: (ctx, _el, [exp, mods, , camel]) => {
    if (!camel) {
      throw INVALID
    }
    const {data} = ctx
    // Another setting in this scope, or else those of the scopes around it.  They are looked up for each request,
    // because they can come later in the template.
    const previous = ObjectHasOwn(data, SETTINGS) && data[SETTINGS]
    const getOuter = (isSameOrigin: boolean) => (previous || Object.getPrototypeOf(data)[SETTINGS])?.(isSameOrigin)
    const getInner = () => {
      const value = ctx.eval(exp)
      return camel === 'options' ? value as Settings : {[camel]: value}
    }
    ObjectDefineProperty(data, SETTINGS, {
      value: (isSameOrigin: boolean) => mergeSettings(getOuter(isSameOrigin), getInner(), isSameOrigin || !!mods.remote),
      configurable: true,
    })
  },
} satisfies PassiveDirective<SettingMods>

// An event, or the same for a form: an element in the form, or the form itself, and the button which sent it.
type FormSource = {
  target: any
  submitter?: HTMLElement | null
}

// The fields of a form, with the button.  They are encoded as the form says, as the browser does.
const encodeForm = ({target, submitter}: FormSource, isInURL?: boolean) => {
  // A field can also be outside of its form.
  const form = target?.closest('form') ?? target?.form
  if (!form) {
    throw Error('The event has no form')
  }
  const fields = new FormData(form, submitter)
  return !isInURL && form.enctype === 'multipart/form-data' ? fields : new URLSearchParams(fields as any)
}

// An expression calls a helper with its scope as `this`, and a script with the component, which has it as `DATA`.
type Caller = DataRecord | undefined

// Fetch with the settings of a scope, where `options` replaces the ones it has.  Also stops when `stop` does.  The fields
// of `form` are the body when there is no other, or are in the URL for a method without one.
export const request = async (
  caller: Caller,
  method: string,
  url: string,
  options?: Settings,
  stop?: AbortSignal,
  form?: FormSource,
) => {
  const scope = caller?.[DATA] ?? caller
  const isSameOrigin = new URL(url, document.baseURI).origin === location.origin
  const settings = mergeSettings(scope?.[SETTINGS]?.(isSameOrigin), options)
  let body: unknown = settings.body
  if (form && /^(GET|DELETE)$/.test(method)) {
    const target = new URL(url, document.baseURI)
    // The browser also replaces what the URL had.
    target.search = `${encodeForm(form, true)}`
    url = target.href
  } else {
    const source = body === undefined ? form : body instanceof Event && body as FormSource
    if (source) {
      body = encodeForm(source)
    }
  }
  const response = await fetch(url, {
    ...settings,
    method,
    // The browser refuses a GET with a body, which can come from the scope.
    body: method === 'GET' ? null : body as BodyInit,
    signal: AbortSignal.any([settings.signal, stop].filter(item => !!item)),
  })
  // An HTTP error is an error too, so that `*catch` can read its status and body.
  return response.ok ? response : Promise.reject(response)
}

const makeHelper = (method: string) =>
  function (this: Caller, url: string, options?: Settings) {
    return request(this, method, url, options)
  }

const makeBodyHelper = (method: string) =>
  function (this: Caller, url: string, body?: BodyInit | Event | null, options?: Settings) {
    // Without a body, the one of the scope is used.
    return request(this, method, url, body === undefined ? options : {...options, body: body as BodyInit})
  }

// By the name of the method, which is also the one of its directive, such as `*post`.
const makers = {
  get: makeHelper,
  query: makeBodyHelper,
  post: makeBodyHelper,
  put: makeBodyHelper,
  patch: makeBodyHelper,
  delete: makeHelper,
}

export const fetchMethods = ObjectKeys(makers)

// `$get`, `$post` and so on, for expressions and components.
ObjectEntriesEach(makers, ([name, make]) => helpers[`$${name}`] = make(name.toUpperCase()))
